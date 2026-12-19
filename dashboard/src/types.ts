export type ActorRole = "admin" | "service" | "viewer";

export interface SubjectKeyState {
  subjectId: string;
  tenantId: string;
  hasActiveKey: boolean;
  dekDestroyedAt: string | null;
}

export interface ConsentRecord {
  tenantId: string;
  subjectId: string;
  purpose: string;
  grantedAt: string;
  revokedAt: string | null;
}

export interface MemoryMetadata {
  id: string;
  tenantId: string;
  subjectId: string;
  namespace: string;
  purpose: string;
  createdAt: string;
  expiresAt: string;
  ciphertextPreview: string;
}

export interface DecryptedMemory {
  id: string;
  tenantId: string;
  subjectId: string;
  namespace: string;
  purpose: string;
  body: string;
  createdAt: string;
  expiresAt: string;
}

export interface AdapterStat {
  name: string;
  kind: "primary" | "search" | "cache";
  verificationScope: string;
  rowCount: number;
}

export interface ErasureStep {
  jobId: string;
  adapter: string;
  status: "pending" | "deleted" | "verified" | "failed";
  deletedCount: number;
  verifiedAt: string | null;
  detail?: string;
}

export interface SignedErasureReceipt {
  payload: {
    version: "1.0";
    requestId: string;
    jobId: string;
    tenantId: string;
    subjectHash: string;
    startedAt: string;
    finishedAt: string;
    perStoreResults: Array<{
      adapter: string;
      status: string;
      deletedCount: number;
      verifiedAt: string | null;
    }>;
    keyDestruction: {
      destroyed: boolean;
      dekDestroyedAt: string | null;
    };
  };
  algorithm: "ed25519";
  keyId: string;
  publicKeyPem: string;
  signatureBase64: string;
}

export interface ErasureJob {
  id: string;
  tenantId: string;
  subjectId: string;
  status: "running" | "completed" | "failed";
  startedAt: string;
  finishedAt: string | null;
  failureReason: string | null;
  steps: ErasureStep[];
  receipt: SignedErasureReceipt | null;
}

export interface AuditEntry {
  seq: number;
  prevHash: string;
  hash: string;
  event: string;
  payload: Record<string, unknown>;
  at: string;
}

export interface OverviewPayload {
  tenantId: string;
  publicKeyPem: string;
  keyId: string;
  subjects: SubjectKeyState[];
  consents: ConsentRecord[];
  memoriesMeta: MemoryMetadata[];
  adapters: AdapterStat[];
  erasureJobs: ErasureJob[];
  auditEntries: AuditEntry[];
  auditVerification: {
    valid: boolean;
    checkedCount: number;
    brokenAtSeq: number | null;
    reason: string | null;
  };
}
