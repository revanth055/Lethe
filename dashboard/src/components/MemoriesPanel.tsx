import { useState } from "react";
import { Plus, Search, Eye, Clock, Lock } from "lucide-react";
import type { DecryptedMemory, MemoryMetadata, SubjectKeyState } from "../types";
import { DotMatrix } from "./DotMatrix";
import { Orbit, Ticks } from "./Decor";

interface MemoriesPanelProps {
  tenantId: string;
  subjects: SubjectKeyState[];
  memoriesMeta: MemoryMetadata[];
  apiConnected: boolean;
  onWrite: (input: {
    subjectId: string;
    namespace: string;
    purpose: string;
    body: string;
    ttlDays: number;
  }) => Promise<void>;
  onRead: (subjectId: string, purpose: string) => Promise<DecryptedMemory[]>;
  onSearch: (subjectId: string, purpose: string, query: string) => Promise<DecryptedMemory[]>;
  onSweepExpired: () => Promise<void>;
}

const PURPOSES = ["support", "personalization", "analytics", "billing_context"];

export function MemoriesPanel({
  subjects,
  memoriesMeta,
  apiConnected,
  onWrite,
  onRead,
  onSearch,
  onSweepExpired
}: MemoriesPanelProps) {
  const [subjectId, setSubjectId] = useState(subjects[0]?.subjectId ?? "subj_maya_lin");
  const [namespace, setNamespace] = useState("agent_preferences");
  const [purpose, setPurpose] = useState("support");
  const [ttlDays, setTtlDays] = useState("30");
  const [body, setBody] = useState("");

  const [querySubject, setQuerySubject] = useState(subjects[0]?.subjectId ?? "subj_maya_lin");
  const [queryPurpose, setQueryPurpose] = useState("support");
  const [searchText, setSearchText] = useState("");
  const [results, setResults] = useState<DecryptedMemory[] | null>(null);

  const nowIso = new Date().toISOString();
  const expiredCount = memoriesMeta.filter((m) => m.expiresAt <= nowIso).length;
  const liveCount = memoriesMeta.length - expiredCount;
  // Share of rows still inside their retention window, for the tick marker
  const liveShare = memoriesMeta.length === 0 ? 1 : liveCount / memoriesMeta.length;

  async function handleWriteSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() || !subjectId.trim()) return;
    await onWrite({
      subjectId: subjectId.trim(),
      namespace: namespace.trim() || "default",
      purpose,
      body: body.trim(),
      ttlDays: Number(ttlDays)
    });
    setBody("");
  }

  async function handleReadClick() {
    const rows = await onRead(querySubject, queryPurpose);
    setResults(rows);
  }

  async function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!searchText.trim()) {
      await handleReadClick();
      return;
    }
    const rows = await onSearch(querySubject, queryPurpose, searchText);
    setResults(rows);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="signal-grid">
        {/* Retention signal */}
        <article className="signal signal-ember">
          <div className="signal-head">
            <div>
              <div className="eyebrow">Retention</div>
              <h3 className="signal-title">Rows past their expiry</h3>
            </div>
            <span className="badge badge-glass">{expiredCount === 0 ? "Clean" : "Sweep due"}</span>
          </div>
          <p className="signal-desc">
            Reads already skip expired rows. The sweeper deletes them from every adapter and logs each deletion.
          </p>
          <div className="signal-value">
            <DotMatrix value={expiredCount} dot={7} gap={4} label={`${expiredCount} expired rows`} />
            <span className="signal-unit">expired</span>
          </div>
          <div>
            <Ticks position={liveShare} />
            <div className="tick-labels">
              <span>expired</span>
              <span>{liveCount} within TTL</span>
              <span>live</span>
            </div>
          </div>
          <div className="signal-actions">
            <button type="button" className="btn btn-glass" disabled={!apiConnected} onClick={onSweepExpired}>
              <Clock size={14} /> Run retention sweeper
            </button>
          </div>
        </article>

        {/* Storage signal */}
        <article className="signal signal-moss">
          <div className="signal-head">
            <div>
              <div className="eyebrow">At rest</div>
              <h3 className="signal-title">Ciphertext in the primary store</h3>
            </div>
            <span className="badge badge-glass">
              <Lock size={12} /> Envelope encrypted
            </span>
          </div>
          <p className="signal-desc">
            Each subject has its own AES-256-GCM key. Destroy the key and every backup copy becomes unreadable.
          </p>
          <div className="signal-value">
            <DotMatrix value={memoriesMeta.length} dot={7} gap={4} label={`${memoriesMeta.length} stored rows`} />
            <span className="signal-unit">rows</span>
          </div>
          <Orbit />
        </article>
      </div>

      <div className="grid-2">
        {/* Write Encrypted Memory */}
        <form onSubmit={handleWriteSubmit} className="panel">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">Write memory across all adapters</h3>
              <p className="panel-sub">Encrypted with the subject's DEK. If any adapter fails, the write rolls back.</p>
            </div>
          </div>
          <div className="panel-body">
            <div className="field-row">
              <label className="field">
                <span className="field-label">Subject ID</span>
                <input className="input mono" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} required />
              </label>
              <label className="field">
                <span className="field-label">Namespace</span>
                <input className="input mono" value={namespace} onChange={(e) => setNamespace(e.target.value)} required />
              </label>
            </div>

            <div className="field-row">
              <label className="field">
                <span className="field-label">Purpose</span>
                <select className="select" value={purpose} onChange={(e) => setPurpose(e.target.value)}>
                  {PURPOSES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Retention TTL (days)</span>
                <input className="input mono" type="number" value={ttlDays} onChange={(e) => setTtlDays(e.target.value)} />
              </label>
            </div>

            <label className="field">
              <span className="field-label">Memory content (encrypted before storage)</span>
              <textarea
                className="textarea"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Example: Customer prefers invoice reminders on Mondays."
                required
              />
            </label>

            <div>
              <button type="submit" className="btn btn-primary" disabled={!apiConnected}>
                <Plus size={14} /> Write memory
              </button>
            </div>
          </div>
        </form>

        {/* Consent-Gated Read & Search */}
        <form onSubmit={handleSearchSubmit} className="panel">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">Consent-gated read and search</h3>
              <p className="panel-sub">Refuses purposes without active consent and leaves out rows past expires_at.</p>
            </div>
          </div>
          <div className="panel-body">
            <div className="field-row">
              <label className="field">
                <span className="field-label">Subject ID</span>
                <select className="select mono" value={querySubject} onChange={(e) => setQuerySubject(e.target.value)}>
                  {subjects.map((s) => (
                    <option key={s.subjectId} value={s.subjectId}>{s.subjectId}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Purpose</span>
                <select className="select" value={queryPurpose} onChange={(e) => setQueryPurpose(e.target.value)}>
                  {PURPOSES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="field">
              <span className="field-label">Search tokens (optional)</span>
              <input
                className="input"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Example: webhook billing"
              />
            </label>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn" disabled={!apiConnected} onClick={handleReadClick}>
                <Eye size={14} /> Read all for purpose
              </button>
              <button type="submit" className="btn btn-primary" disabled={!apiConnected}>
                <Search size={14} /> Search index
              </button>
            </div>

            {results !== null && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 4 }}>
                <div className="field-label">
                  Returned {results.length} decrypted {results.length === 1 ? "memory" : "memories"}
                </div>
                {results.length === 0 ? (
                  <div className="cell-muted">No non-expired memories matched this consented purpose.</div>
                ) : (
                  results.map((m) => (
                    <div key={m.id} className="result-item">
                      <div className="result-meta">
                        <span className="mono" style={{ fontWeight: 600, color: "var(--ink)" }}>
                          {m.id} ({m.namespace})
                        </span>
                        <span className="mono">expires {m.expiresAt.slice(0, 10)}</span>
                      </div>
                      <div style={{ fontSize: 13.5 }}>{m.body}</div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </form>
      </div>

      {/* Encrypted At-Rest Table */}
      <div className="panel">
        <div className="panel-head">
          <div>
            <h3 className="panel-title">Stored rows at rest</h3>
            <p className="panel-sub">The primary store only ever holds ciphertext. This is what an attacker with the database would see.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Memory ID</th>
                <th>Subject</th>
                <th>Namespace</th>
                <th>Purpose</th>
                <th>Expires at</th>
                <th>Ciphertext at rest</th>
              </tr>
            </thead>
            <tbody>
              {memoriesMeta.map((row) => {
                const isExpired = row.expiresAt <= nowIso;
                return (
                  <tr key={row.id}>
                    <td className="mono cell-strong">{row.id}</td>
                    <td className="mono cell-sm">{row.subjectId}</td>
                    <td className="mono cell-sm">{row.namespace}</td>
                    <td><span className="badge badge-info">{row.purpose}</span></td>
                    <td>
                      <span className={`badge ${isExpired ? "badge-warn" : "badge-ok"}`}>
                        <span className={`status-dot ${isExpired ? "warn" : "ok"}`} aria-hidden="true" />
                        {row.expiresAt.slice(0, 10)} {isExpired ? "(expired)" : ""}
                      </span>
                    </td>
                    <td className="mono cell-muted">{row.ciphertextPreview}</td>
                  </tr>
                );
              })}
              {memoriesMeta.length === 0 && (
                <tr>
                  <td colSpan={6} className="cell-muted">No stored memory rows in the primary table.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
