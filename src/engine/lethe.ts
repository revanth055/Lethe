import { randomUUID } from "node:crypto";
import type {
  ActorContext,
  AuditEntry,
  AuditVerificationResult,
  ConsentRecord,
  ErasureJobRecord,
  ErasureReceiptPayload,
  MemoryRecord,
  ReadMemoryQuery,
  SearchMemoryQuery,
  StoredMemoryRecord,
  WriteMemoryInput
} from "../types.js";
import type { MemoryStoreAdapter } from "../adapters/interface.js";
import { KeyManagementModule } from "../crypto/kms.js";
import { ReceiptSigner } from "../crypto/receipts.js";
import { AuditLogChain } from "../audit/hashChain.js";

export class ConsentRefusedError extends Error {
  constructor(subjectId: string, purpose: string) {
    super(`Consent refused: subject "${subjectId}" has no active consent for purpose "${purpose}".`);
    this.name = "ConsentRefusedError";
  }
}

export class AuthorizationError extends Error {
  constructor(message = "Authenticated admin role is required for subject erasure.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

export class ErasureVerificationError extends Error {
  constructor(
    public readonly job: ErasureJobRecord,
    message: string
  ) {
    super(message);
    this.name = "ErasureVerificationError";
  }
}

function tokenizeForSearch(text: string): string[] {
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9_]+/)
    .filter((w) => w.length >= 2);
  return Array.from(new Set(words));
}

export interface LetheOptions {
  adapters: MemoryStoreAdapter[];
  kms?: KeyManagementModule;
  signer?: ReceiptSigner;
  auditLog?: AuditLogChain;
}

export interface EraseOptions {
  /** Test hook to simulate a process crash after N adapters have been processed. */
  simulateCrashAfterAdapterIndex?: number;
}

export class LetheStore {
  public readonly adapters: MemoryStoreAdapter[];
  public readonly kms: KeyManagementModule;
  public readonly signer: ReceiptSigner;
  public readonly auditLog: AuditLogChain;

  private consents = new Map<string, ConsentRecord>();
  private erasureJobs = new Map<string, ErasureJobRecord>();

  constructor(options: LetheOptions) {
    if (options.adapters.length === 0) {
      throw new Error("LetheStore requires at least one registered MemoryStoreAdapter.");
    }
    this.adapters = options.adapters;
    this.kms = options.kms ?? new KeyManagementModule();
    this.signer = options.signer ?? new ReceiptSigner();
    this.auditLog = options.auditLog ?? new AuditLogChain();
  }

  private consentKey(tenantId: string, subjectId: string, purpose: string): string {
    return `${tenantId}::${subjectId}::${purpose}`;
  }

  // ---- Consent Management ----

  grantConsent(tenantId: string, subjectId: string, purpose: string, actor: ActorContext): ConsentRecord {
    const rec: ConsentRecord = {
      tenantId,
      subjectId,
      purpose,
      grantedAt: new Date().toISOString(),
      revokedAt: null
    };
    this.consents.set(this.consentKey(tenantId, subjectId, purpose), rec);
    this.auditLog.append("consent.granted", {
      tenantId,
      subjectHash: this.kms.hashSubjectIdentifier(tenantId, subjectId),
      purpose,
      actorId: actor.actorId
    });
    return rec;
  }

  revokeConsent(tenantId: string, subjectId: string, purpose: string, actor: ActorContext): ConsentRecord {
    const key = this.consentKey(tenantId, subjectId, purpose);
    const existing = this.consents.get(key);
    const now = new Date().toISOString();
    const rec: ConsentRecord = {
      tenantId,
      subjectId,
      purpose,
      grantedAt: existing?.grantedAt ?? now,
      revokedAt: now
    };
    this.consents.set(key, rec);
    this.auditLog.append("consent.revoked", {
      tenantId,
      subjectHash: this.kms.hashSubjectIdentifier(tenantId, subjectId),
      purpose,
      actorId: actor.actorId
    });
    return rec;
  }

