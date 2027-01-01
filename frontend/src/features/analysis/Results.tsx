import { useState } from "react";
import {
  CheckCircle,
  HelpCircle,
  AlertTriangle,
  CircleDashed,
  MessageCircle,
  MinusCircle,
  Play,
} from "lucide-react";
import { statuses, type Analysis } from "@/services/analysis";
import Evidence, { segments } from "../evidence/Evidence";
import Questionnaire from "../questionnaire/Questionnaire";
import { copy, save, formatQuestions } from "@/utils/output";
const icons = [
  CheckCircle,
  HelpCircle,
  AlertTriangle,
  CircleDashed,
  MessageCircle,
  MinusCircle,
];
export default function Results({
  panel,
  live,
  data,
  source,
  demo,
}: {
  panel?: string;
  live?: {
    change: (q: NonNullable<Analysis["questions"]>) => void;
    openQuestions: () => void;
    recommendations: string[];
  };
  data: Analysis;
  source: string;
  demo?: {
    project: import("@/demo/model").Project;
    update: import("@/demo/model").Update;
    play: () => void;
    correct: (id: string) => void;
    publish: (q: import("@/services/analysis").Question[]) => Promise<string>;
  };
}) {
  const { requirements } = data;
  const [filter, setFilter] = useState("All");
  const [selection, set] = useState(requirements[0]?.id);
  const selected = requirements.some(
    (r) => r.id === selection && matches(r, filter),
  )
    ? selection
    : (requirements.find((r) => matches(r, filter))?.id ?? "");
  const [localBrief, localEdit] = useState(data.brief);
  const [localItems, localUpdate] = useState(
    data.deliverables.map((label) => ({ label, done: false })),
  );
  const [open, show] = useState(false);
  const [localQuestions, localChange] = useState(data.questions ?? []);
  const brief = demo ? data.brief : localBrief,
    items = demo?.project.items ?? localItems,
    questions =
      demo?.project.questions ??
      (live ? (data.questions ?? []) : localQuestions);
  function change(q: typeof questions) {
    if (demo) demo.update((p) => (p.questions = q));
    else if (live) live.change(q);
    else localChange(q);
  }
  function edit(s: string) {
    if (demo) demo.update((p) => (p.data.brief = s));
    else localEdit(s);
  }
  function update(next: typeof items) {
    if (demo) demo.update((p) => (p.items = next));
    else localUpdate(next);
  }
  function matches(r: (typeof requirements)[number], s: string) {
    return (
      s === "All" ||
      r.status === s ||
      (s === "Client clarification" && !!r.answer) ||
      (s === "Blocking" && r.blocking) ||
      s === r.priority
    );
  }
  const [message, report] = useState("");
  const current = requirements.find((f) => f.id === selected);
  const quotes = current
    ? segments(source, [current]).filter((x) => x.matches.length)
    : [];
  function select(id: string, fromSource = false) {
    set(id);
    setFilter("All");
    requestAnimationFrame(() => {
      const target = fromSource
        ? document.querySelector<HTMLElement>("#detail")
        : (Array.from(
            document.querySelectorAll<HTMLElement>("[data-evidence]"),
          ).find((n) => JSON.parse(n.dataset.evidence!).includes(id)) ??
          document.getElementById("detail"));
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "center" });
    });
  }
  if (panel && !["Requirements", "Clarify", "Brief"].includes(panel))
    return null;
  return (
    <article className="results" id="analysis">
      {(!panel || panel === "Requirements") && (
        <>
          <h3>Requirement summary</h3>
          <div className="filters">
            {[
              "All",
              ...statuses.filter(
                (k) =>
                  k !==
                  (live
                    ? "Client clarification"
                    : "Requires client clarification"),
              ),
              "Blocking",
              "High",
              "Normal",
              "Low",
            ].map((s, i) => {
              const Icon = icons[i - 1];
              return (
                <button
                  key={s}
                  data-status={s}
                  aria-pressed={filter === s}
                  onClick={() => {
                    setFilter(s);
                    set(requirements.find((r) => matches(r, s))?.id ?? "");
                  }}
                >
                  {Icon && <Icon />}
                  {s} {requirements.filter((r) => matches(r, s)).length}
                </button>
              );
            })}
          </div>
          <h3>Original evidence</h3>
          <Evidence
            source={source}
            findings={requirements}
            selected={selected}
            choose={(id) => select(id, true)}
          />
          <div className="columns">
            <div>
              {requirements
                .filter((f) => matches(f, filter))
                .map((f) => (
                  <button
                    key={f.id}
                    aria-pressed={selected === f.id}
                    onClick={() => select(f.id)}
                  >
                    {f.title}
                    <span data-status={f.status}>{f.status}</span>
                  </button>
                ))}
            </div>
            <article tabIndex={-1} id="detail">
              {current ? (
                <>
                  <small>
                    {current.status} · {current.priority}{" "}
                    {current.blocking ? "· Blocking" : ""}
                  </small>
                  <h3>{current.title}</h3>
                  {current.title !== current.interpretation &&
                    current.interpretation}
                  <p>
                    {quotes
                      .filter((q) => q.text !== current.interpretation)
                      .map((q, i) => (
                        <q key={i}>{q.text} </q>
                      ))}
                    {!quotes.length && "No verified source quote."}
                  </p>
                  {current.answer && (
                    <p data-status="Client clarification">
                      Client evidence · {current.answer}
                    </p>
                  )}
                  {current.explanation}
                  {demo && (
                    <div>
                      <button onClick={() => demo.correct(current.id)}>
                        Correct requirement
                      </button>
                    </div>
                  )}
                  <p>
                    <b>Impact</b> {current.impact}
                  </p>
                  {current.consequences && (
                    <p>
                      <b>Consequences</b> {current.consequences}
                    </p>
                  )}
                  {current.suggestion && (
                    <p>
                      <b>Ask</b> {current.suggestion}
                    </p>
                  )}
                  {requirements
                    .filter((r) => current.related.includes(r.id))
                    .map((r) => (
                      <button key={r.id} onClick={() => select(r.id)}>
                        Dependency · {r.title}
                      </button>
                    ))}
                </>
              ) : (
                "No findings in this group."
              )}
            </article>
          </div>
        </>
      )}
      {(!panel || panel === "Clarify") && (
        <>
          <h3>Questions for your client</h3>
          <p>
            {live ? (
              "Review the draft questions and preview follow-ups. Copy, export, or create a shareable client link."
            ) : (
              <>
                Review the draft, edit questions and preview follow-ups. Share
                Link creates a local preview for this browser only. Review
                submitted answers to create a revision.
              </>
            )}
          </p>
          {live && (
            <button className="primary" onClick={live.openQuestions}>
              {questions.length
                ? "Generate Questionnaire for Client"
                : "Add questions"}
            </button>
          )}
          {questions
            .filter((q) => !live || !q.when)
            .map((q) => (
              <div className="decisionLine" key={q.id}>
                <span data-status="All">
                  {q.when ? "Follow-up" : q.priority || "Draft"}
                </span>{" "}
                {q.label}
              </div>
            ))}
          {!live && (
            <div className="row" id="actions">
              <button
                className="primary"
                onClick={() => show(true)}
                disabled={!demo && !data.questions?.length}
              >
                {questions.length
                  ? "Generate Questionnaire for Client"
                  : "Add questions"}
              </button>
              {!panel && (
                <button disabled={!demo} onClick={demo?.play}>
                  <Play />
                  Play My Project{!demo && " · Coming soon"}
                </button>
              )}
            </div>
          )}
        </>
      )}
      {(!panel || panel === "Brief") && (
        <>
          <h3 id="document">Project brief</h3>
          <small>Editable draft</small>
          {["Confirmed", "Client clarification", "Pending", "Excluded"]
            .filter((k) => !live || k !== "Client clarification")
            .map((k) => (
              <details key={k}>
                <summary>{k} scope</summary>
                {requirements
                  .filter((r) =>
                    k === "Pending"
                      ? !(live && r.status === "Optional") &&
                        ![
                          "Confirmed",
                          "Client clarification",
                          "Excluded",
                        ].includes(r.status)
                      : r.status === k,
                  )
                  .map((r) => (
                    <p key={r.id}>{r.interpretation}</p>
                  ))}
              </details>
            ))}
          {live && (
            <details>
              <summary>Interpretations and recommendations</summary>
              {live.recommendations.map((x, i) => (
                <p key={i}>{x}</p>
              ))}
            </details>
          )}
          <textarea
            aria-label="Project brief"
            id="brief"
            value={brief}
            onChange={(e) => edit(e.target.value)}
          />
          <h3 id="delivery">Deliverables</h3>
          {items.map(({ label, done }, i) => (
            <div className="row" key={i}>
              <input
                aria-label={"Complete " + label}
                type="checkbox"
                checked={done}
                onChange={() =>
                  update(
                    items.map((x, j) => (i === j ? { ...x, done: !done } : x)),
                  )
                }
              />
              <input
                aria-label="Deliverable"
                value={label}
                onChange={(e) =>
                  update(
                    items.map((x, j) =>
                      i === j ? { ...x, label: e.target.value } : x,
                    ),
                  )
                }
              />
              {(demo || live) && (
                <button
                  aria-label="Remove deliverable"
                  onClick={() => update(items.filter((_, j) => i !== j))}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
          {(demo || live) && (
            <button
              onClick={() =>
                update([...items, { label: "New deliverable", done: false }])
              }
            >
              + Add deliverable
            </button>
          )}
          <div className="row">
            <button onClick={() => document.getElementById("brief")?.focus()}>
              Edit Brief
            </button>
            <button onClick={() => copy(brief, report)}>Copy Brief</button>
            <button
              disabled={!questions.length}
              onClick={() => copy(formatQuestions(questions), report)}
            >
              Copy Questions
            </button>
            <button
              onClick={() =>
                save(
                  "brief",
                  [
                    brief,
                    ...items.map((x) => (x.done ? "[x] " : "[ ] ") + x.label),
                  ].join("\n"),
                )
              }
            >
              Export
            </button>
          </div>
          <p role="status">{message}</p>
        </>
      )}
      {open && (
        <Questionnaire
          share={demo?.publish}
          projectName={demo?.project.name}
          questions={questions}
          change={change}
          close={() => show(false)}
        />
      )}
    </article>
  );
}
