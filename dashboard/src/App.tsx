import { useCallback, useEffect, useState } from "react";
import {
  Shield,
  Database,
  FileCheck2,
  Trash2,
  Link2,
  Server,
  AlertCircle,
  RefreshCw,
  X
} from "lucide-react";
import { DotMatrix } from "./components/DotMatrix";
import type { ActorRole, DecryptedMemory, OverviewPayload, SignedErasureReceipt } from "./types";
import { PREVIEW_OVERVIEW } from "./data/previewState";
import { MemoriesPanel } from "./components/MemoriesPanel";
import { ConsentPanel } from "./components/ConsentPanel";
import { ErasurePanel } from "./components/ErasurePanel";
import { AuditPanel } from "./components/AuditPanel";
import { AdaptersPanel } from "./components/AdaptersPanel";

type TabId = "memories" | "consents" | "erasure" | "audit" | "adapters";

function StatTile({
  label,
  value,
  tone,
  meta
}: {
  label: string;
  value: number;
  tone: "ok" | "warn" | "err" | "idle";
  meta: string;
}) {
  return (
    <div className="tile">
      <div className="tile-head">
        <span>{label}</span>
        <span className={`status-dot ${tone}`} aria-hidden="true" />
      </div>
      <div className="tile-foot">
        <DotMatrix value={value} dot={5} gap={3} label={`${label}: ${value}`} />
        <span className="tile-meta">{meta}</span>
      </div>
    </div>
  );
}