  hasActiveConsent(tenantId: string, subjectId: string, purpose: string): boolean {
    const rec = this.consents.get(this.consentKey(tenantId, subjectId, purpose));
    return Boolean(rec && rec.revokedAt === null);
  }

  listConsents(tenantId?: string, subjectId?: string): ConsentRecord[] {
    return Array.from(this.consents.values()).filter((c) => {
      if (tenantId && c.tenantId !== tenantId) return false;
      if (subjectId && c.subjectId !== subjectId) return false;
      return true;
    });
  }

  // ---- FR1: Atomic Multi-Adapter Write with Rollback ----

  async write(input: WriteMemoryInput, actor: ActorContext): Promise<StoredMemoryRecord> {
    const id = input.id ?? `mem_${randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();
    const bodyCiphertext = this.kms.encryptForSubject(input.tenantId, input.subjectId, input.body);

    const record: StoredMemoryRecord = {
      id,
      tenantId: input.tenantId,
      subjectId: input.subjectId,
      namespace: input.namespace,
      purpose: input.purpose,
      bodyCiphertext,
      createdAt: nowIso,
      expiresAt: input.expiresAt
    };

    const tokens = tokenizeForSearch(`${input.namespace} ${input.purpose} ${input.body}`);
    const writtenAdapters: MemoryStoreAdapter[] = [];

    try {
      for (const adapter of this.adapters) {
        await adapter.write(record, tokens);
        writtenAdapters.push(adapter);
      }
    } catch (err) {
      // Roll back every adapter that already accepted the write (FR1)
      for (const adapter of writtenAdapters) {
        try {
          await adapter.deleteById(record.tenantId, record.id);
        } catch {
          // Best-effort rollback cleanup
        }
      }
      this.auditLog.append("memory.write_rolled_back", {
        memoryId: record.id,
        tenantId: record.tenantId,
        subjectHash: this.kms.hashSubjectIdentifier(record.tenantId, record.subjectId),
        rolledBackAdapters: writtenAdapters.map((a) => a.name),
        actorId: actor.actorId
      });
      throw err;
    }

    this.auditLog.append("memory.written", {
      memoryId: record.id,
      tenantId: record.tenantId,
      subjectHash: this.kms.hashSubjectIdentifier(record.tenantId, record.subjectId),
      namespace: record.namespace,
      purpose: record.purpose,
      expiresAt: record.expiresAt,
      adapters: writtenAdapters.map((a) => a.name),
      actorId: actor.actorId
    });

    return record;
  }

  // ---- FR2: Purpose-Consented & Non-Expired Reads ----

  async read(query: ReadMemoryQuery, actor: ActorContext): Promise<MemoryRecord[]> {
    if (!this.hasActiveConsent(query.tenantId, query.subjectId, query.purpose)) {
      this.auditLog.append("memory.read_refused", {
        tenantId: query.tenantId,
        subjectHash: this.kms.hashSubjectIdentifier(query.tenantId, query.subjectId),
        purpose: query.purpose,
        reason: "NO_ACTIVE_CONSENT",
        actorId: actor.actorId
      });
      throw new ConsentRefusedError(query.subjectId, query.purpose);
    }

    const primary = this.adapters.find((a) => a.kind === "primary") ?? this.adapters[0]!;
    const rawRows = await primary.readBySubject(query.tenantId, query.subjectId, query.namespace);
    const nowIso = (query.now ?? new Date()).toISOString();

    const validRows = rawRows.filter((r) => r.purpose === query.purpose && r.expiresAt > nowIso);
    const decrypted: MemoryRecord[] = validRows.map((r) => ({
      id: r.id,
      tenantId: r.tenantId,
      subjectId: r.subjectId,
      namespace: r.namespace,
      purpose: r.purpose,
      body: this.kms.decryptForSubject(r.tenantId, r.subjectId, r.bodyCiphertext),
      createdAt: r.createdAt,
      expiresAt: r.expiresAt
    }));

    this.auditLog.append("memory.read", {
      tenantId: query.tenantId,
      subjectHash: this.kms.hashSubjectIdentifier(query.tenantId, query.subjectId),
      purpose: query.purpose,
      returnedCount: decrypted.length,
      actorId: actor.actorId
    });

    return decrypted;
  }

  // ---- FR2: Consent-Gated Search ----

  async search(query: SearchMemoryQuery, actor: ActorContext): Promise<MemoryRecord[]> {
    if (!this.hasActiveConsent(query.tenantId, query.subjectId, query.purpose)) {
      this.auditLog.append("memory.search_refused", {
        tenantId: query.tenantId,
        subjectHash: this.kms.hashSubjectIdentifier(query.tenantId, query.subjectId),
        purpose: query.purpose,
        reason: "NO_ACTIVE_CONSENT",
        actorId: actor.actorId
      });
      throw new ConsentRefusedError(query.subjectId, query.purpose);
    }

    const searchAdapter = this.adapters.find((a) => a.kind === "search" && a.searchByTokens);
    const primary = this.adapters.find((a) => a.kind === "primary") ?? this.adapters[0]!;
    const nowIso = (query.now ?? new Date()).toISOString();
    const tokens = tokenizeForSearch(query.query);
    if (tokens.length === 0) return [];

    const allRows = await primary.readBySubject(query.tenantId, query.subjectId, query.namespace);
    const byId = new Map(allRows.map((r) => [r.id, r]));

    let matchedIds: string[];
    if (searchAdapter && searchAdapter.searchByTokens) {
      const hits = await searchAdapter.searchByTokens(query.tenantId, query.subjectId, tokens);
      matchedIds = hits.map((h) => h.memoryId);
    } else {
      matchedIds = allRows.map((r) => r.id);
    }

    const results: MemoryRecord[] = [];
    for (const id of matchedIds) {
      const row = byId.get(id);
      if (!row) continue;
      if (row.purpose !== query.purpose || row.expiresAt <= nowIso) continue;
      const body = this.kms.decryptForSubject(row.tenantId, row.subjectId, row.bodyCiphertext);
      const lower = body.toLowerCase();
      if (tokens.every((t) => lower.includes(t) || row.namespace.toLowerCase().includes(t))) {
        results.push({
          id: row.id,
          tenantId: row.tenantId,
          subjectId: row.subjectId,
          namespace: row.namespace,
          purpose: row.purpose,
          body,
          createdAt: row.createdAt,
          expiresAt: row.expiresAt
        });
      }
    }

    this.auditLog.append("memory.searched", {
      tenantId: query.tenantId,
      subjectHash: this.kms.hashSubjectIdentifier(query.tenantId, query.subjectId),
      purpose: query.purpose,
      returnedCount: results.length,
      actorId: actor.actorId
    });

    return results;
  }

  async deleteMemory(tenantId: string, subjectId: string, memoryId: string, actor: ActorContext): Promise<void> {
    for (const adapter of this.adapters) {
      await adapter.deleteById(tenantId, memoryId);
    }
    this.auditLog.append("memory.deleted", {
      tenantId,
      memoryId,
      subjectHash: this.kms.hashSubjectIdentifier(tenantId, subjectId),
      actorId: actor.actorId
    });
  }

  // ---- Retention Sweeper ----

  async sweepExpiredMemories(actor: ActorContext, now = new Date()): Promise<{
    sweptAt: string;
    deletedIds: string[];
  }> {
    const nowIso = now.toISOString();
    const deletedSet = new Set<string>();

    for (const adapter of this.adapters) {
      const removed = await adapter.sweepExpired(nowIso);
      for (const item of removed) {
        deletedSet.add(item.memoryId);
      }
    }

    const deletedIds = Array.from(deletedSet);
    for (const memoryId of deletedIds) {
      this.auditLog.append("retention.memory_expired_deleted", {
        memoryId,
        sweptAt: nowIso,
        actorId: actor.actorId
      });
    }

    return { sweptAt: nowIso, deletedIds };
  }

  // ---- FR3, FR4, FR5, FR6: Resumable Verified Erasure + Ed25519 Receipt ----

  async erase(
    tenantId: string,
    subjectId: string,
    actor: ActorContext,
    options: EraseOptions = {}
  ): Promise<ErasureJobRecord> {
    if (actor.role !== "admin") {
      throw new AuthorizationError();
    }

    const jobId = `era_${randomUUID().slice(0, 8)}`;
    const job: ErasureJobRecord = {
      id: jobId,
      tenantId,
      subjectId,
      status: "running",
      startedAt: new Date().toISOString(),
      finishedAt: null,
      failureReason: null,
      steps: this.adapters.map((a) => ({
        jobId,
        adapter: a.name,
        status: "pending",
        deletedCount: 0,
        verifiedAt: null
      })),
      receipt: null
    };

    this.erasureJobs.set(jobId, job);
    this.auditLog.append("erasure.started", {
      jobId,
      tenantId,
      subjectHash: this.kms.hashSubjectIdentifier(tenantId, subjectId),
      actorId: actor.actorId
    });

    return this.executeErasureJob(job, actor, options);
  }

  async resumeErasureJob(jobId: string, actor: ActorContext): Promise<ErasureJobRecord> {
    if (actor.role !== "admin") {
      throw new AuthorizationError();
    }
    const job = this.erasureJobs.get(jobId);
    if (!job) {
      throw new Error(`Erasure job "${jobId}" not found.`);
    }
    if (job.status === "completed") {
      return job;
    }

    job.status = "running";
    job.failureReason = null;
    this.auditLog.append("erasure.resumed", {
      jobId: job.id,
      tenantId: job.tenantId,
      subjectHash: this.kms.hashSubjectIdentifier(job.tenantId, job.subjectId),
      actorId: actor.actorId
    });

    return this.executeErasureJob(job, actor, {});
  }

  private async executeErasureJob(
    job: ErasureJobRecord,
    actor: ActorContext,
    options: EraseOptions
  ): Promise<ErasureJobRecord> {
    const subjectHash = this.kms.hashSubjectIdentifier(job.tenantId, job.subjectId);

    // Phase 1: Fan-out deletion to every adapter (skipping already deleted/verified steps on resume)
    for (let i = 0; i < this.adapters.length; i++) {
      const adapter = this.adapters[i]!;
      const step = job.steps.find((s) => s.adapter === adapter.name)!;

      if (step.status === "pending" || step.status === "failed") {
        const deletedCount = await adapter.eraseSubject(job.tenantId, job.subjectId);
        step.deletedCount = deletedCount;
        step.status = "deleted";

        this.auditLog.append("erasure.adapter_deleted", {
          jobId: job.id,
          adapter: adapter.name,
          deletedCount,
          subjectHash,
          actorId: actor.actorId
        });

        if (
          options.simulateCrashAfterAdapterIndex !== undefined &&
          i === options.simulateCrashAfterAdapterIndex
        ) {
          throw new Error(`Simulated worker crash after adapter "${adapter.name}" (jobId=${job.id}).`);
        }
      }
    }

    // Phase 2: Verification pass across EVERY adapter (FR4)
    for (const adapter of this.adapters) {
      const step = job.steps.find((s) => s.adapter === adapter.name)!;
      if (step.status === "verified") continue;

      const remaining = await adapter.countForSubject(job.tenantId, job.subjectId);
      if (remaining > 0) {
        step.status = "failed";
        step.detail = `Verification failed: ${remaining} row(s) remained in adapter "${adapter.name}".`;
        job.status = "failed";
        job.failureReason = step.detail;
        job.finishedAt = new Date().toISOString();

        this.auditLog.append("erasure.verification_failed", {
          jobId: job.id,
          adapter: adapter.name,
          remaining,
          subjectHash,
          actorId: actor.actorId
        });

        throw new ErasureVerificationError(job, step.detail);
      }

      step.status = "verified";
      step.verifiedAt = new Date().toISOString();
      this.auditLog.append("erasure.adapter_verified", {
        jobId: job.id,
        adapter: adapter.name,
        verifiedAt: step.verifiedAt,
        subjectHash,
        actorId: actor.actorId
      });
    }

    // Phase 3: Destroy subject DEK so backups become permanently unreadable (FR3 & FR6)
    const keyEvent = this.kms.destroySubjectKey(job.tenantId, job.subjectId);
    this.auditLog.append("erasure.key_destroyed", {
      jobId: job.id,
      subjectHash,
      dekDestroyedAt: keyEvent.dekDestroyedAt,
      actorId: actor.actorId
    });

    // Phase 4: Emit Ed25519-signed erasure receipt (FR5)
    job.finishedAt = new Date().toISOString();
    job.status = "completed";

    const receiptPayload: ErasureReceiptPayload = {
      version: "1.0",
      requestId: `req_${randomUUID().slice(0, 8)}`,
      jobId: job.id,
      tenantId: job.tenantId,
      subjectHash,
      startedAt: job.startedAt,
      finishedAt: job.finishedAt,
      perStoreResults: job.steps.map((s) => ({
        adapter: s.adapter,
        status: s.status,
        deletedCount: s.deletedCount,
        verifiedAt: s.verifiedAt
      })),
      keyDestruction: {
        destroyed: keyEvent.destroyed,
        dekDestroyedAt: keyEvent.dekDestroyedAt
      }
    };

    job.receipt = this.signer.signReceipt(receiptPayload);
    this.auditLog.append("erasure.completed", {
      jobId: job.id,
      requestId: receiptPayload.requestId,
      subjectHash,
      actorId: actor.actorId
    });

    return job;
  }

  getErasureJob(jobId: string): ErasureJobRecord | undefined {
    return this.erasureJobs.get(jobId);
  }

  listErasureJobs(): ErasureJobRecord[] {
    return Array.from(this.erasureJobs.values()).sort((a, b) =>
      b.startedAt.localeCompare(a.startedAt)
    );
  }

  listAuditEntries(): AuditEntry[] {
    return this.auditLog.list();
  }

  verifyAuditChain(): AuditVerificationResult {
    return this.auditLog.verify();
  }

  async inspectPrimaryMetadata(tenantId: string): Promise<
    Array<{
      id: string;
      tenantId: string;
      subjectId: string;
      namespace: string;
      purpose: string;
      createdAt: string;
      expiresAt: string;
      ciphertextPreview: string;
    }>
  > {
    const primary = this.adapters.find((a) => a.kind === "primary") ?? this.adapters[0]!;
    const subjects = this.kms.listSubjectKeyStates(tenantId);
    const out: Array<{
      id: string;
      tenantId: string;
      subjectId: string;
      namespace: string;
      purpose: string;
      createdAt: string;
      expiresAt: string;
      ciphertextPreview: string;
    }> = [];

    for (const s of subjects) {
      const rows = await primary.readBySubject(tenantId, s.subjectId);
      for (const r of rows) {
        out.push({
          id: r.id,
          tenantId: r.tenantId,
          subjectId: r.subjectId,
          namespace: r.namespace,
          purpose: r.purpose,
          createdAt: r.createdAt,
          expiresAt: r.expiresAt,
          ciphertextPreview: `${r.bodyCiphertext.ciphertextBase64.slice(0, 32)}...`
        });
      }
    }
    return out;
  }
}
