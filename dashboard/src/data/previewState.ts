import type { OverviewPayload } from "../types";

export const PREVIEW_OVERVIEW: OverviewPayload = {
  tenantId: "acme_ops",
  keyId: "lethe-ed25519-v1",
  publicKeyPem: "-----BEGIN PUBLIC KEY-----\n(Start the Lethe API server with 'npm run server' for live Ed25519 signing)\n-----END PUBLIC KEY-----",
  subjects: [
    { subjectId: "subj_maya_lin", tenantId: "acme_ops", hasActiveKey: true, dekDestroyedAt: null },
    { subjectId: "subj_omar_farooq", tenantId: "acme_ops", hasActiveKey: true, dekDestroyedAt: null }
  ],
  consents: [
    { tenantId: "acme_ops", subjectId: "subj_maya_lin", purpose: "support", grantedAt: "2026-12-18T00:00:00.000Z", revokedAt: null },
    { tenantId: "acme_ops", subjectId: "subj_maya_lin", purpose: "personalization", grantedAt: "2026-12-18T00:00:00.000Z", revokedAt: null },
    { tenantId: "acme_ops", subjectId: "subj_omar_farooq", purpose: "support", grantedAt: "2026-12-18T00:00:00.000Z", revokedAt: null }
  ],
  memoriesMeta: [
    {
      id: "mem_preview_1",
      tenantId: "acme_ops",
      subjectId: "subj_maya_lin",
      namespace: "agent_preferences",
      purpose: "personalization",
      createdAt: "2026-12-18T00:05:00.000Z",
      expiresAt: "2027-01-17T00:05:00.000Z",
      ciphertextPreview: "q8R2nL9xV4mK7pZ1aB5cD8eF2gH6jK0l..."
    },
    {
      id: "mem_preview_2",
      tenantId: "acme_ops",
      subjectId: "subj_maya_lin",
      namespace: "support_history",
      purpose: "support",
      createdAt: "2026-12-18T00:06:00.000Z",
      expiresAt: "2026-12-25T00:06:00.000Z",
      ciphertextPreview: "mN3pQ7rS1tU5vW9xY2zA6bC0dE4fG8hI..."
    }
  ],
  adapters: [
    { name: "primary_store", kind: "primary", verificationScope: "Direct table scan on memories(tenant_id, subject_id)", rowCount: 2 },
    { name: "search_index", kind: "search", verificationScope: "Full subject scan of inverted token index entries", rowCount: 2 },
    { name: "ttl_cache", kind: "cache", verificationScope: "In-process cache key scan for tenant_id + subject_id", rowCount: 2 }
  ],
  erasureJobs: [],
  auditEntries: [
    {
      seq: 1,
      prevHash: "0000000000000000000000000000000000000000000000000000000000000000",
      hash: "9a3f8c21d4b0e1f2a7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0",
      event: "consent.granted",
      payload: { tenantId: "acme_ops", purpose: "support", actorId: "seed_bootstrap" },
      at: "2026-12-18T00:00:00.000Z"
    }
  ],
  auditVerification: { valid: true, checkedCount: 1, brokenAtSeq: null, reason: null }
};
