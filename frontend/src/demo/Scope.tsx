import { useState } from "react";
import type { Props } from "./ProjectView";
import { agreed, addScope, snapshot, type Snapshot } from "./model";
export function Alignment({ project: p, update }: Props) {
  const a = p.agreement;
  const [role, choose] = useState<"freelancer" | "client">("freelancer");
  const [proposal, write] = useState("");
  const both = !!(a.freelancer && a.client);
  return (
    <section className="paper" id="alignment">
      <small>Local role simulation · no enforced privacy</small>
      <h3>Expectation alignment</h3>
      <p>
        How should the delivered project work? Both interpretations stay hidden
        in this view until both are submitted.
      </p>
      {!both ? (
        <>
          <div className="actions">
            {(["freelancer", "client"] as const).map((k) => (
              <button
                key={k}
                aria-pressed={role === k}
                onClick={() => choose(k)}
              >
                {k} · {a[k] ? "Submitted" : "Pending"}
              </button>
            ))}
          </div>
          {!a[role] && (
            <form
              key={role}
              onSubmit={(e) => {
                e.preventDefault();
                const v = String(
                  new FormData(e.currentTarget).get("answer"),
                ).trim();
                if (v) {
                  update(
                    (x) => (x.agreement[role] = v),
                    "Interpretation submitted",
                  );
                  choose(role === "client" ? "freelancer" : "client");
                }
              }}
            >
              <textarea
                required
                name="answer"
                aria-label="Your interpretation"
              />
              <button>Submit interpretation</button>
            </form>
          )}
        </>
      ) : (
        <>
          <div className="columns">
            <article>
              <small>Freelancer</small>
              {a.freelancer}
            </article>
            <article>
              <small>Client</small>
              {a.client}
            </article>
          </div>
          {agreed(p) ? (
            <p data-status="Confirmed">
              Mutual agreement · {a.proposal || a.client}
            </p>
          ) : (
            <>
              <p data-status="Ambiguous">
                {a.changes
                  ? "Changes requested"
                  : a.proposal
                    ? "Reapproval pending"
                    : "Mismatch"}{" "}
                · Which approach should both parties approve?
              </p>
              {a.proposal && (
                <>
                  <b>{a.proposal}</b>
                  <div className="actions">
                    {(["left", "right"] as const).map((k) => (
                      <button
                        key={k}
                        disabled={a[k]}
                        onClick={() =>
                          update(
                            (x) => {
                              x.agreement[k] = true;
                              if (agreed(x)) {
                                x.data.brief +=
                                  "\nAgreed approach · " + a.proposal;
                                snapshot(x, "Mutual agreement");
                              }
                            },
                            "Proposal accepted by " +
                              (k === "left" ? "freelancer" : "client"),
                          )
                        }
                      >
                        {k === "left" ? "Freelancer" : "Client"} ·{" "}
                        {a[k] ? "Accepted" : "Accept proposal"}
                      </button>
                    ))}
                    <button
                      onClick={() =>
                        update((x) => {
                          Object.assign(x.agreement, {
                            left: false,
                            right: false,
                            proposal: "",
                            changes: true,
                          });
                        }, "Changes requested")
                      }
                    >
                      Request changes
                    </button>
                  </div>
                </>
              )}
              <input
                aria-label="Resolution"
                placeholder="Propose a shared approach"
                value={proposal}
                onChange={(e) => write(e.target.value)}
              />
              <button
                disabled={!proposal.trim()}
                onClick={() => {
                  update(
                    (x) =>
                      Object.assign(x.agreement, {
                        left: false,
                        right: false,
                        changes: false,
                        proposal: proposal.trim(),
                      }),
                    "Resolution proposed",
                  );
                  write("");
                }}
              >
                Propose resolution
              </button>
            </>
          )}
          <button
            onClick={() =>
              update(
                (x) =>
                  (x.agreement = {
                    freelancer: "",
                    client: "",
                    left: false,
                    right: false,
                    proposal: "",
                    changes: false,
                  }),
                "Reopened agreement",
              )
            }
          >
            Collect new interpretations
          </button>
        </>
      )}
    </section>
  );
}
export function compare(a: Snapshot, b: Snapshot) {
  return [
    ...new Set([...a.requirements, ...b.requirements].map((r) => r.id)),
  ].map((id) => {
    const before = a.requirements.find((r) => r.id === id),
      after = b.requirements.find((r) => r.id === id);
    return {
      id,
      before,
      after,
      label: !before
        ? "Added"
        : !after
          ? "Removed"
          : JSON.stringify(before) === JSON.stringify(after)
            ? "Unchanged"
            : "Changed",
    };
  });
}
export function Versions({ project: p, update }: Props) {
  const [from, left] = useState(0),
    [to, right] = useState(-1),
    [scope, change] = useState("");
  const vs = p.versions,
    a = vs[from],
    b = vs.at(to)!,
    diff = compare(a, b),
    affected = diff.filter((x) => x.label !== "Unchanged").map((x) => x.id);
  return (
    <section className="paper" id="history">
      <small>History · V{vs.length}</small>
      <h3>Versions & scope</h3>
      <div className="actions">
        <button
          onClick={() =>
            update(
              (x) => snapshot(x, "Reviewed project scope"),
              "Revision saved",
            )
          }
        >
          Save revision
        </button>
      </div>
      <div className="search">
        <input
          placeholder="Additional feature"
          aria-label="Additional feature"
          value={scope}
          onChange={(e) => change(e.target.value)}
        />
        <button
          disabled={!scope.trim()}
          onClick={() => {
            update((x) => addScope(x, scope.trim()), "Scope expanded");
            change("");
            right(-1);
          }}
        >
          Add scope
        </button>
      </div>
      <details>
        <summary>Remove from current scope</summary>
        {p.data.requirements.map((r) => (
          <button
            key={r.id}
            onClick={() => {
              if (
                confirm("Remove " + r.title + " from the current requirements?")
              )
                update((x) => {
                  x.data.requirements = x.data.requirements.filter(
                    (v) => v.id !== r.id,
                  );
                  x.items = x.items.filter((t) => t.requirement !== r.id);
                  const removed = new Set<string>();
                  x.questions = x.questions.filter((q) => {
                    if (
                      q.requirement === r.id ||
                      (q.when && removed.has(q.when.id))
                    ) {
                      removed.add(q.id);
                      return false;
                    }
                    return true;
                  });
                  x.reapprove = x.reapprove.filter((v) => v !== r.id);
                  x.data.brief += "\nRemoved · " + r.title;
                  snapshot(x, "Scope reduced");
                }, "Scope reduced");
            }}
          >
            Remove · {r.title}
          </button>
        ))}
      </details>
      <div className="columns">
        {[from, to].map((v, i) => (
          <select
            key={i}
            aria-label={i ? "Compare to" : "Compare from"}
            value={v}
            onChange={(e) => (i ? right : left)(Number(e.target.value))}
          >
            {!!i && <option value={-1}>Latest · V{vs.length}</option>}
            {vs.map((x, k) => (
              <option key={k} value={k}>
                V{k + 1} · {x.title}
              </option>
            ))}
          </select>
        ))}
      </div>
      <details>
        <summary>Revision documents</summary>
        <div className="columns">
          {[a, b].map((v, i) => (
            <article key={i}>
              {v.title}
              {"\n"}
              {v.source}
              {"\n"}
              {v.brief}
              {"\n"}
              {v.items.map((x) => x.label).join("\n")}
            </article>
          ))}
        </div>
      </details>
      {diff.map(({ id, before, after, label }) => (
        <details key={id}>
          <summary>
            {label} · {(after ?? before)?.title}
          </summary>
          <p>
            {before?.status} {before?.interpretation} → {after?.status}{" "}
            {after?.interpretation}
          </p>
          {label !== "Unchanged" && (
            <>
              <p>
                Deliverables ·{" "}
                {[
                  ...new Set(
                    [...a.items, ...b.items]
                      .filter((x) => x.requirement === id)
                      .map((x) => x.label),
                  ),
                ].join(", ") || "None linked"}
              </p>
              <p>
                Dependents ·{" "}
                {b.requirements
                  .filter((x) => x.related.includes(id))
                  .map((x) => x.title)
                  .join(", ") || "None"}
              </p>
              <button
                onClick={() =>
                  update(
                    (x) => (x.reapprove = [...new Set([...x.reapprove, id])]),
                    "Selective reapproval requested",
                  )
                }
              >
                Request selective reapproval
              </button>
            </>
          )}
        </details>
      ))}
      <p>
        {affected.length} affected · {p.reapprove.length} awaiting reapproval
      </p>
      {p.reapprove.map((id) => (
        <button
          key={id}
          onClick={() =>
            update(
              (x) => (x.reapprove = x.reapprove.filter((r) => r !== id)),
              "Client reapproval simulated",
            )
          }
        >
          Simulate client approval ·{" "}
          {p.data.requirements.find((x) => x.id === id)?.title ??
            "Removed item"}
        </button>
      ))}
      <details>
        <summary>Project timeline</summary>
        {p.events.map((text, i) => (
          <p key={i}>{text}</p>
        ))}
      </details>
    </section>
  );
}
export function Supply({ project: p, update }: Props) {
  return (
    <section id="resources" className="paper">
      <small>Resource readiness</small>
      <h3>What’s in hand?</h3>
      <p>
        Only mark a resource received after delivery. A promise is still
        pending.
      </p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          const name = String(new FormData(e.currentTarget).get("name")).trim();
          if (name) {
            update(
              (y) =>
                y.resources.push({
                  name,
                  owner: "Client",
                  received: false,
                  required: true,
                }),
              "Resource added",
            );
            e.currentTarget.reset();
          }
        }}
      >
        <input
          required
          name="name"
          placeholder="Resource name"
          aria-label="Resource name"
        />
        <button>Add resource</button>
      </form>
      {p.resources.map((x, i) => (
        <div className="resource" key={i}>
          <b>{x.name}</b>
          <input
            aria-label={x.name + " owner"}
            value={x.owner}
            onChange={(e) =>
              update((y) => (y.resources[i].owner = e.target.value))
            }
          />
          <label>
            <input
              type="checkbox"
              checked={x.required}
              onChange={() =>
                update((y) => (y.resources[i].required = !x.required))
              }
            />{" "}
            Required
          </label>
          <label>
            <input
              type="checkbox"
              aria-label={"Received " + x.name}
              checked={x.received}
              onChange={() =>
                update(
                  (y) => (y.resources[i].received = !x.received),
                  x.name + " receipt updated",
                )
              }
            />{" "}
            {x.received ? "Received" : "Pending"}
          </label>
        </div>
      ))}
    </section>
  );
}
