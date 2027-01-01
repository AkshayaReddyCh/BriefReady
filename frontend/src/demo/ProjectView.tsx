import { question } from "./scenarios";
import { lazy, Suspense, useEffect, useState } from "react";
import Results from "@/features/analysis/Results";
import { statuses } from "@/services/analysis";
import { copy, printDocument } from "@/utils/output";
import {
  metrics,
  unresolved,
  review,
  publish,
  linkStatus,
  snapshot,
  settled,
  type Project,
  type Update,
} from "./model";
import { Pop } from "./Dashboard";
const Playback = lazy(() => import("./Playback"));
import { Alignment, Versions, Supply } from "./Scope";
export type Props = { project: Project; update: Update };
function Measures({ p }: { p: Project }) {
  const m = metrics(p),
    open = unresolved(p);
  const [view, set] = useState("");
  const reasons = [
    ...p.data.requirements
      .filter((r) =>
        r.related.some(
          (key) =>
            !p.data.requirements.some((dep) => dep.id === key && settled(dep)),
        ),
      )
      .map((x) => x.title + " · dependency unresolved"),
    ...open.map((r) => r.title + " · " + r.status),
    ...p.resources
      .filter((x) => x.required && !x.received)
      .map((x) => x.name + " outstanding"),
    ...p.items.filter((x) => !x.done).map((x) => x.label + " incomplete"),
    ...(!m.alignment ? ["Agreement or reapproval pending"] : []),
    ...(!p.items.length ? ["No deliverables defined"] : []),
  ];
  const values: [string, number, string[]][] = [
    ["Readiness", m.overall, reasons],
    ["Clarity", m.clarity, open.map((r) => r.title)],
    [
      "Question coverage",
      m.coverage,
      open.map(
        (r) =>
          r.title +
          (p.questions.some((q) => q.requirement === r.id)
            ? " · covered"
            : " · no question"),
      ),
    ],
    [
      "Alignment",
      m.alignment,
      m.alignment
        ? []
        : ["Both parties must agree. Check selective approvals."],
    ],
    [
      "Resources",
      m.readiness,
      p.resources
        .filter((x) => x.required)
        .map((x) => x.name + (x.received ? " · received" : " · pending")),
    ],
    [
      "Delivery",
      m.progress,
      p.items.map((x) => x.label + (x.done ? " · complete" : " · pending")),
    ],
  ];
  const details = values.find((x) => x[0] === view)?.[2];
  return (
    <section className="measures">
      <p>
        Clarity counts settled requirements. Coverage counts open decisions with
        a question. Alignment requires both approvals. Resources count required
        items received. Delivery counts completed items. Readiness averages
        clarity, alignment, delivery and applicable resources, capped at 90% for
        unresolved dependencies.
      </p>
      <div className="counts">
        {values.map(([k, n]) => {
          const applicable =
            !(k === "Resources" && !p.resources.some((x) => x.required)) &&
            !(k === "Question coverage" && !open.length);
          return (
            <button
              key={k}
              aria-pressed={k === view}
              onClick={() => set(k === view ? "" : k)}
            >
              <b className={applicable ? "" : "na"}>
                {applicable ? n + "%" : "Not applicable"}
              </b>
              {k}
              {applicable && <progress value={n} max={100} />}
            </button>
          );
        })}
      </div>
      {details && (
        <div>
          {details.map((x, i) => (
            <p key={i}>{x}</p>
          ))}
          {!details.length && "No open items."}
        </div>
      )}
    </section>
  );
}
export default function ProjectView({
  project: p,
  client,
  update,
  back,
  review: auto,
  rerun,
}: Props & {
  client: string;
  back: () => void;
  review: boolean;
  rerun: (s: string) => void;
}) {
  const panels = [
    "Overview",
    "Requirements",
    "Clarify",
    "Play My Project",
    "Brief",
    "Activity",
  ];
  const [panel, navigate] = useState("Overview");
  const [step, move] = useState(0);
  const [draft, revise] = useState(p.source);
  const [modal, set] = useState(""),
    [editing, correct] = useState(""),
    [note, report] = useState(""),
    [selected, select] = useState<string[]>([]);
  const pending = p.links.find((l) => l.status === "Client Updated");
  const rs = p.data.requirements,
    r = rs.find((r) => r.id === editing);
  function apply(token: string) {
    navigate("Activity");
    update((x) => review(x, token));
    report("Review saved as a new revision.");
    requestAnimationFrame(() =>
      document.getElementById("responses")?.scrollIntoView(),
    );
  }
  useEffect(() => {
    if (auto && pending) apply(pending.token);
  }, [auto]);
  const list = p.items.map((x) => (x.done ? "✓ " : "○ ") + x.label).join("\n");
  const full = [
    p.data.brief,
    ...rs.map((x) => x.status + " · " + x.title + " — " + x.interpretation),
    "Deliverables",
    list,
  ].join("\n");
  return (
    <section id="workspace" className="project">
      <div className="row">
        <button onClick={back}>
          ← {p.client === "guest" ? "Guest workspace" : "All projects"}
        </button>
        <span>
          {p.status} · V{p.versions.length} · {linkStatus(p)}
        </span>
      </div>
      <small>{client} · Local demo · Limited rules</small>
      <h2>{p.name}</h2>
      <details className="management">
        <summary>Project actions</summary>
        <div className="row">
          <button onClick={() => set("edit")}>Edit project</button>
          {p.status === "Active" ? (
            <>
              <button
                onClick={() =>
                  update((x) => (x.status = "Completed"), "Project completed")
                }
              >
                Mark completed
              </button>
              <button
                onClick={() =>
                  update((x) => (x.status = "Archived"), "Project archived")
                }
              >
                Archive
              </button>
            </>
          ) : (
            <button
              onClick={() =>
                update((x) => (x.status = "Active"), "Project reopened")
              }
            >
              Reopen
            </button>
          )}
        </div>
      </details>
      {pending && (
        <div role="status" className="notice row">
          <b>
            Client Updated · {client} answered{" "}
            {Object.keys(pending.answers ?? {}).length} questions.
          </b>
          <button onClick={() => apply(pending.token)}>
            Review Updated Details
          </button>
        </div>
      )}
      <nav className="sections" aria-label="Project sections">
        {panels.map((name) => (
          <button
            key={name}
            aria-current={panel === name ? "page" : undefined}
            onClick={() => navigate(name)}
          >
            {name}
          </button>
        ))}
      </nav>
      {panel === "Overview" && (
        <article className="results overview">
          <small>Confirmed so far</small>
          <p>
            {rs
              .filter((r) => r.status === "Confirmed")
              .slice(0, 3)
              .map((r) => r.interpretation)
              .join(" ") ||
              "No scope confirmed yet. Review the request with your client."}
          </p>
          <details>
            <summary>Original client request</summary>
            <p dir="auto" className="excerpt">
              {p.source}
            </p>
          </details>
          <div className="filters">
            {["Confirmed", "Missing", "Ambiguous", "Contradictory"].map((k) => (
              <span key={k} data-status={k}>
                <b>{rs.filter((r) => r.status === k).length}</b> {k}
              </span>
            ))}
          </div>
          <h3>
            {unresolved(p).length
              ? "Decisions to make first"
              : "Ready for review"}
          </h3>
          {unresolved(p)
            .sort(
              (a, b) =>
                Number(!!b.blocking) - Number(!!a.blocking) ||
                Number(b.priority === "High") - Number(a.priority === "High"),
            )
            .slice(0, 3)
            .map((r) => (
              <div className="decisionLine" key={r.id}>
                <span data-status={r.status}>
                  {r.blocking ? "Blocking" : r.status}
                </span>{" "}
                {p.questions.find((q) => q.requirement === r.id)?.label ||
                  r.suggestion ||
                  r.title}
              </div>
            ))}
          <button className="primary" onClick={() => navigate("Clarify")}>
            Review questionnaire →
          </button>
          <details>
            <summary>How ready is this project?</summary>
            <Measures p={p} />
          </details>
        </article>
      )}
      {panel === "Requirements" && (
        <details>
          <summary>Original client message</summary>
          <textarea
            id="source"
            aria-label="Original request"
            value={draft}
            onChange={(e) => revise(e.target.value)}
            rows={3}
          />
          {draft !== p.source && (
            <>
              <p>
                Findings below refer to the saved request. Reanalyse to create a
                separate project.
              </p>
              <button onClick={() => revise(p.source)}>Restore original</button>{" "}
              ·{" "}
              <button disabled={!draft.trim()} onClick={() => rerun(draft)}>
                Reanalyse as new project
              </button>
            </>
          )}
        </details>
      )}
      <Results
        panel={panel}
        data={{ ...p.data, clarity: metrics(p).clarity }}
        source={p.source}
        demo={{
          project: p,
          update,
          correct,
          play: () => navigate("Play My Project"),
          publish: async (qs) => {
            let token = "";
            update((x) => {
              token = publish(x, qs);
            });
            return location.origin + "/respond/" + token;
          },
        }}
      />
      {(panel === "Clarify" || panel === "Activity") && (
        <section className="paper" id="responses">
          <small>Client evidence</small>
          <h3>Responses & links</h3>
          {!p.links.length && "Publish a questionnaire to collect answers."}
          {p.links
            .slice()
            .reverse()
            .map((l, i) => (
              <div className="group" key={l.token}>
                <b>
                  Questionnaire {p.links.length - i} · {l.status}
                </b>
                {l.answers && (
                  <p>
                    {Object.keys(l.answers).length} responses ·{" "}
                    {l.questions.length} published questions including
                    conditional fields
                  </p>
                )}
                {l.status === "Pending" && (
                  <div className="actions">
                    <a
                      href={"/respond/" + l.token}
                      target="_blank"
                      rel="noopener"
                    >
                      Open client preview
                    </a>
                    <button
                      onClick={() =>
                        copy(location.origin + "/respond/" + l.token, report)
                      }
                    >
                      Copy Link
                    </button>
                    {(["Revoked", "Expired"] as const).map((s) => (
                      <button
                        key={s}
                        onClick={() =>
                          update((x) => {
                            const link = x.links.find(
                              (y) => y.token === l.token,
                            );
                            if (link?.status === "Pending") link.status = s;
                          }, s + " questionnaire")
                        }
                      >
                        {s === "Expired" ? "Expire" : "Revoke"}
                      </button>
                    ))}
                  </div>
                )}
                {l.changes
                  ? l.changes.map((x, j) => <p key={j}>{x}</p>)
                  : l.questions.map(
                      (q) =>
                        l.answers?.[q.id] && (
                          <p key={q.id}>
                            {q.label} — {l.answers[q.id]}
                          </p>
                        ),
                    )}
              </div>
            ))}
          <h3>Unresolved decisions</h3>
          {unresolved(p).map((x) => (
            <button key={x.id} onClick={() => correct(x.id)}>
              {x.title} · {x.status}
            </button>
          ))}
          {!unresolved(p).length && "All decisions resolved."}
        </section>
      )}{" "}
      {panel === "Activity" && (
        <>
          <p>
            Compare expectations, agree on a resolution, then review changes
            below.
          </p>
          <Alignment project={p} update={update} />
          <Versions project={p} update={update} />
        </>
      )}{" "}
      {panel === "Brief" && (
        <>
          <Supply project={p} update={update} />
          <section id="exports" className="paper">
            <h3>Export project</h3>
            <div className="actions">
              <button onClick={() => copy(full, report)}>
                Copy full brief
              </button>
              <button onClick={() => copy(list, report)}>
                Copy deliverables
              </button>
              <button onClick={() => printDocument(p.name, full)}>
                Print / Save PDF
              </button>
            </div>
            <details>
              <summary>Select requirements to copy</summary>
              {rs.map((x) => (
                <label key={x.id}>
                  <input
                    type="checkbox"
                    checked={selected.includes(x.id)}
                    onChange={(e) =>
                      select(
                        e.target.checked
                          ? [...selected, x.id]
                          : selected.filter((i) => i !== x.id),
                      )
                    }
                  />{" "}
                  {x.title}
                </label>
              ))}
              <button
                disabled={!selected.length}
                onClick={() =>
                  copy(
                    rs
                      .filter((x) => selected.includes(x.id))
                      .map((x) => x.status + " · " + x.interpretation)
                      .join("\n"),
                    report,
                  )
                }
              >
                Copy selected requirements
              </button>
            </details>
            <p role="status">{note}</p>
          </section>
        </>
      )}
      {modal === "edit" && (
        <Pop title="Edit project" close={() => set("")}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(
                new FormData(e.currentTarget).get("name"),
              ).trim();
              if (name) {
                update((x) => (x.name = name), "Renamed project");
                set("");
              }
            }}
          >
            <input
              aria-label="Project name"
              required
              name="name"
              defaultValue={p.name}
            />
            <button>Save project</button>
          </form>
        </Pop>
      )}
      {r && (
        <Pop title="Correct requirement" close={() => correct("")}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              update((x) => {
                const item = x.data.requirements.find((v) => v.id === editing)!;
                item.status = f.get("status") as typeof item.status;
                item.interpretation = String(f.get("text"));
                item.priority = String(f.get("priority"));
                item.related = f.getAll("dependencies").map(String);
                item.blocking = !settled(item) && item.priority === "High";
                snapshot(x, "Manual correction");
              }, "Requirement corrected");
              correct("");
            }}
          >
            <label>
              Interpretation
              <textarea name="text" required defaultValue={r.interpretation} />
            </label>
            <label>
              Classification
              <select name="status" defaultValue={r.status}>
                {statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select name="priority" defaultValue={r.priority}>
                <option>High</option>
                <option>Normal</option>
                <option>Low</option>
              </select>
            </label>
            <label>
              Dependencies
              <select name="dependencies" multiple defaultValue={r.related}>
                {rs
                  .filter((x) => x.id !== editing)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title}
                    </option>
                  ))}
              </select>
            </label>
            <button className="primary">Save correction</button>
          </form>
        </Pop>
      )}
      {panel === "Play My Project" && (
        <Suspense fallback={<p role="status">Preparing workflow…</p>}>
          <Playback
            step={step}
            move={move}
            project={p}
            addQuestion={(r) =>
              update((x) => x.questions.push(question(r)), "Question added")
            }
            close={() => navigate("Clarify")}
          />
        </Suspense>
      )}
    </section>
  );
}
