import { describe, it, expect } from "vitest";
import {
  LetheStore,
  LocalPrimaryAdapter,
  SearchIndexAdapter,
  TtlCacheAdapter,
  verifyErasureReceipt
} from "../src/index.js";

class CountingPrimaryAdapter extends LocalPrimaryAdapter {
  public eraseCalls = 0;
  override async eraseSubject(tenantId: string, subjectId: string): Promise<number> {
    this.eraseCalls++;
    return super.eraseSubject(tenantId, subjectId);
  }
}

describe("Reliability: Crash midway between adapters and resume without duplicate work", () => {
  const admin = { actorId: "admin_1", role: "admin" as const };
  const future = new Date(Date.now() + 86_400_000).toISOString();

  it("resumes from the last completed adapter and produces a valid signed receipt", async () => {
    const primary = new CountingPrimaryAdapter();
    const search = new SearchIndexAdapter();
    const cache = new TtlCacheAdapter();
    const store = new LetheStore({ adapters: [primary, search, cache] });

    await store.write(
      { tenantId: "t1", subjectId: "subj_crash", namespace: "ns", purpose: "support", body: "Crash test record", expiresAt: future },
      admin
    );

    await expect(
      store.erase("t1", "subj_crash", admin, { simulateCrashAfterAdapterIndex: 0 })
    ).rejects.toThrow("Simulated worker crash");

    const jobs = store.listErasureJobs();
    expect(jobs).toHaveLength(1);
    const interruptedJob = jobs[0]!;
    expect(primary.eraseCalls).toBe(1);

    const resumed = await store.resumeErasureJob(interruptedJob.id, admin);
    expect(resumed.status).toBe("completed");
    // Primary adapter was already deleted before the crash and must not be called twice
    expect(primary.eraseCalls).toBe(1);
    expect(resumed.receipt).not.toBeNull();
    expect(verifyErasureReceipt(resumed.receipt!, store.signer.publicKeyPem)).toBe(true);
  });
});
