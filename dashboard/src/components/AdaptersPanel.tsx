import { AlertTriangle, Scale } from "lucide-react";
import type { AdapterStat } from "../types";
import { DotMatrix } from "./DotMatrix";

interface AdaptersPanelProps {
  adapters: AdapterStat[];
  keyId: string;
  publicKeyPem: string;
}

const KIND_STYLE: Record<AdapterStat["kind"], { gradient: string; eyebrow: string }> = {
  primary: { gradient: "signal-ember", eyebrow: "Primary store" },
  search: { gradient: "signal-slate", eyebrow: "Search index" },
  cache: { gradient: "signal-dune", eyebrow: "TTL cache" }
};

export function AdaptersPanel({ adapters, keyId, publicKeyPem }: AdaptersPanelProps) {
  return (
    <section aria-label="Registered adapters and security boundaries" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div>
        <h2 className="section-title">Registered adapters and stated boundaries</h2>
        <p className="section-sub">Lethe can only delete and verify copies held inside registered adapters.</p>
      </div>

      <div className="signal-grid three">
        {adapters.map((a) => {
          const style = KIND_STYLE[a.kind];
          return (
            <article key={a.name} className={`signal ${style.gradient}`} style={{ minHeight: 230 }}>
              <div className="signal-head">
                <div>
                  <div className="eyebrow">{style.eyebrow}</div>
                  <h3 className="signal-title mono" style={{ fontSize: 17 }}>{a.name}</h3>
                </div>
                <span className="badge badge-glass">
                  <span className="status-dot ok" aria-hidden="true" /> {a.kind}
                </span>
              </div>
              <p className="signal-desc">{a.verificationScope}</p>
              <div className="signal-value">
                <DotMatrix value={a.rowCount} dot={6} gap={3} label={`${a.rowCount} stored rows`} />
                <span className="signal-unit">stored rows</span>
              </div>
            </article>
          );
        })}
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-head">
            <h3 className="panel-title" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <AlertTriangle size={16} /> Documented MVP gaps
            </h3>
          </div>
          <div className="panel-body note-list">
            <div>
              <strong>Environment KEK:</strong> The MVP wraps subject DEKs with an environment KEK (LETHE_KEK_HEX).
              Production deployments must back KeyManagementModule with a managed KMS.
            </div>
            <div>
              <strong>External copies outside Lethe:</strong> Third-party application logs, CDN caches, or external
              LLM provider retention buffers cannot be verified by Lethe adapters.
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <h3 className="panel-title" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Scale size={16} /> Legal limits and public verification key
            </h3>
          </div>
          <div className="panel-body">
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-2)" }}>
              Lethe provides cryptographic erasure and verification primitives, not legal certification. Have a
              lawyer review any real compliance deployment.
            </p>
            <div className="field-label">Ed25519 receipt public key ({keyId})</div>
            <pre className="code-block">{publicKeyPem}</pre>
          </div>
        </div>
      </div>
    </section>
  );
}