export function App() {
  const [tab, setTab] = useState<TabId>("memories");
  const [actorRole, setActorRole] = useState<ActorRole>("admin");
  const [apiConnected, setApiConnected] = useState(false);
  const [overview, setOverview] = useState<OverviewPayload>(PREVIEW_OVERVIEW);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const reqHeaders = useCallback(
    () => ({
      "content-type": "application/json",
      "x-lethe-role": actorRole,
      "x-lethe-actor": `console_${actorRole}`
    }),
    [actorRole]
  );

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch("/api/overview?tenantId=acme_ops", { headers: reqHeaders() });
      if (!res.ok) throw new Error("API unavailable");
      const json = (await res.json()) as OverviewPayload;
      setOverview(json);
      setApiConnected(true);
    } catch {
      setApiConnected(false);
    }
  }, [reqHeaders]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function postJson<T>(url: string, body: unknown): Promise<T | null> {
    setErrorMsg(null);
    setNoticeMsg(null);
    const res = await fetch(url, {
      method: "POST",
      headers: reqHeaders(),
      body: JSON.stringify(body)
    });
    const json = (await res.json()) as { error?: string } & T;
    if (!res.ok) {
      setErrorMsg(json.error ?? "Request failed.");
      await loadOverview();
      return null;
    }
    return json;
  }

  const activeSubjectsCount = overview.subjects.filter((s) => s.hasActiveKey).length;
  const destroyedKeysCount = overview.subjects.filter((s) => !s.hasActiveKey).length;
  const nowIso = new Date().toISOString();
  const expiredCount = overview.memoriesMeta.filter((m) => m.expiresAt <= nowIso).length;
  const audit = overview.auditVerification;

  const tabs: Array<{ id: TabId; label: string; icon: typeof Database }> = [
    { id: "memories", label: "Memories", icon: Database },
    { id: "consents", label: "Consent ledger", icon: FileCheck2 },
    { id: "erasure", label: "Erasure and receipts", icon: Trash2 },
    { id: "audit", label: "Audit chain", icon: Link2 },
    { id: "adapters", label: "Adapters and limits", icon: Server }
  ];

  return (
    <div className="shell">
      <header className="hero">
        <div className="hero-top">
          <span className="brand">
            <span className="brand-mark" aria-hidden="true">
              <Shield size={15} />
            </span>
            Lethe
          </span>

          <div className="hero-controls">
            <span className="badge badge-live" role="status">
              <span className={`status-dot ${apiConnected ? "ok" : "warn"}`} aria-hidden="true" />
              {apiConnected ? "API live on :8790" : "Standalone preview"}
            </span>
            <select
              className="select select-pill"
              value={actorRole}
              onChange={(e) => setActorRole(e.target.value as ActorRole)}
              aria-label="Select actor role"
            >
              <option value="admin">Role: admin (erasure enabled)</option>
              <option value="service">Role: service (read/write only)</option>
              <option value="viewer">Role: viewer (read only)</option>
            </select>
            <button type="button" className="btn icon-btn" onClick={loadOverview} aria-label="Refresh from store">
              <RefreshCw size={16} />
            </button>
          </div>
        </div>

        <h1 className="hero-title">Every copy of a memory, accounted for.</h1>
        <p className="hero-lede">
          Consent, retention rules and verified erasure for agent memory, across every registered store. Each
          deletion ends in a signed receipt you can check offline.
        </p>
      </header>

      <nav className="tabs" aria-label="Primary sections">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`tab ${tab === id ? "active" : ""}`}
            aria-current={tab === id ? "page" : undefined}
            onClick={() => setTab(id)}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </nav>

      <main className="main-content">
        {errorMsg && (
          <div className="alert" role="alert">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <AlertCircle size={16} /> {errorMsg}
            </span>
            <button type="button" className="btn btn-sm" onClick={() => setErrorMsg(null)} aria-label="Dismiss error">
              <X size={13} />
            </button>
          </div>
        )}

        {noticeMsg && (
          <div className="alert alert-info" role="status">
            <span>{noticeMsg}</span>
            <button type="button" className="btn btn-sm" onClick={() => setNoticeMsg(null)} aria-label="Dismiss notice">
              <X size={13} />
            </button>
          </div>
        )}

        {/* Real counts computed directly from live store state */}
        <section className="stat-grid" aria-label="Live store counts">
          <div className="tile tile-tenant">
            <div className="tile-head">
              <div>
                Tenant
                <p className="tile-name">{overview.tenantId}</p>
              </div>
            </div>
            <div className="chip-row">
              <span className="badge">{overview.adapters.length} adapters</span>
              <span className="badge">{overview.subjects.length} subjects</span>
              <span className="badge mono">key {overview.keyId}</span>
            </div>
          </div>

          <StatTile
            label="Stored memories"
            value={overview.memoriesMeta.length}
            tone="ok"
            meta={expiredCount > 0 ? `${expiredCount} expired` : "all live"}
          />
          <StatTile label="Active subject DEKs" value={activeSubjectsCount} tone="ok" meta="AES-256-GCM" />
          <StatTile
            label="Destroyed DEKs"
            value={destroyedKeysCount}
            tone={destroyedKeysCount > 0 ? "warn" : "idle"}
            meta="crypto-erased"
          />
          <StatTile
            label="Audit chain rows"
            value={audit.checkedCount}
            tone={audit.valid ? "ok" : "err"}
            meta={audit.valid ? "chain OK" : `broken at ${audit.brokenAtSeq}`}
          />
        </section>

        {tab === "memories" && (
          <MemoriesPanel
            tenantId={overview.tenantId}
            subjects={overview.subjects}
            memoriesMeta={overview.memoriesMeta}
            apiConnected={apiConnected}
            onWrite={async (input) => {
              const expiresAt = new Date(Date.now() + input.ttlDays * 24 * 60 * 60 * 1000).toISOString();
              const out = await postJson<{ record: { id: string } }>("/api/memories/write", {
                tenantId: overview.tenantId,
                subjectId: input.subjectId,
                namespace: input.namespace,
                purpose: input.purpose,
                body: input.body,
                expiresAt
              });
              if (out) {
                setNoticeMsg(`Encrypted and stored ${out.record.id} across all ${overview.adapters.length} adapters.`);
                await loadOverview();
              }
            }}
            onRead={async (subjectId, purpose) => {
              const out = await postJson<{ memories: DecryptedMemory[] }>("/api/memories/read", {
                tenantId: overview.tenantId,
                subjectId,
                purpose
              });
              await loadOverview();
              return out?.memories ?? [];
            }}
            onSearch={async (subjectId, purpose, query) => {
              const out = await postJson<{ memories: DecryptedMemory[] }>("/api/memories/search", {
                tenantId: overview.tenantId,
                subjectId,
                purpose,
                query
              });
              await loadOverview();
              return out?.memories ?? [];
            }}
            onSweepExpired={async () => {
              const out = await postJson<{ deletedIds: string[] }>("/api/retention/sweep", {});
              if (out) {
                setNoticeMsg(`Retention sweeper removed ${out.deletedIds.length} expired memory record(s) across all adapters.`);
                await loadOverview();
              }
            }}
          />
        )}

        {tab === "consents" && (
          <ConsentPanel
            subjects={overview.subjects}
            consents={overview.consents}
            apiConnected={apiConnected}
            onGrant={async (subjectId, purpose) => {
              const out = await postJson("/api/consents/grant", { tenantId: overview.tenantId, subjectId, purpose });
              if (out) {
                setNoticeMsg(`Granted "${purpose}" consent for ${subjectId}.`);
                await loadOverview();
              }
            }}
            onRevoke={async (subjectId, purpose) => {
              const out = await postJson("/api/consents/revoke", { tenantId: overview.tenantId, subjectId, purpose });
              if (out) {
                setNoticeMsg(`Revoked "${purpose}" consent for ${subjectId}.`);
                await loadOverview();
              }
            }}
          />
        )}

        {tab === "erasure" && (
          <ErasurePanel
            subjects={overview.subjects}
            jobs={overview.erasureJobs}
            actorRole={actorRole}
            apiConnected={apiConnected}
            onErase={async (subjectId) => {
              const out = await postJson<{ job: { id: string } }>("/api/erasure", {
                tenantId: overview.tenantId,
                subjectId
              });
              if (out) {
                setNoticeMsg(`Completed verified erasure job ${out.job.id} and destroyed subject DEK.`);
                await loadOverview();
              }
            }}
            onVerifyReceipt={async (receipt: SignedErasureReceipt) => {
              const out = await postJson<{ valid: boolean }>("/api/receipts/verify", {
                receipt,
                publicKeyPem: overview.publicKeyPem
              });
              return Boolean(out?.valid);
            }}
          />
        )}

        {tab === "audit" && (
          <AuditPanel
            entries={overview.auditEntries}
            verification={overview.auditVerification}
            onRefreshVerify={loadOverview}
          />
        )}

        {tab === "adapters" && (
          <AdaptersPanel
            adapters={overview.adapters}
            keyId={overview.keyId}
            publicKeyPem={overview.publicKeyPem}
          />
        )}
      </main>
    </div>
  );
}
