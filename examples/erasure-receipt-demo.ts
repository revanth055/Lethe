import path from "node:path";
import { rmSync, existsSync } from "node:fs";
import {
  LetheStore,
  LocalPrimaryAdapter,
  SearchIndexAdapter,
  TtlCacheAdapter,
  AuditLogChain,
  verifyErasureReceipt
} from "../src/index.js";

const auditFile = path.resolve(".lethe-audit.jsonl");
if (existsSync(auditFile)) rmSync(auditFile);

const store = new LetheStore({
  adapters: [new LocalPrimaryAdapter(), new SearchIndexAdapter(), new TtlCacheAdapter()],
  auditLog: new AuditLogChain(auditFile)
});

const admin = { actorId: "privacy_officer", role: "admin" as const };
const tenant = "acme_ops";
const subject = "subj_demo_user";
const future = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

store.grantConsent(tenant, subject, "support", admin);

const saved = await store.write(
  {
    tenantId: tenant,
    subjectId: subject,
    namespace: "tickets",
    purpose: "support",
    body: "Customer prefers callback after 14:00 UTC.",
    expiresAt: future
  },
  admin
);

console.log("1) Saved encrypted memory across 3 adapters:", saved.id);
const backupCopyCiphertext = saved.bodyCiphertext;

const job = await store.erase(tenant, subject, admin);
console.log("2) Erasure job status:", job.status);
console.log("   Per-store verification:", job.receipt?.payload.perStoreResults);

const receiptValid = job.receipt ? verifyErasureReceipt(job.receipt, store.signer.publicKeyPem) : false;
console.log("3) Offline Ed25519 receipt verification:", receiptValid);

try {
  store.kms.decryptForSubject(tenant, subject, backupCopyCiphertext);
  console.log("4) ERROR: Backup ciphertext should not decrypt!");
} catch (err) {
  console.log("4) Backup ciphertext decryption failed as expected:", (err as Error).message);
}

console.log("5) Audit hash chain verification:", store.verifyAuditChain());
