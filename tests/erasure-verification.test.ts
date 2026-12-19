import { describe, it, expect } from "vitest";
import {
  LetheStore,
  LocalPrimaryAdapter,
  SearchIndexAdapter,
  TtlCacheAdapter,
  AuthorizationError,
  ErasureVerificationError
} from "../src/index.js";

class LeakyAdapter extends TtlCacheAdapter {
  override readonly name = "leaky_cache";
  override async eraseSubject(): Promise<number> {
    // Silently keeps data instead of deleting
    return 0;
  }
}

describe("FR3 & FR4: Multi-adapter erasure and verification pass", () => {
  const admin = { actorId: "admin_1", role: "admin" as const };
  const viewer = { actorId: "viewer_1", role: "viewer" as const };
  const future = new Date(Date.now() + 86_400_000).toISOString();

  it("erases memories across all three adapters and confirms zero rows remain", async () => {
    const primary = new LocalPrimaryAdapter();
    const search = new SearchIndexAdapter();
    const cache = new TtlCacheAdapter();
    const store = new LetheStore({ adapters: [primary, search, cache] });

    await store.write(
      { tenantId: "t1", subjectId: "subj_a", namespace: "chat", purpose: "support", body: "Hello world", expiresAt: future },
      admin
    );

    expect(await primary.countForSubject("t1", "subj_a")).toBe(1);
    expect(await search.countForSubject("t1", "subj_a")).toBe(1);
    expect(await cache.countForSubject("t1", "subj_a")).toBe(1);

    const job = await store.erase("t1", "subj_a", admin);
    expect(job.status).toBe("completed");
    expect(await primary.countForSubject("t1", "subj_a")).toBe(0);
    expect(await search.countForSubject("t1", "subj_a")).toBe(0);
    expect(await cache.countForSubject("t1", "subj_a")).toBe(0);
  });

  it("fails the erasure job when an adapter silently retains subject data (FR4)", async () => {
    const store = new LetheStore({
      adapters: [new LocalPrimaryAdapter(), new SearchIndexAdapter(), new LeakyAdapter()]
    });

    await store.write(
      { tenantId: "t1", subjectId: "subj_b", namespace: "chat", purpose: "support", body: "Leaky row", expiresAt: future },
      admin
    );

    await expect(store.erase("t1", "subj_b", admin)).rejects.toThrow(ErasureVerificationError);
  });

  it("requires an authenticated admin role for erasure requests", async () => {
    const store = new LetheStore({ adapters: [new LocalPrimaryAdapter()] });
    await expect(store.erase("t1", "subj_c", viewer)).rejects.toThrow(AuthorizationError);
  });
});
