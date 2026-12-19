import { RefreshCw } from "lucide-react";
import type { AuditEntry } from "../types";
import { DotMatrix } from "./DotMatrix";
import { Waves } from "./Decor";

interface AuditPanelProps {
  entries: AuditEntry[];
  verification: {
    valid: boolean;
    checkedCount: number;
    brokenAtSeq: number | null;
    reason: string | null;
  };
  onRefreshVerify: () => Promise<void>;
}

export function AuditPanel({ entries, verification, onRefreshVerify }: AuditPanelProps) {
  return (
    <section aria-label="Hash-chained audit log" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <article className="signal signal-slate">
        <Waves />
        <div className="signal-head">
          <div>
            <div className="eyebrow">Audit chain</div>
            <h3 className="signal-title">Append-only, hash-chained log</h3>
          </div>
          <span className="badge badge-glass" role="status">
            <span className={`status-dot ${verification.valid ? "ok" : "err"}`} aria-hidden="true" />
            {verification.valid ? "Verified" : "Broken"}
          </span>
        </div>
        <p className="signal-desc">
          {verification.valid
            ? `Every write, read, consent change, sweep and erasure step links to the row before it by SHA-256. Verified end to end across ${verification.checkedCount} rows.`
            : `Chain integrity failed at seq ${verification.brokenAtSeq}: ${verification.reason}`}
        </p>
        <div className="signal-value">
          <DotMatrix value={verification.checkedCount} dot={7} gap={4} label={`${verification.checkedCount} rows checked`} />
          <span className="signal-unit">rows checked</span>
        </div>
        <div className="signal-actions">
          <button type="button" className="btn btn-glass" onClick={onRefreshVerify}>
            <RefreshCw size={14} /> Re-verify chain
          </button>
        </div>
      </article>

      <div className="panel">
        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Seq</th>
                <th>Timestamp (UTC)</th>
                <th>Event</th>
                <th>Payload</th>
                <th>SHA-256 hash</th>
              </tr>
            </thead>
            <tbody>
              {[...entries].reverse().map((row) => (
                <tr key={row.seq}>
                  <td className="mono cell-strong">{row.seq}</td>
                  <td className="mono cell-sm" style={{ whiteSpace: "nowrap" }}>
                    {row.at.replace("T", " ").slice(0, 19)}
                  </td>
                  <td>
                    <span className="badge mono">{row.event}</span>
                  </td>
                  <td className="mono cell-muted">{JSON.stringify(row.payload)}</td>
                  <td className="mono cell-muted">{row.hash.slice(0, 18)}...</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
