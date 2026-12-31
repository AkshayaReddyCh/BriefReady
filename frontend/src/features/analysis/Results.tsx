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
  data,
  source,
}: {
  data: Analysis;
  source: string;
}) {
  const { requirements } = data;
  const [filter, setFilter] = useState("All");
  const [selected, set] = useState(requirements[0]?.id);
  const [brief, edit] = useState(data.brief);
  const [items, update] = useState(
    data.deliverables.map((label) => ({ label, done: false })),
  );
  const [open, show] = useState(false);
  const [questions, change] = useState(data.questions ?? []);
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
  return (
    <article className="results">
      <small>Project interpretation · {data.clarity}% clarity</small>
      <h2>{data.interpretation}</h2>
      <h3>Requirement summary</h3>
      <div className="filters">
        {["All", ...statuses].map((s, i) => {
          const Icon = icons[i - 1];
          return (
            <button
              key={s}
              data-status={s}
              aria-pressed={filter === s}
              onClick={() => {
                setFilter(s);
                set(
                  requirements.find((r) => s === "All" || r.status === s)?.id ??
                    "",
                );
              }}
            >
              {Icon && <Icon />}
              {s}{" "}
              {requirements.filter((r) => s === "All" || r.status === s).length}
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
            .filter((f) => filter === "All" || f.status === filter)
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
              <small>{current.status}</small>
              <h3>{current.title}</h3>
              {current.interpretation}
              <p>
                {quotes.map((q, i) => (
                  <q key={i}>{q.text} </q>
                ))}
                {!quotes.length && "No verified source quote."}
              </p>
              {current.explanation}
              <p>
                <b>Impact</b> {current.impact}
              </p>
              <b>Ask</b> {current.suggestion}
              {requirements
                .filter((r) => current.related.includes(r.id))
                .map((r) => (
                  <button key={r.id} onClick={() => select(r.id)}>
                    Related · {r.title}
                  </button>
                ))}
            </>
          ) : (
            "No findings in this group."
          )}
        </article>
      </div>
      <div className="row">
        <button
          className="primary"
          onClick={() => show(true)}
          disabled={!data.questions?.length}
        >
          {questions.length
            ? "Generate Questionnaire for Client"
            : "Add questions"}
        </button>
        <button disabled>
          <Play />
          Play My Project · Coming soon
        </button>
      </div>
      <h3>Project brief</h3>
      <textarea
        aria-label="Project brief"
        id="brief"
        value={brief}
        onChange={(e) => edit(e.target.value)}
      />
      <h3>Deliverables</h3>
      {items.map(({ label, done }, i) => (
        <div className="row" key={i}>
          <input
            aria-label={"Complete " + label}
            type="checkbox"
            checked={done}
            onChange={() =>
              update(items.map((x, j) => (i === j ? { ...x, done: !done } : x)))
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
        </div>
      ))}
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
      {open && (
        <Questionnaire
          questions={questions}
          change={change}
          close={() => show(false)}
        />
      )}
    </article>
  );
}
