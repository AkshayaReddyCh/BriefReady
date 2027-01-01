import { useEffect, useRef } from "react";
import { X, ArrowRight, Link2 } from "lucide-react";

export interface DecisionPanelItem {
  id: string;
  title: string;
  status: string;
  priority?: string;
  blocking?: boolean;
  interpretation?: string;
  whyItMatters?: string;
  consequences?: string;
  evidence?: Array<{ start_offset: number; end_offset: number; quote: string }>;
  dependencies?: Array<{ id: string; title: string; status?: string }>;
  question?: {
    id: string;
    label: string;
    options?: string[];
    whyItMatters?: string;
  } | null;
  answer?: string;
  resolution?: string;
  history?: string[];
}

const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  Confirmed: { label: "Confirmed", cls: "status-confirmed" },
  Ambiguous: { label: "Unclear", cls: "status-unclear" },
  Contradictory: { label: "Conflicting", cls: "status-conflicting" },
  Missing: { label: "Missing", cls: "status-missing" },
  Excluded: { label: "Excluded", cls: "status-excluded" },
  Optional: { label: "Suggested", cls: "status-suggested" },
  "Requires client clarification": {
    label: "Unclear",
    cls: "status-unclear",
  },
  "Client clarification": { label: "Unclear", cls: "status-unclear" },
};

export function statusMeta(status: string) {
  return STATUS_LABEL[status] ?? { label: status, cls: "" };
}

export function DecisionPanel({
  item,
  onClose,
  onSelectDependency,
  onOpenQuestion,
  onOpenAlign,
}: {
  item: DecisionPanelItem | null;
  onClose: () => void;
  onSelectDependency?: (id: string) => void;
  onOpenQuestion?: (questionId: string) => void;
  onOpenAlign?: (requirementId: string) => void;
}) {
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!item) return;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, onClose]);

  if (!item) return null;
  const meta = statusMeta(item.status);

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="decision-panel-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="drawer-panel">
        <div className="drawer-header">
          <div>
            <span className={`status-tag ${meta.cls}`}>
              {meta.label}
              {item.blocking ? " · Blocking" : ""}
              {item.priority === "High" ? " · High priority" : ""}
            </span>
            <h3 id="decision-panel-title">{item.title}</h3>
          </div>
          <button
            ref={closeBtn}
            type="button"
            className="studio-btn studio-btn-ghost"
            aria-label="Close decision details"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>

        <div className="drawer-body">
          {item.interpretation && (
            <section className="drawer-section">
              <h4>Interpretation</h4>
              <p dir="auto">{item.interpretation}</p>
            </section>
          )}

          {(item.whyItMatters || item.consequences) && (
            <section className="drawer-section">
              <h4>Why it matters</h4>
              {item.whyItMatters && <p>{item.whyItMatters}</p>}
              {item.consequences && (
                <p>
                  <strong>If left open:</strong> {item.consequences}
                </p>
              )}
            </section>
          )}

          <section className="drawer-section">
            <h4>Original client evidence</h4>
            {item.evidence && item.evidence.length > 0 ? (
              item.evidence.map((ev, i) => (
                <blockquote
                  key={`${ev.start_offset}-${i}`}
                  className="drawer-quote"
                  dir="auto"
                >
                  “{ev.quote}”
                </blockquote>
              ))
            ) : (
              <p style={{ color: "#6b4136" }}>
                No explicit quote in the original message. This decision was
                flagged as missing or needing clarification.
              </p>
            )}
          </section>

          {item.dependencies && item.dependencies.length > 0 && (
            <section className="drawer-section">
              <h4>Connected decisions</h4>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {item.dependencies.map((dep) => (
                  <button
                    key={dep.id}
                    type="button"
                    className="studio-btn"
                    style={{ justifyContent: "space-between", width: "100%" }}
                    onClick={() => onSelectDependency?.(dep.id)}
                  >
                    <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                      <Link2 size={15} /> {dep.title}
                    </span>
                    {dep.status && (
                      <span className="status-tag">{statusMeta(dep.status).label}</span>
                    )}
                  </button>
                ))}
              </div>
            </section>
          )}

          {item.question && (
            <section className="drawer-section">
              <h4>Clarification question</h4>
              <p dir="auto" style={{ fontWeight: 600 }}>
                {item.question.label}
              </p>
              {item.question.whyItMatters && (
                <p style={{ color: "#5b382f", fontSize: "0.9rem" }}>
                  {item.question.whyItMatters}
                </p>
              )}
              {item.question.options && item.question.options.length > 0 && (
                <ul style={{ margin: "8px 0 12px 18px" }}>
                  {item.question.options.map((opt) => (
                    <li key={opt}>{opt}</li>
                  ))}
                </ul>
              )}
              {onOpenQuestion && (
                <button
                  type="button"
                  className="studio-btn studio-btn-primary"
                  onClick={() => {
                    onOpenQuestion(item.question!.id);
                    onClose();
                  }}
                >
                  Go to question <ArrowRight size={15} />
                </button>
              )}
            </section>
          )}

          {item.answer && (
            <section className="drawer-section">
              <h4>Client answer</h4>
              <p dir="auto">{item.answer}</p>
            </section>
          )}

          {item.resolution && (
            <section className="drawer-section">
              <h4>Resolution & agreement</h4>
              <p dir="auto">{item.resolution}</p>
            </section>
          )}

          {onOpenAlign && (
            <section className="drawer-section">
              <button
                type="button"
                className="studio-btn"
                onClick={() => {
                  onOpenAlign(item.id);
                  onClose();
                }}
              >
                Align expectations on this decision <ArrowRight size={15} />
              </button>
            </section>
          )}

          {item.history && item.history.length > 0 && (
            <section className="drawer-section">
              <h4>Decision history</h4>
              <ul style={{ margin: "6px 0 0 18px", color: "#5b382f" }}>
                {item.history.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
