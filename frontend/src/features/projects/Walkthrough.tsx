import { useEffect, useState } from "react";
import { JourneyMap } from "./JourneyMap";
import {
  Play,
  Pause,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  HelpCircle,
} from "lucide-react";
import {
  workflowApi,
  type Snapshot,
  type ProjectRow,
} from "@/services/workflow";
import ownerArt from "@/assets/illustrations/owner.png";
import clientArt from "@/assets/illustrations/client.png";
import developerArt from "@/assets/illustrations/developer.png";
import "../studio/studio.css";

type Graph = Awaited<ReturnType<typeof workflowApi.playProject>>;
type Step = Graph["nodes"][number];

function actorIllustration(actor?: string): string {
  const a = (actor ?? "").toLowerCase();
  if (/admin|manager|reception|staff|owner|bakery|team/.test(a)) return ownerArt;
  if (/system|server|app|developer|backend/.test(a)) return developerArt;
  return clientArt;
}

export function Walkthrough({
  project,
  clarify,
  onInspectDecision,
}: {
  project: ProjectRow;
  clarify?: (id: string) => void;
  onInspectDecision?: (requirementId: string) => void;
}) {
  const [result, setResult] = useState<{ graph: Graph; snapshot: Snapshot }>();
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  const number = project.current_version_number;
  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      () =>
        void Promise.all([
          workflowApi.playProject(project.id, { number, mode: "requirements" }),
          workflowApi.getAnalysisVersion(project.id, number),
        ])
          .then(([graph, snapshot]) => {
            if (active) setResult({ graph, snapshot });
          })
          .catch((e) => {
            if (active) fail(e.message);
          }),
      0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [project.id, number, attempt]);
  if (error)
    return (
      <p role="alert">
        {error}{" "}
        <button
          className="studio-btn"
          onClick={() => {
            fail("");
            retry((n) => n + 1);
          }}
        >
          Retry walkthrough
        </button>
      </p>
    );
  if (!result) return <p role="status">Loading version {number}…</p>;
  return (
    <Player
      {...result}
      version={number}
      clarify={clarify}
      onInspectDecision={onInspectDecision}
    />
  );
}

