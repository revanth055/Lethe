import { describe, it, expect } from "vitest";
import {
  LetheStore,
  LocalPrimaryAdapter,
  SearchIndexAdapter,
  TtlCacheAdapter,
  KeyDestroyedError,
  verifyErasureReceipt
} from "../src/index.js";

describe("FR5 & FR6: Ed25519 receipt verification and post-destruction ciphertext unreadability", () => {
  const admin = { actorId: "admin_1", role: "admin" as const };
  const future = new Date(Date.now() + 86_400_000).toISOString();

  it("verifies signed receipt offline and rejects any single modified field (FR5)", async () => {
    const store = new LetheStore({
      adapters: [new LocalPrimaryAdapter(), new SearchIndexAdapter(), new TtlCacheAdapter()]
    });

    await store.write(
      { tenantId: "t1", subjectId: "subj_rx", namespace: "ns", purpose: "support", body: "Secret note", expiresAt: future },
      admin
    );

    const job = await store.erase("t1", "subj_rx", admin);
    expect(job.receipt).not.toBeNull();

    const receipt = job.receipt!;
    expect(verifyErasureReceipt(receipt, store.signer.publicKeyPem)).toBe(true);

    // Tamper with one field inside the signed payload
    const tampered = structuredClone(receipt);
    tampered.payload.finishedAt = "2099-01-01T00:00:00.000Z";
    expect(verifyErasureReceipt(tampered, store.signer.publicKeyPem)).toBe(false);
  });

  it("renders backup ciphertext permanently undecryptable after subject DEK destruction (FR6)", async () => {
    const store = new LetheStore({
      adapters: [new LocalPrimaryAdapter(), new SearchIndexAdapter(), new TtlCacheAdapter()]
    });

    const saved = await store.write(
      { tenantId: "t1", subjectId: "subj_bak", namespace: "ns", purpose: "support", body: "Backup payload vector", expiresAt: future },
      admin
    );

    // Confirm ciphertext decrypts prior to erasure
    expect(store.kms.decryptForSubject("t1", "subj_bak", saved.bodyCiphertext)).toBe("Backup payload vector");

    // Erase subject (destroys DEK)
    await store.erase("t1", "subj_bak", admin);

    // Saved backup ciphertext vector can no longer be decrypted
    expect(() => store.kms.decryptForSubject("t1", "subj_bak", saved.bodyCiphertext)).toThrow(KeyDestroyedError);
  });
});
