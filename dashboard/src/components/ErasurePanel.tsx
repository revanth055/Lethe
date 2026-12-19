import { useState } from "react";
import { Trash2, ShieldCheck, ShieldAlert, KeyRound, Download } from "lucide-react";
import type { ActorRole, ErasureJob, SignedErasureReceipt, SubjectKeyState } from "../types";
import { DotMatrix } from "./DotMatrix";
import { Rings } from "./Decor";

interface ErasurePanelProps {
  subjects: SubjectKeyState[];
  jobs: ErasureJob[];
  actorRole: ActorRole;
  apiConnected: boolean;
  onErase: (subjectId: string) => Promise<void>;
  onVerifyReceipt: (receipt: SignedErasureReceipt) => Promise<boolean>;
}

export function ErasurePanel({
  subjects,
  jobs,
  actorRole,
  apiConnected,
  onErase,
  onVerifyReceipt
}: ErasurePanelProps) {
  const [targetSubject, setTargetSubject] = useState(subjects[0]?.subjectId ?? "subj_maya_lin");
  const [selectedJobId, setSelectedJobId] = useState<string | null>(jobs[0]?.id ?? null);
  const [verifyStatus, setVerifyStatus] = useState<{ label: string; valid: boolean } | null>(null);

  const selectedJob = jobs.find((j) => j.id === selectedJobId) ?? jobs[0] ?? null;
  const completedCount = jobs.filter((j) => j.status === "completed").length;

  async function handleVerify(tamper: boolean) {
    if (!selectedJob?.receipt) return;
    const candidate: SignedErasureReceipt = JSON.parse(JSON.stringify(selectedJob.receipt));
    if (tamper) {
      candidate.payload.finishedAt = "2099-01-01T00:00:00.000Z";
    }
    const valid = await onVerifyReceipt(candidate);
    setVerifyStatus({
      valid,
      label: tamper
        ? valid
          ? "Unexpected pass on tampered payload"
          : "Signature rejected as expected after modifying finishedAt."
        : valid
          ? "Ed25519 signature verified against public key."
          : "Signature verification failed."
    });
  }

  function downloadReceipt(receipt: SignedErasureReceipt) {
    const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `erasure-receipt-${receipt.payload.requestId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section aria-label="Verified subject erasure and signed receipts" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <article className="signal signal-rose">
        <Rings />
        <div className="signal-head">
          <div>
            <div className="eyebrow">Right to erasure</div>
            <h3 className="signal-title">Erase a subject everywhere</h3>
          </div>
          <span className="badge badge-glass">
            <span className={`status-dot ${actorRole === "admin" ? "ok" : "err"}`} aria-hidden="true" />
            Role: {actorRole}
          </span>
        </div>
        <p className="signal-desc">
          Admin only. Deletes from the primary store, search index and cache, checks that zero rows remain, destroys
          the subject's key and signs an Ed25519 receipt.
        </p>

        <div className="signal-value">
          <DotMatrix value={completedCount} dot={7} gap={4} label={`${completedCount} completed erasures`} />
          <span className="signal-unit">completed erasures</span>
        </div>

        <div className="signal-actions">
          <label className="field">
            <span className="sr-only">Subject to erase</span>
            <select
              className="select select-glass mono"
              value={targetSubject}
              onChange={(e) => setTargetSubject(e.target.value)}
            >
              {subjects.map((s) => (
                <option key={s.subjectId} value={s.subjectId}>
                  {s.subjectId} ({s.hasActiveKey ? "DEK active" : "DEK destroyed"})
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn btn-light"
            disabled={!apiConnected}
            onClick={async () => {
              setVerifyStatus(null);
              await onErase(targetSubject);
            }}
          >
            <Trash2 size={14} /> Erase subject and destroy DEK
          </button>
        </div>
      </article>

      <div className="grid-2">
        {/* Erasure Jobs History */}
        <div className="panel">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">Erasure jobs ({jobs.length})</h3>
              <p className="panel-sub">Select a job to inspect its receipt.</p>
            </div>
          </div>
          <div className="table-wrap">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Job ID</th>
                  <th>Subject</th>
                  <th>Status</th>
                  <th>Verified steps</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr
                    key={job.id}
                    className={`clickable ${selectedJob?.id === job.id ? "selected" : ""}`}
                    tabIndex={0}
                    aria-selected={selectedJob?.id === job.id}
                    onClick={() => {
                      setSelectedJobId(job.id);
                      setVerifyStatus(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedJobId(job.id);
                        setVerifyStatus(null);
                      }
                    }}
                  >
                    <td className="mono cell-strong">{job.id}</td>
                    <td className="mono cell-sm">{job.subjectId}</td>
                    <td>
                      <span className={`badge ${job.status === "completed" ? "badge-ok" : "badge-err"}`}>
                        <span className={`status-dot ${job.status === "completed" ? "ok" : "err"}`} aria-hidden="true" />
                        {job.status}
                      </span>
                    </td>
                    <td className="mono cell-sm">
                      {job.steps.filter((s) => s.status === "verified").length} / {job.steps.length}
                    </td>
                  </tr>
                ))}
                {jobs.length === 0 && (
                  <tr>
                    <td colSpan={4} className="cell-muted">
                      No erasure jobs yet. Run one above to get a signed receipt.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Receipt Inspector & Offline Verifier */}
        <div className="panel">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">Signed Ed25519 erasure receipt</h3>
              <p className="panel-sub">Verifiable offline with the public key on the Adapters tab.</p>
            </div>
            {selectedJob?.receipt && (
              <button type="button" className="btn btn-sm" onClick={() => downloadReceipt(selectedJob.receipt!)}>
                <Download size={13} /> Download JSON
              </button>
            )}
          </div>
          <div className="panel-body">
            {selectedJob?.receipt ? (
              <>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={!apiConnected}
                    onClick={() => handleVerify(false)}
                  >
                    <ShieldCheck size={14} /> Verify receipt signature
                  </button>
                  <button type="button" className="btn btn-sm" disabled={!apiConnected} onClick={() => handleVerify(true)}>
                    <ShieldAlert size={14} /> Test tamper detection
                  </button>
                </div>

                {verifyStatus && (
                  <div className={`alert ${verifyStatus.valid ? "alert-ok" : ""}`} role="status">
                    <span>{verifyStatus.label}</span>
                  </div>
                )}

                <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--ok-ink)", fontWeight: 500 }}>
                  <KeyRound size={14} />
                  <span>DEK destroyed at {selectedJob.receipt.payload.keyDestruction.dekDestroyedAt}</span>
                </div>

                <pre className="code-block">{JSON.stringify(selectedJob.receipt, null, 2)}</pre>
              </>
            ) : (
              <div className="cell-muted" style={{ fontSize: 13.5 }}>
                Select a completed erasure job to inspect and verify its Ed25519 receipt.
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
