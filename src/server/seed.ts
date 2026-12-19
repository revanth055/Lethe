import { LetheStore } from "../engine/lethe.js";
import { LocalPrimaryAdapter } from "../adapters/primaryStore.js";
import { SearchIndexAdapter } from "../adapters/searchIndex.js";
import { TtlCacheAdapter } from "../adapters/ttlCache.js";
import { AuditLogChain } from "../audit/hashChain.js";

export async function createSeededLetheStore(auditFilePath?: string): Promise<LetheStore> {
  const store = new LetheStore({
    adapters: [
      new LocalPrimaryAdapter(),
      new SearchIndexAdapter(),
      new TtlCacheAdapter()
    ],
    auditLog: new AuditLogChain(auditFilePath)
  });

  const sysActor = { actorId: "seed_bootstrap", role: "admin" as const };
  const tenantId = "acme_ops";
  const in30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const in7Days = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const expiredYesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  // Subject 1: Maya Lin (active consents for support and personalization)
  store.grantConsent(tenantId, "subj_maya_lin", "support", sysActor);
  store.grantConsent(tenantId, "subj_maya_lin", "personalization", sysActor);

  await store.write(
    {
      tenantId,
      subjectId: "subj_maya_lin",
      namespace: "agent_preferences",
      purpose: "personalization",
      body: "Prefers concise email summaries in UTC time and Markdown code blocks.",
      expiresAt: in30Days
    },
    sysActor
  );

  await store.write(
    {
      tenantId,
      subjectId: "subj_maya_lin",
      namespace: "support_history",
      purpose: "support",
      body: "Reported webhook timeout on billing sync job #412; resolved by increasing retry backoff.",
      expiresAt: in7Days
    },
    sysActor
  );

  await store.write(
    {
      tenantId,
      subjectId: "subj_maya_lin",
      namespace: "ephemeral_session",
      purpose: "support",
      body: "Temporary troubleshooting trace from previous sprint (expired TTL candidate).",
      expiresAt: expiredYesterday
    },
    sysActor
  );

  // Subject 2: Omar Farooq (consent granted for support only, not analytics)
  store.grantConsent(tenantId, "subj_omar_farooq", "support", sysActor);

  await store.write(
    {
      tenantId,
      subjectId: "subj_omar_farooq",
      namespace: "support_history",
      purpose: "support",
      body: "Uses hardware security key for SSH sign-in on staging bastion.",
      expiresAt: in30Days
    },
    sysActor
  );

  await store.write(
    {
      tenantId,
      subjectId: "subj_omar_farooq",
      namespace: "usage_notes",
      purpose: "analytics",
      body: "Session latency note stored under analytics purpose (blocked on read until consented).",
      expiresAt: in30Days
    },
    sysActor
  );

  return store;
}
