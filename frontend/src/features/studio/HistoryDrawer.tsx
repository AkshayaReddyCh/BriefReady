import { useEffect, useRef, useState } from "react";
import { X, GitCompare } from "lucide-react";
import type {
  ActivityRow,
  VersionComparison,
  VersionSummary,
} from "@/services/workflow";

function friendlyEventLabel(eventType: string): string {
  const map: Record<string, string> = {
    apply: "Analysis saved",
    review: "Requirements reviewed",
    project_created: "Project created",
    analysis_applied: "Analysis saved",
    questionnaire_published: "Questionnaire shared",
    client_submitted: "Client responded",
    review_staged: "Review prepared",
    version_created: "New version saved",
    alignment_invited: "Alignment invitation sent",
    alignment_agreed: "Decision mutually agreed",
    alignment_rejected: "Proposal rejected",
    design_offered: "Visual references offered",
    design_preferences: "Visual preferences received",
    design_agreed: "Visual direction agreed",
    brief_updated: "Brief updated",
    link_revoked: "Share link revoked",
  };
  return map[eventType] ?? eventType.replace(/_/g, " ");
}

function friendlyDate(iso?: string): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export function HistoryDrawer({
  open,
  onClose,
  activity,
  versions,
  onCompare,
}: {
  open: boolean;
  onClose: () => void;
  activity: ActivityRow[];
  versions: VersionSummary[];
  onCompare?: (before: number, after: number) => Promise<VersionComparison>;
}) {
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [tab, setTab] = useState<"timeline" | "versions">("timeline");
  const [expandedEvent, setExpandedEvent] = useState<string | number | null>(null);
  const [before, setBefore] = useState(1);
  const [after, setAfter] = useState(2);
  const [diff, setDiff] = useState<VersionComparison | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (versions.length >= 2) {
      setBefore(versions[versions.length - 1].version_number);
      setAfter(versions[0].version_number);
    }
  }, [versions]);

  useEffect(() => {
    if (!open) return;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function runCompare() {
    if (!onCompare) return;
    setBusy(true);
    setError("");
    try {
      setDiff(await onCompare(before, after));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not compare versions.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="drawer-panel">
        <div className="drawer-header">
          <div>
            <p className="studio-eyebrow" style={{ marginBottom: 4 }}>
              Project History
            </p>
            <h3 id="history-drawer-title">Activity & Versions</h3>
          </div>
          <button
            ref={closeBtn}
            type="button"
            className="studio-btn studio-btn-ghost"
            aria-label="Close history"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>

        <div
          style={{
            display: "flex",
            gap: 6,
            padding: "0 24px",
            borderBottom: "1px solid var(--line)",
          }}
        >
          <button
            type="button"
            className="studio-nav-btn"
            aria-current={tab === "timeline" ? "page" : undefined}
            onClick={() => setTab("timeline")}
          >
            Timeline ({activity.length})
          </button>
          <button
            type="button"
            className="studio-nav-btn"
            aria-current={tab === "versions" ? "page" : undefined}
            onClick={() => setTab("versions")}
          >
            Versions ({versions.length})
          </button>
        </div>

        <div className="drawer-body">
          {tab === "timeline" && (
            <>
              {!activity.length && (
                <p style={{ color: "#5b382f" }}>
                  No saved project events yet. Events appear as you analyze,
                  share, receive responses and agree on decisions.
                </p>
              )}
              {activity.map((item, idx) => {
                const key = item.id ?? idx;
                const isClickable =
                  /version|apply|review|questionnaire|submitted|client|design|alignment/i.test(
                    item.event_type,
                  );
                const open = expandedEvent === key;
                const goToVersions = /version|apply/i.test(item.event_type) && versions.length > 0;
                return (
                  <div className="drawer-section" key={key}>
                    {isClickable ? (
                      <button
                        type="button"
                        style={{
                          width: "100%",
                          textAlign: "left",
                          background: "transparent",
                          border: 0,
                          padding: 0,
                          cursor: "pointer",
                          color: "inherit",
                          display: "block",
                        }}
                        aria-expanded={open}
                        onClick={() => setExpandedEvent(open ? null : key)}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            gap: 8,
                          }}
                        >
                          <strong>{friendlyEventLabel(item.event_type)}</strong>
                          <span style={{ fontSize: "0.8125rem", color: "#6b4136" }}>
                            {item.actor_role} · {open ? "Hide" : "Details"}
                          </span>
                        </div>
                        <p style={{ margin: "4px 0 4px", color: "#4a2b24" }}>
                          {item.description}
                        </p>
                        <span style={{ fontSize: "0.8125rem", color: "#6b4136" }}>
                          {friendlyDate(item.created_at)}
                        </span>
                      </button>
                    ) : (
                      <>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            gap: 8,
                          }}
                        >
                          <strong>{friendlyEventLabel(item.event_type)}</strong>
                          <span style={{ fontSize: "0.8125rem", color: "#6b4136" }}>
                            {item.actor_role}
                          </span>
                        </div>
                        <p style={{ margin: "4px 0 4px", color: "#4a2b24" }}>
                          {item.description}
                        </p>
                        <span style={{ fontSize: "0.8125rem", color: "#6b4136" }}>
                          {friendlyDate(item.created_at)}
                        </span>
                      </>
                    )}
                    {open && (
                      <div
                        style={{
                          marginTop: 10,
                          padding: "10px 12px",
                          borderRadius: 10,
                          background: "#fffaf5",
                          border: "1px solid var(--line)",
                          fontSize: "0.9rem",
                        }}
                      >
                        <p style={{ margin: "0 0 6px" }}>
                          <strong>Recorded by:</strong> {item.actor_role}
                        </p>
                        <p style={{ margin: 0 }}>
                          <strong>When:</strong> {friendlyDate(item.created_at)}
                        </p>
                        {goToVersions && (
                          <button
                            type="button"
                            className="studio-btn"
                            style={{ marginTop: 10, minHeight: 38 }}
                            onClick={() => setTab("versions")}
                          >
                            View saved versions →
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}

          {tab === "versions" && (
            <>
              {!versions.length && (
                <p style={{ color: "#5b382f" }}>
                  No saved versions yet. Apply your initial review to create
                  Version 1.
                </p>
              )}
              {versions.map((v) => (
                <div className="drawer-section" key={v.id}>
                  <strong>
                    Version {v.version_number} · {v.label}
                  </strong>
                  <p
                    style={{
                      margin: "4px 0 0",
                      fontSize: "0.875rem",
                      color: "#6b4136",
                    }}
                  >
                    {v.approval_status} · {friendlyDate(v.created_at)}
                  </p>
                </div>
              ))}

              {versions.length >= 2 && onCompare && (
                <div className="drawer-section">
                  <h4>Compare two versions</h4>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                      marginBottom: 12,
                    }}
                  >
                    <select
                      aria-label="Earlier version"
                      value={before}
                      onChange={(e) => {
                        setDiff(null);
                        setBefore(Number(e.target.value));
                      }}
                    >
                      {versions.map((v) => (
                        <option key={v.id} value={v.version_number}>
                          v{v.version_number} · {v.label}
                        </option>
                      ))}
                    </select>
                    <span>→</span>
                    <select
                      aria-label="Later version"
                      value={after}
                      onChange={(e) => {
                        setDiff(null);
                        setAfter(Number(e.target.value));
                      }}
                    >
                      {versions.map((v) => (
                        <option key={v.id} value={v.version_number}>
                          v{v.version_number} · {v.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="studio-btn"
                      disabled={busy || before === after}
                      onClick={() => void runCompare()}
                    >
                      <GitCompare size={15} /> Compare
                    </button>
                  </div>
                  {error && <p role="alert">{error}</p>}
                  {diff && (
                    <div aria-live="polite">
                      <p style={{ fontWeight: 600 }}>
                        Version {before} → Version {after} ·{" "}
                        {diff.changes.length} change
                        {diff.changes.length === 1 ? "" : "s"}
                      </p>
                      {diff.changes.map((c) => (
                        <div
                          key={c.id}
                          style={{
                            padding: "10px 12px",
                            borderLeft: "3px solid var(--peach)",
                            background: "#fff",
                            marginBottom: 10,
                          }}
                        >
                          <div
                            style={{
                              fontSize: "0.78rem",
                              fontWeight: 700,
                              textTransform: "uppercase",
                              color: "#7c3520",
                            }}
                          >
                            {c.kind}
                          </div>
                          <strong>
                            {c.after?.title ?? c.before?.title ?? c.id}
                          </strong>
                          {c.before && c.after && (
                            <p style={{ fontSize: "0.875rem", margin: "4px 0" }}>
                              Before: {c.before.status} → After: {c.after.status}
                            </p>
                          )}
                          <p style={{ fontSize: "0.9rem", margin: "4px 0 0" }}>
                            {c.impact}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
