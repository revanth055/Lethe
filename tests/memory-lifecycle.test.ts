import { describe, it, expect } from "vitest";
import {
  LetheStore,
  LocalPrimaryAdapter,
  SearchIndexAdapter,
  TtlCacheAdapter,
  ConsentRefusedError
} from "../src/index.js";
import type { MemoryStoreAdapter } from "../src/adapters/interface.js";
import type { StoredMemoryRecord } from "../src/types.js";

class FailingWriteAdapter implements MemoryStoreAdapter {
  readonly name = "failing_adapter";
  readonly kind = "cache" as const;
  readonly verificationScope = "Simulated failing write";

  async write(_record: StoredMemoryRecord): Promise<void> {
    throw new Error("Simulated write failure on third adapter");
  }
  async deleteById(): Promise<boolean> { return false; }
  async readBySubject(): Promise<StoredMemoryRecord[]> { return []; }
  async eraseSubject(): Promise<number> { return 0; }
  async countForSubject(): Promise<number> { return 0; }
  async sweepExpired() { return []; }
  async totalCount(): Promise<number> { return 0; }
}

describe("FR1 & FR2: Atomic writes, purpose consent, and retention sweeper", () => {
  const actor = { actorId: "svc_agent", role: "service" as const };

  it("rolls back all earlier adapters when a downstream adapter write fails (FR1)", async () => {
    const primary = new LocalPrimaryAdapter();
    const search = new SearchIndexAdapter();
    const failing = new FailingWriteAdapter();

    const store = new LetheStore({ adapters: [primary, search, failing] });
    const future = new Date(Date.now() + 86_400_000).toISOString();

    await expect(
      store.write(
        {
          tenantId: "t1",
          subjectId: "s1",
          namespace: "notes",
          purpose: "support",
          body: "Should roll back everywhere",
          expiresAt: future
        },
        actor
      )
    ).rejects.toThrow("Simulated write failure");

    expect(await primary.countForSubject("t1", "s1")).toBe(0);
    expect(await search.countForSubject("t1", "s1")).toBe(0);
  });

  it("refuses reads and searches without active consent and hides expired memories (FR2)", async () => {
    const store = new LetheStore({
      adapters: [new LocalPrimaryAdapter(), new SearchIndexAdapter(), new TtlCacheAdapter()]
    });

    const future = new Date(Date.now() + 86_400_000).toISOString();
    const past = new Date(Date.now() - 60_000).toISOString();

    await store.write(
      { tenantId: "t1", subjectId: "s1", namespace: "ns", purpose: "support", body: "Active ticket memory", expiresAt: future },
      actor
    );
    await store.write(
      { tenantId: "t1", subjectId: "s1", namespace: "ns", purpose: "support", body: "Expired ticket memory", expiresAt: past },
      actor
    );

    await expect(
      store.read({ tenantId: "t1", subjectId: "s1", purpose: "support" }, actor)
    ).rejects.toThrow(ConsentRefusedError);

    store.grantConsent("t1", "s1", "support", actor);
    const readRows = await store.read({ tenantId: "t1", subjectId: "s1", purpose: "support" }, actor);
    expect(readRows).toHaveLength(1);
    expect(readRows[0]?.body).toBe("Active ticket memory");

    const searchRows = await store.search(
      { tenantId: "t1", subjectId: "s1", purpose: "support", query: "active ticket" },
      actor
    );
    expect(searchRows).toHaveLength(1);

    // Retention sweeper removes expired rows across all adapters and logs deletion
    const swept = await store.sweepExpiredMemories(actor);
    expect(swept.deletedIds).toHaveLength(1);
  });
});
