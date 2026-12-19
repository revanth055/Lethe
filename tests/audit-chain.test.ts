import { describe, it, expect } from "vitest";
import { LetheStore, LocalPrimaryAdapter, SearchIndexAdapter, TtlCacheAdapter } from "../src/index.js";

describe("FR7: Append-only hash-chained audit log tamper detection", () => {
  const admin = { actorId: "admin_1", role: "admin" as const };
  const future = new Date(Date.now() + 86_400_000).toISOString();

  it("verifies end-to-end and identifies the exact tampered row when modified", async () => {
    const store = new LetheStore({
      adapters: [new LocalPrimaryAdapter(), new SearchIndexAdapter(), new TtlCacheAdapter()]
    });

    store.grantConsent("t1", "subj_aud", "support", admin);
    await store.write(
      { tenantId: "t1", subjectId: "subj_aud", namespace: "ns", purpose: "support", body: "Audit me", expiresAt: future },
      admin
    );
    await store.read({ tenantId: "t1", subjectId: "subj_aud", purpose: "support" }, admin);

    expect(store.verifyAuditChain().valid).toBe(true);

    // Tamper with row seq=2
    const rows = store.auditLog.getMutableEntriesForTest();
    rows[1]!.payload.purpose = "tampered_purpose";

    const check = store.verifyAuditChain();
    expect(check.valid).toBe(false);
    expect(check.brokenAtSeq).toBe(2);
  });
});
