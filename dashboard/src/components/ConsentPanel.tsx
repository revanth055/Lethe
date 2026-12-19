import type { ConsentRecord, SubjectKeyState } from "../types";

interface ConsentPanelProps {
  subjects: SubjectKeyState[];
  consents: ConsentRecord[];
  apiConnected: boolean;
  onGrant: (subjectId: string, purpose: string) => Promise<void>;
  onRevoke: (subjectId: string, purpose: string) => Promise<void>;
}

const PURPOSES = ["support", "personalization", "analytics", "billing_context"];

export function ConsentPanel({ subjects, consents, apiConnected, onGrant, onRevoke }: ConsentPanelProps) {
  return (
    <section aria-label="Purpose-based consent matrix" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div>
        <h2 className="section-title">Purpose-based consent ledger</h2>
        <p className="section-sub">
          Reads and searches are refused unless the subject holds active consent for the requested purpose.
        </p>
      </div>

      <div className="panel">
        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Subject</th>
                <th>Key status</th>
                {PURPOSES.map((p) => (
                  <th key={p}>{p}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {subjects.map((subj) => (
                <tr key={subj.subjectId}>
                  <td className="mono cell-strong">{subj.subjectId}</td>
                  <td>
                    {subj.hasActiveKey ? (
                      <span className="badge badge-ok">
                        <span className="status-dot ok" aria-hidden="true" /> DEK active
                      </span>
                    ) : (
                      <span className="badge badge-err">
                        <span className="status-dot err" aria-hidden="true" /> DEK destroyed
                      </span>
                    )}
                  </td>
                  {PURPOSES.map((purpose) => {
                    const rec = consents.find((c) => c.subjectId === subj.subjectId && c.purpose === purpose);
                    const active = Boolean(rec && rec.revokedAt === null);
                    const disabled = !apiConnected || (!active && !subj.hasActiveKey);
                    return (
                      <td key={purpose}>
                        <div className="switch-cell">
                          <button
                            type="button"
                            role="switch"
                            className="switch"
                            aria-checked={active}
                            aria-label={`${purpose} consent for ${subj.subjectId}`}
                            disabled={disabled}
                            onClick={() =>
                              active ? onRevoke(subj.subjectId, purpose) : onGrant(subj.subjectId, purpose)
                            }
                          />
                          <span className="switch-caption">{active ? "consented" : "refused"}</span>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
