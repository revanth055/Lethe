export type ActorRole = "admin" | "service" | "viewer";

export interface ActorContext {
  actorId: string;
  role: ActorRole;
}

export interface EncryptedBlob {
  alg: "aes-256-gcm";
  ivBase64: string;
  tagBase64: string;
  ciphertextBase64: string;
}

export interface SubjectKeyRecord {
  id: string;
  tenantId: string;
  wrappedDek: EncryptedBlob | null;
  dekDestroyedAt: string | null;
}

export interface StoredMemoryRecord {
  id: string;
  tenantId: string;
  subjectId: string;
  namespace: string;
  purpose: string;
  bodyCiphertext: EncryptedBlob;
  createdAt: string;
  expiresAt: string;
}

export interface MemoryRecord {
  id: string;
  tenantId: string;
  subjectId: string;
  namespace: string;
  purpose: string;
  body: string;
  createdAt: string;
  expiresAt: string;
}

export interface WriteMemoryInput {
  id?: string;
  tenantId: string;
  subjectId: string;
  namespace: string;
  purpose: string;
  body: string;
  expiresAt: string;
}

export interface ReadMemoryQuery {
  tenantId: string;
  subjectId: string;
  purpose: string;
  namespace?: string;
  now?: Date;
}

export interface SearchMemoryQuery {
  tenantId: string;
  subjectId: string;
  purpose: string;
  query: string;
  namespace?: string;
  now?: Date;
}

export interface ConsentRecord {
  tenantId: string;
  subjectId: string;
  purpose: string;
  grantedAt: string;
  revokedAt: string | null;
}

export type ErasureStepStatus = "pending" | "deleted" | "verified" | "failed";

export interface ErasureStepRecord {
  jobId: string;
  adapter: string;
  status: ErasureStepStatus;
  deletedCount: number;
  verifiedAt: string | null;
  detail?: string;
}

export interface ErasureJobRecord {
  id: string;
  tenantId: string;
  subjectId: string;
  status: "running" | "completed" | "failed";
  startedAt: string;
  finishedAt: string | null;
  failureReason: string | null;
  steps: ErasureStepRecord[];
  receipt: SignedErasureReceipt | null;
}

export interface ErasureReceiptPayload {
  version: "1.0";
  requestId: string;
  jobId: string;
  tenantId: string;
  subjectHash: string;
  startedAt: string;
  finishedAt: string;
  perStoreResults: Array<{
    adapter: string;
    status: ErasureStepStatus;
    deletedCount: number;
    verifiedAt: string | null;
  }>;
  keyDestruction: {
    destroyed: boolean;
    dekDestroyedAt: string | null;
  };
}

export interface SignedErasureReceipt {
  payload: ErasureReceiptPayload;
  algorithm: "ed25519";
  keyId: string;
  publicKeyPem: string;
  signatureBase64: string;
}

export interface AuditEntry {
  seq: number;
  prevHash: string;
  hash: string;
  event: string;
  payload: Record<string, unknown>;
  at: string;
}

export interface AuditVerificationResult {
  valid: boolean;
  checkedCount: number;
  brokenAtSeq: number | null;
  reason: string | null;
}