export function Player({
  graph,
  snapshot,
  version,
  clarify,
  onInspectDecision,
}: {
  graph: Graph;
  snapshot: Snapshot;
  version: number;
  clarify?: (id: string) => void;
  onInspectDecision?: (requirementId: string) => void;
}) {
  const [path, visit] = useState([graph.entry]);
  const [playing, play] = useState(false);
  const [open, show] = useState(false);
  const lookup = new Map(graph.nodes.map((n) => [n.id, n]));
  const current = lookup.get(path[path.length - 1]);
  const excluded = new Set(graph.excluded);
  const safe = (n?: Step) =>
    !!n && (!n.requirement || !excluded.has(n.requirement));
  const edges = graph.edges.filter(
    (e) =>
      e.source === current?.id &&
      !path.includes(e.target) &&
      safe(lookup.get(e.target)),
  );
  const decision =
    current?.pause ||
    edges.length > 1 ||
    edges.some((e) => e.kind === "what-if");
  const next = edges.length === 1 && !decision ? edges[0].target : undefined;
  const whatIf = path.some((id) => lookup.get(id)?.kind === "hypothetical");

  function go(id: string) {
    play(false);
    show(false);
    visit([...path, id]);
  }

  useEffect(() => {
    if (!playing) return;
    if (!next) {
      play(false);
      return;
    }
    const timer = setTimeout(() => {
      show(false);
      visit((prev) => [...prev, next]);
    }, 3500);
    return () => clearTimeout(timer);
  }, [next, playing]);

  if (!current || !safe(current))
    return <p role="alert">This version has no accessible starting step.</p>;

  const q = snapshot.questions.find((x) => x.id === current.question_id);
  const title = (id: string) =>
    snapshot.requirements.find((f) => f.id === id)?.title ?? id;
  const quote = current.evidence?.filter(
    (e) =>
      e.start_offset >= 0 &&
      e.end_offset > e.start_offset &&
      Array.from(snapshot.source)
        .slice(e.start_offset, e.end_offset)
        .join("") === e.quote,
  );
  const grounded =
    current.kind === "confirmed" &&
    quote?.length &&
    snapshot.requirements.some(
      (f) => f.id === current.requirement && f.status === "Confirmed",
    );
  const end = current.kind === "outcome";
  const stageBadge = end
    ? "Outcome"
    : current.kind === "confirmed"
      ? grounded
        ? "Confirmed"
        : "Evidence unavailable"
      : current.kind === "hypothetical"
        ? "What-if — not agreed"
        : decision
          ? "Decision paused"
          : "Blocked";

  return (
    <article className="play-stage-wrap">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div>
          <p className="studio-eyebrow" style={{ marginBottom: 2 }}>
            Play My Project · Version {version}
          </p>
          <span style={{ fontSize: "0.9375rem", color: "#5b382f" }}>
            Step {path.length} of your interactive walkthrough
          </span>
        </div>
        {whatIf && (
          <span className="play-whatif-badge">
            <GitBranch size={14} /> What-if path · scope unchanged
          </span>
        )}
      </div>

      {/* Main Stage Browser Frame */}
      <div className="play-frame" aria-live="polite">
        <div className="play-frame-chrome">
          <div className="play-chrome-dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <span>
            {stageBadge}
            {current.actor ? ` · ${current.actor}` : ""}
            {current.actor_is_suggested ? " (suggested role)" : ""}
          </span>
          <span>v{version}</span>
        </div>

        <div className="play-stage-body">
          <div className="play-actor-art">
            <img
              src={actorIllustration(current.actor)}
              alt=""
              aria-hidden="true"
            />
            <div className="play-actor-name">
              {current.actor || "User"}
            </div>
          </div>

          <div>
            {current.requirement && (
              <button
                type="button"
                className="studio-btn studio-btn-ghost"
                style={{ padding: 0, minHeight: 28, fontSize: "0.8125rem", color: "#6b4136" }}
                onClick={() => onInspectDecision?.(current.requirement!)}
              >
                {title(current.requirement)}
              </button>
            )}
            <h3 className="play-step-title" dir="auto">
              {current.action}
            </h3>
            {current.response && (
              <p dir="auto" style={{ margin: "0 0 12px", color: "#4a2b24" }}>
                {current.response}
              </p>
            )}
            {quote?.map((e) => (
              <blockquote
                key={e.start_offset}
                className="drawer-quote"
                dir="auto"
              >
                {e.quote}
              </blockquote>
            ))}
            {current.dependencies?.length ? (
              <p style={{ fontSize: "0.9rem", margin: "10px 0 4px" }}>
                <strong>Depends on:</strong>{" "}
                {current.dependencies.map(title).join(", ")}
              </p>
            ) : null}
            {current.blocked_by?.length ? (
              <p style={{ fontSize: "0.9rem", color: "#8e1f1f", margin: "4px 0" }}>
                <strong>Blocked by {current.blocked_by.map(title).join(", ")}</strong>
              </p>
            ) : null}
            {current.impact && current.impact !== current.response && (
              <p style={{ fontSize: "0.9rem", color: "#5b382f" }}>
                {current.impact}
              </p>
            )}

            {/* Decision Pause & Hypothetical Branches */}
            {(current.question_id || decision) && (
              <div className="play-pause-box">
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                  {current.question_id && (
                    <button
                      type="button"
                      className="studio-btn"
                      aria-expanded={open}
                      onClick={() => {
                        play(false);
                        show(!open);
                      }}
                    >
                      <HelpCircle size={15} /> Clarify this step
                    </button>
                  )}
                </div>

                {open &&
                  (q ? (
                    <section style={{ marginTop: 12 }}>
                      <p style={{ fontWeight: 600, margin: "0 0 6px" }}>
                        {q.label}
                      </p>
                      <ul style={{ margin: "0 0 10px 18px" }}>
                        {q.options.map((o) => (
                          <li key={o}>{o}</li>
                        ))}
                      </ul>
                      {clarify && (
                        <button
                          type="button"
                          className="studio-btn studio-btn-primary"
                          onClick={() => clarify(q.id)}
                        >
                          Open in questionnaire
                        </button>
                      )}
                      <p style={{ fontSize: "0.85rem", color: "#6b4136", marginTop: 8 }}>
                        Exploring a path here never changes agreed scope.
                      </p>
                    </section>
                  ) : (
                    <p role="alert">Question unavailable in this version.</p>
                  ))}

                {decision && (
                  <section style={{ marginTop: open ? 16 : 10 }}>
                    <h4 style={{ fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.08em", margin: "0 0 6px", color: "#6b4136" }}>
                      Explore a possible outcome
                    </h4>
                    <p style={{ fontSize: "0.875rem", color: "#5b382f", margin: "0 0 10px" }}>
                      Each choice is hypothetical — not agreed.
                    </p>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {edges.map((e) => (
                        <button
                          type="button"
                          className="studio-btn"
                          key={e.target}
                          onClick={() => go(e.target)}
                        >
                          {e.label || lookup.get(e.target)?.action}
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Horizontal Route Track */}
      <nav className="play-route" aria-label="Journey route">
        {path.map((id, idx) => {
          const node = lookup.get(id);
          const active = idx === path.length - 1;
          return (
            <button
              key={id}
              type="button"
              className="play-stop"
              aria-current={active ? "step" : undefined}
              onClick={() => {
                play(false);
                show(false);
                visit(path.slice(0, idx + 1));
              }}
            >
              <span className="play-stop-kind">
                Stop {idx + 1}
              </span>
              <strong>{node?.action ?? id}</strong>
            </button>
          );
        })}
      </nav>

      {/* Playback Controls */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button
          type="button"
          className="studio-btn"
          disabled={path.length === 1}
          onClick={() => {
            play(false);
            show(false);
            visit(path.slice(0, -1));
          }}
        >
          <ChevronLeft size={16} /> Back one step
        </button>
        {next && (
          <>
            <button
              type="button"
              className="studio-btn studio-btn-primary"
              onClick={() => go(next)}
            >
              Next step <ChevronRight size={16} />
            </button>
            <button
              type="button"
              className="studio-btn"
              onClick={() => play(!playing)}
            >
              {playing ? <Pause size={15} /> : <Play size={15} />}
              {playing ? "Pause" : path.length === 1 ? "Play" : "Resume"}
            </button>
          </>
        )}
        <button
          type="button"
          className="studio-btn studio-btn-ghost"
          onClick={() => {
            play(false);
            show(false);
            visit([graph.entry]);
          }}
        >
          <RotateCcw size={15} /> Restart
        </button>
      </div>

      {!end && !edges.length && (
        <p role="alert">No valid transition is available for this step.</p>
      )}

      {/* Interactive Visual Journey Map — Primary Centerpiece */}
      <JourneyMap
        rawNodes={graph.nodes}
        rawEdges={graph.edges}
        activeId={current.id}
        excluded={graph.excluded ?? []}
        onSelectNode={(id) => {
          play(false);
          show(false);
          if (!path.includes(id)) visit([...path, id]);
          else visit(path.slice(0, path.indexOf(id) + 1));
        }}
      />

      {/* Secondary Readable Details (collapsed by default) */}
      <details>
        <summary>Path taken · {path.length} steps</summary>
        <ol style={{ marginTop: 8, paddingLeft: 20 }}>
          {path.map((id, idx) => (
            <li key={id} style={{ marginBottom: 6 }}>
              {idx < path.length - 1 ? (
                <button
                  type="button"
                  className="studio-btn studio-btn-ghost"
                  style={{ minHeight: 34, padding: "2px 8px" }}
                  onClick={() => {
                    play(false);
                    show(false);
                    visit(path.slice(0, idx + 1));
                  }}
                >
                  {lookup.get(id)?.action}
                </button>
              ) : (
                <strong>{lookup.get(id)?.action}</strong>
              )}
            </li>
          ))}
        </ol>
      </details>

      <details>
        <summary>Suggested roles and responsibilities</summary>
        {graph.actors.map((a) => (
          <section key={a.id} style={{ marginTop: 10 }}>
            <strong>{a.id}</strong>
            <ul style={{ margin: "4px 0 0 18px" }}>
              {a.responsibilities.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </section>
        ))}
      </details>

      {excluded.size > 0 && (
        <p style={{ fontSize: "0.9rem", color: "#5b382f" }}>
          Excluded from playback · {[...excluded].map(title).join(", ")}
        </p>
      )}
    </article>
  );
}
