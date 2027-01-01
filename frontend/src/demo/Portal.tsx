import { useState } from "react";
import {
  Fields,
  Language,
  activeQuestions,
  responses,
  type Answers,
} from "@/features/questionnaire/Answers";
import { submit, percent } from "./model";
import { useStore, updateProject } from "./repository";
export default function Portal({ token }: { token: string }) {
  const db = useStore(),
    p = db.projects.find((p) => p.links.some((l) => l.token === token)),
    link = p?.links.find((l) => l.token === token);
  const [te, language] = useState(false),
    [a, set] = useState<Answers>({}),
    [errors, validate] = useState(false),
    [review, show] = useState(false),
    [received, receipt] = useState(false),
    [busy, wait] = useState(false);
  const qs = link?.questions ?? [],
    active = activeQuestions(qs, a),
    answers = responses(qs, a),
    n = Object.keys(answers).length;
  const owner = db.accounts.find(
    (x) => x.id === db.clients.find((c) => c.id === p?.client)?.owner,
  );
  function next() {
    if (!p || !link || busy) return;
    if (
      active.some(
        (q) =>
          (q.required || a[q.id]?.values.includes("Other")) && !answers[q.id],
      ) ||
      !n
    ) {
      validate(true);
      return;
    }
    if (!review) {
      show(true);
      window.scrollTo(0, 0);
      return;
    }
    wait(true);
    const send = () =>
      updateProject(p.id, (x) => receipt(submit(x, token, answers)));
    if (navigator.locks)
      void navigator.locks
        .request("brief-" + token, send)
        .finally(() => wait(false));
    else {
      send();
      wait(false);
    }
  }
  return (
    <main className="studio portal">
      <section className="desk">
        <small>BriefReady · Local client preview</small>
        {!p || !link ? (
          <h2>Invalid questionnaire</h2>
        ) : link.status !== "Pending" ? (
          <>
            <h2>
              {received
                ? "Thank you. Responses received."
                : link.answers
                  ? "Already submitted"
                  : link.status + " questionnaire"}
            </h2>
            <p>{p.name} · You can close this tab.</p>
          </>
        ) : (
          <>
            <h2>{p.name}</h2>
            <p>
              {owner?.name ?? "Your freelancer"} · {p.data.interpretation}
            </p>
            <form
              className="paper"
              onSubmit={(e) => {
                e.preventDefault();
                next();
              }}
            >
              <small>
                {review ? "Review answers" : "Project questionnaire"} · about{" "}
                {Math.ceil(active.length / 2)} min
              </small>
              <Language te={te} set={language} />
              <p>
                {n} of {active.length} answered · * Required
              </p>
              <progress max={100} value={percent(n, active.length)} />
              {review ? (
                <>
                  {active.map((q) => (
                    <p key={q.id}>
                      <b>{te && q.te ? q.te : q.label}</b>
                      <br />
                      {answers[q.id] ?? "Skipped"}
                    </p>
                  ))}
                  <button type="button" onClick={() => show(false)}>
                    Edit answers
                  </button>
                </>
              ) : (
                <Fields qs={qs} a={a} set={set} te={te} errors={errors} />
              )}
              {errors &&
                (!n || active.some((q) => q.required && !answers[q.id])) && (
                  <p role="alert">
                    Answer at least one question and complete required fields.
                  </p>
                )}
              <button className="primary" disabled={busy}>
                {review ? "Submit responses" : "Review answers"}
              </button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
