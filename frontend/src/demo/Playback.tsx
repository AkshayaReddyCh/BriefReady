import { useEffect, useState } from "react";
import {
  ReactFlow,
  Controls,
  Background,
  MarkerType,
  type Node,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import dagre from "@dagrejs/dagre";
import { motion, useReducedMotion } from "motion/react";

import { settled, type Finding } from "./model";
import type { Props } from "./ProjectView";

function describeStep(r: Finding) {
  const topic = r.title + " " + r.suggestion;
  const cases: [RegExp, string, string][] = [
    [
      /cake requests/i,
      "A customer wants a custom cake. Can they submit a request from the menu?",
      "Accepting requests needs a way to capture details. Otherwise the menu can stay read-only.",
    ],
    [
      /edit the menu/i,
      "A staff member needs to change a price.",
      "Self-service editing needs staff access. Managed edits need an agreed turnaround time.",
    ],
    [
      /deposit/i,
      "A customer selects a booking time.",
      "A deposit adds payment and cancellation decisions. Without it, the booking could be confirmed directly.",
    ],
    [
      /payment/i,
      "A customer is ready to pay.",
      "An invoice needs a reference. A donation could let the payer choose an amount.",
    ],
    [
      /photo|content|logo/i,
      "The freelancer checks the materials needed for a first draft.",
      "Late materials could delay delivery or require approval to use placeholders.",
    ],
    [
      /launch|date|deadline/i,
      "The project owner schedules the handover.",
      "A fixed date could require a smaller first delivery. A flexible date leaves room for review.",
    ],
    [
      /budget|cost/i,
      "The freelancer prepares an estimate.",
      "A fixed budget may limit revisions. A flexible estimate needs a spending limit.",
    ],
    [
      /menu/i,
      "A customer scans the menu to compare options.",
      "A print menu needs production specifications. A digital menu needs a viewing format.",
    ],
    [
      /app|website|site|shop/i,
      "A visitor opens the first screen.",
      "The entry point determines which actions need to be visible first.",
    ],
  ];
  return (
    cases
      .find(([pattern]) => pattern.test(topic))
      ?.slice(1)
      .map(String) ?? [
      "The freelancer presents this part of the work for client review.",
      "Including this changes the acceptance checklist. Deferring it keeps it outside the current delivery.",
    ]
  );
}
function graph(
  rs: Finding[],
  useCase: boolean,
  current: string,
  animate: boolean,
) {
  const g = new dagre.graphlib.Graph()
    .setGraph({ rankdir: "TB", ranksep: 60, nodesep: 45 })
    .setDefaultEdgeLabel(() => ({}));
  const nodes: Node[] = [],
    edges: Edge[] = [];
  function node(id: string, label: string, kind: string) {
    g.setNode(id, { width: 180, height: kind === "decision" ? 108 : 68 });
    nodes.push({
      id,
      position: { x: 0, y: 0 },
      data: { label },
      className: kind + (id === current ? " now" : ""),
      draggable: false,
    });
  }
  function edge(source: string, target: string, label?: string) {
    g.setEdge(source, target);
    edges.push({
      id: String(edges.length),
      source,
      target,
      label,
      animated: animate && target === current,
      markerEnd: { type: MarkerType.ArrowClosed },
      style: {
        stroke: target === current ? "#943619" : "#765549",
        strokeWidth: 2,
      },
    });
  }
  node("start", useCase ? "Client" : "Start", "actor");
  node("end", useCase ? "Freelancer" : "End", "actor");
  rs.forEach((r, i) => {
    const blocked = !settled(r);
    node(
      r.id,
      (r.answer && settled(r) ? r.interpretation : r.title).slice(
        0,
        blocked ? 24 : 45,
      ),
      useCase ? "case" : blocked ? "decision" : "activity",
    );
    if (useCase) {
      edge("start", r.id, blocked ? "clarifies" : "requests");
      edge(r.id, "end", blocked ? "reviews" : "delivers");
    } else {
      const prev = rs[i - 1];
      edge(
        prev?.id ?? "start",
        r.id,
        prev && !settled(prev) ? "Resolved" : undefined,
      );
      if (blocked) {
        node("ask" + r.id, "Await clarification", "waiting");
        edge(r.id, "ask" + r.id, "Open");
      }
      for (const dep of r.related)
        if (dep !== prev?.id && rs.some((x) => x.id === dep))
          edge(dep, r.id, "Depends on");
    }
  });
  if (!useCase)
    edge(
      rs.at(-1)?.id ?? "start",
      "end",
      rs.length && !settled(rs.at(-1)!) ? "Resolved" : undefined,
    );
  dagre.layout(g);
  nodes.forEach((n) => {
    const pos = g.node(n.id);
    n.position = { x: pos.x - 90, y: pos.y - pos.height / 2 };
  });
  if (useCase && rs.length) {
    const xs = nodes.slice(2).map((n) => n.position.x);
    const y = nodes[2].position.y;
    nodes.unshift({
      id: "boundary",
      type: "group",
      position: { x: Math.min(...xs) - 20, y: y - 20 },
      style: {
        width: Math.max(...xs) - Math.min(...xs) + 220,
        height: 118,
        border: "1px dashed #913d25",
        background: "#ffd1b51f",
        pointerEvents: "none",
      },
      data: {},
      selectable: false,
      draggable: false,
    });
  }
  return { nodes, edges };
}
export default function Playback({
  project: p,
  addQuestion,
  close,
  step,
  move,
}: {
  project: Pick<Props["project"], "name" | "data" | "questions">;
  addQuestion?: (r: Finding) => void;
  close: () => void;
  step: number;
  move: (n: number) => void;
}) {
  const rs = p.data.requirements.filter((r) => r.status !== "Excluded");
  const workflowSteps =
    "workflow_steps" in p.data && Array.isArray(p.data.workflow_steps)
      ? p.data.workflow_steps
      : undefined;
  const [mode, view] = useState("Step-by-step"),
    [playing, play] = useState(false),
    [speed, rate] = useState(1),
    [hypo, preview] = useState(false);
  const reduce = useReducedMotion();
  const r = rs[step],
    blocked = r && !settled(r),
    end = step >= rs.length;
  const activeWorkflowStep =
    workflowSteps?.find((w) => w.requirement_id === r?.id) ?? workflowSteps?.[step];
  function jump(n: number) {
    move(Math.min(rs.length, Math.max(0, n)));
    play(false);
    preview(false);
  }
  useEffect(() => {
    if (!playing) return;
    if (end || (blocked && !hypo)) {
      play(false);
      return;
    }
    const t = setTimeout(() => {
      move(step + 1);
      preview(false);
    }, 2200 / speed);
    return () => clearTimeout(t);
  }, [step, speed, playing, hypo, end, blocked]);
  const [action, impact] = r && addQuestion ? describeStep(r) : [];
  const useCase = mode === "Who does what";
  return (
    <section className="results playback">
      <h3>Play My Project</h3>
      {!addQuestion && (
        <p>
          Walk through how your product works step by step in plain language.
          Any paused step highlights a decision that still needs your client’s
          input.
        </p>
      )}
      <div
        onKeyDown={(e) => {
          if (e.target instanceof HTMLSelectElement) return;
          if (e.key === "ArrowLeft") jump(step - 1);
          if (e.key === "ArrowRight") jump(step + 1);
        }}
      >
        <div className="actions">
          {["Step-by-step", "Customer journey", "Who does what"].map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => {
                play(false);
                view(m);
              }}
            >
              {m}
            </button>
          ))}
        </div>
        <small>
          {p.name} ·{" "}
          {useCase
            ? "Roles and responsibilities"
            : mode === "Customer journey"
              ? "Visual product flow"
              : "Interactive walkthrough"}
        </small>
        {mode === "Step-by-step" ? (
          <article className="scene">
            <small>
              Step {Math.min(step + 1, rs.length)} of {rs.length}
              {activeWorkflowStep ? ` · ${activeWorkflowStep.actor}` : ""}
            </small>
            {r ? (
              <>
                <h3>
                  {activeWorkflowStep
                    ? activeWorkflowStep.title
                    : blocked
                      ? "Decision needed"
                      : "Confirmed step"}
                </h3>
                <p>
                  {activeWorkflowStep
                    ? activeWorkflowStep.description
                    : addQuestion
                      ? action
                      : r.interpretation}
                </p>
                {blocked && (
                  <p>
                    {r.impact} {addQuestion ? impact : r.consequences}
                  </p>
                )}
              </>
            ) : (
              <h3>Walkthrough complete</h3>
            )}
          </article>
        ) : useCase && workflowSteps?.length ? (
          <div className="columns">
            {Array.from(new Set(workflowSteps.map((w) => w.actor))).map(
              (actor) => (
                <article key={actor} className="decisionLine">
                  <div>
                    <strong>{actor}</strong>
                    <ul>
                      {workflowSteps
                        .filter((w) => w.actor === actor)
                        .map((w) => (
                          <li key={w.id}>
                            <strong>{w.title}</strong> ({w.status}) —{" "}
                            {w.description}
                          </li>
                        ))}
                    </ul>
                  </div>
                </article>
              ),
            )}
          </div>
        ) : (
          <div className="diagram">
            <ReactFlow
              key={mode}
              {...graph(rs, useCase, r?.id ?? "end", !reduce)}
              fitView
              minZoom={0.1}

              nodesConnectable={false}
              onNodeClick={(_, node) => {
                const index = rs.findIndex(
                  (x) => x.id === node.id || "ask" + x.id === node.id,
                );
                jump(index < 0 ? (node.id === "end" ? rs.length : 0) : index);
              }}
            >
              <Background />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
        )}
        <div className="actions">
          <button disabled={!step} onClick={() => jump(step - 1)}>
            Previous
          </button>
          <button
            disabled={end}
            onClick={() => {
              view("Step-by-step");
              play(!playing);
            }}
          >
            {playing ? "Pause" : step ? "Resume" : "Play"}
          </button>
          <button disabled={end} onClick={() => jump(step + 1)}>
            Next
          </button>
          <button onClick={() => jump(0)}>Restart</button>
          <select
            aria-label="Speed"
            value={speed}
            onChange={(e) => rate(+e.target.value)}
          >
            {[0.5, 1, 2].map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
        </div>
        <motion.div
          key={step}
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          aria-live="polite"
        >
          {r ? (
            <>
              <b>
                {step + 1}. {r.title} · {r.status}
              </b>
              {(addQuestion || mode !== "Step-by-step") &&
                r.title !== r.interpretation && <p>{r.interpretation}</p>}
              <details>
                <summary>Inspect evidence</summary>
                {!r.evidence.length && "No source quote."}
                {r.evidence.map((e) => (
                  <mark key={e.start_offset}>{e.quote} </mark>
                ))}
              </details>
              {blocked && (
                <>
                  <p>
                    Paused · {r.explanation}{" "}
                    {p.questions.find((q) => q.requirement === r.id)?.label ||
                      r.suggestion}
                  </p>
                  <button
                    onClick={() => {
                      if (
                        addQuestion &&
                        !p.questions.some((q) => q.requirement === r.id)
                      )
                        addQuestion(r);
                      close();
                    }}
                  >
                    {p.questions.some((q) => q.requirement === r.id)
                      ? "Clarify with client"
                      : addQuestion
                        ? "Add to questionnaire"
                        : "Review questionnaire"}
                  </button>{" "}
                  ·{" "}
                  <button
                    onClick={() => {
                      preview(true);
                      play(true);
                    }}
                  >
                    Preview hypothetical approval
                  </button>
                </>
              )}
            </>
          ) : (
            "End of walkthrough. No scope changes made."
          )}
        </motion.div>
        <details>
          <summary>Text walkthrough</summary>
          {rs.map((f, i) => (
            <button key={f.id} onClick={() => jump(i)}>
              {i + 1}. {f.title} · {f.status}
            </button>
          ))}
        </details>
      </div>
    </section>
  );
}
