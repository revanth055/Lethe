import { createHash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import type { AuditEntry, AuditVerificationResult } from "../types.js";

const GENESIS_HASH = "0".repeat(64);

export function computeAuditHash(
  seq: number,
  prevHash: string,
  event: string,
  payload: Record<string, unknown>,
  at: string
): string {
  const canonical = JSON.stringify({ seq, prevHash, event, payload, at });
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

export function verifyAuditEntries(entries: AuditEntry[]): AuditVerificationResult {
  let expectedPrevHash = GENESIS_HASH;

  for (let i = 0; i < entries.length; i++) {
    const row = entries[i]!;
    const expectedSeq = i + 1;
    if (row.seq !== expectedSeq) {
      return {
        valid: false,
        checkedCount: i,
        brokenAtSeq: row.seq,
        reason: `Sequence gap at index ${i}: expected seq ${expectedSeq}, found ${row.seq}.`
      };
    }
    if (row.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        checkedCount: i,
        brokenAtSeq: row.seq,
        reason: `Broken prevHash link at seq ${row.seq}.`
      };
    }
    const recomputed = computeAuditHash(row.seq, row.prevHash, row.event, row.payload, row.at);
    if (row.hash !== recomputed) {
      return {
        valid: false,
        checkedCount: i,
        brokenAtSeq: row.seq,
        reason: `Hash mismatch at seq ${row.seq}: row payload or metadata was modified.`
      };
    }
    expectedPrevHash = row.hash;
  }

  return {
    valid: true,
    checkedCount: entries.length,
    brokenAtSeq: null,
    reason: null
  };
}

export class AuditLogChain {
  private entries: AuditEntry[] = [];

  constructor(private readonly filePath?: string) {
    if (filePath && existsSync(filePath)) {
      const lines = readFileSync(filePath, "utf8").split(/\r?\n/).filter(Boolean);
      for (const line of lines) {
        try {
          this.entries.push(JSON.parse(line) as AuditEntry);
        } catch {
          // Ignore trailing empty line
        }
      }
    }
  }

  append(event: string, payload: Record<string, unknown>): AuditEntry {
    const seq = this.entries.length + 1;
    const prevHash = this.entries[this.entries.length - 1]?.hash ?? GENESIS_HASH;
    const at = new Date().toISOString();
    const hash = computeAuditHash(seq, prevHash, event, payload, at);
    const entry: AuditEntry = { seq, prevHash, hash, event, payload, at };
    this.entries.push(entry);

    if (this.filePath) {
      appendFileSync(this.filePath, `${JSON.stringify(entry)}\n`, "utf8");
    }
    return entry;
  }

  list(): AuditEntry[] {
    return this.entries.map((e) => ({ ...e, payload: { ...e.payload } }));
  }

  /**
   * Exposed strictly for tamper-detection testing.
   */
  getMutableEntriesForTest(): AuditEntry[] {
    return this.entries;
  }

  verify(): AuditVerificationResult {
    return verifyAuditEntries(this.entries);
  }
}
