import { useEffect, useRef, useState } from "react";
import { ArrowUp, ArrowDown, X, Trash2 } from "lucide-react";
import type { Question } from "@/services/analysis";
import { copy, formatQuestions, save } from "@/utils/output";
type Props = {
  questions: Question[];
  change: (q: Question[]) => void;
  close: () => void;
  share?: (questions: Question[]) => Promise<string>;
};
const types = ["radio", "checkbox", "select", "date", "number", "text"];
const choices = (q: Question) => types.slice(0, 3).includes(q.type);
export default function Questionnaire({
  questions,
  change,
  close,
  share,
}: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const [editing, edit] = useState(false);
  const [answers, set] = useState<Record<string, string[]>>({});
  const [message, report] = useState("");
  const [link, setLink] = useState("");
  const [busy, wait] = useState(false);
  useEffect(() => {
    const node = modal.current!;
    node.showModal();
    return () => node.close();
  }, []);
  async function dismiss() {
    const node = modal.current!;
    node.classList.add("leaving");
    await Promise.allSettled(node.getAnimations().map((a) => a.finished));
    node.close();
    close();
  }
  async function publish() {
    if (!share) return;
    wait(true);
    try {
      const url = new URL(await share(questions));
      if (url.protocol !== "https:") throw Error();
      setLink(url.href);
    } catch {
      report("Unable to create a secure link.");
    } finally {
      wait(false);
    }
  }
  const encoded = encodeURIComponent(
    "Please review the project questions. " + link,
  );
  const visible = new Set<string>();
  const valid =
    questions.length > 0 &&
    questions.every(
      (q) =>
        q.label.trim() &&
        (!q.when ||
          questions.some(
            (p) => p.id === q.when?.id && p.options.includes(q.when.value),
          )) &&
        (!choices(q) || (q.options.every((o) => o.trim()) && q.options.length)),
    );
  function replace(next: Question[]) {
    change(next);
    setLink("");
    set({});
    report("");
  }
  function move(i: number, j: number) {
    const next = questions.slice();
    next.splice(j, 0, ...next.splice(i, 1));
    if (
      next.some(
        (q, k) => q.when && next.findIndex((p) => p.id === q.when?.id) >= k,
      )
    ) {
      report("Keep conditional questions after their parent.");
      return;
    }
    replace(next);
  }
  return (
    <dialog
      ref={modal}
      aria-labelledby="question-title"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      <div className="row top">
        <h3 id="question-title">Client questionnaire</h3>
        <button
          disabled={busy || (editing && !valid)}
          onClick={() => {
            edit(!editing);
            report("");
          }}
        >
          {editing ? "Preview" : "Edit questions"}
        </button>
        <button aria-label="Close" onClick={dismiss}>
          <X />
        </button>
      </div>
      <form className="sheet" onSubmit={(e) => e.preventDefault()}>
        {questions.map((q, i) => {
          const { id, when, type } = q;
          if (
            !editing &&
            when &&
            (!visible.has(when.id) || !answers[when.id]?.includes(when.value))
          )
            return null;
          visible.add(id);
          const values = answers[id] ?? [];
          function answer(v: string[]) {
            set({ ...answers, [id]: v });
          }
          function patch(fields: Partial<Question>) {
            replace(questions.map((p) => (p === q ? { ...q, ...fields } : p)));
          }
          const options = [...q.options, "Other", "Unsure"];
          return (
            <fieldset key={id}>
              <legend>
                {visible.size}. {q.label}
              </legend>
              {editing ? (
                <>
                  <input
                    aria-label="Question text"
                    value={q.label}
                    onChange={(e) => patch({ label: e.target.value })}
                  />
                  <select
                    aria-label="Answer type"
                    value={type}
                    onChange={(e) =>
                      patch({
                        type: e.target.value as Question["type"],
                        options: types.slice(0, 3).includes(e.target.value)
                          ? ["Yes", "No"]
                          : [],
                      })
                    }
                  >
                    {types.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                  {choices(q) && (
                    <textarea
                      aria-label="Options, one per line"
                      value={q.options.join("\n")}
                      onChange={(e) =>
                        patch({ options: e.target.value.split("\n") })
                      }
                    />
                  )}
                  <label>
                    Show when
                    <select
                      value={when ? JSON.stringify(when) : ""}
                      onChange={(e) =>
                        patch({
                          when: e.target.value
                            ? JSON.parse(e.target.value)
                            : undefined,
                        })
                      }
                    >
                      <option value="">Always</option>
                      {questions.slice(0, i).flatMap((p) =>
                        p.options.map((v, k) => (
                          <option
                            key={p.id + k}
                            value={JSON.stringify({ id: p.id, value: v })}
                          >
                            {p.label} · {v}
                          </option>
                        )),
                      )}
                    </select>
                  </label>
                  <div className="row">
                    <button
                      type="button"
                      aria-label="Move up"
                      disabled={!i}
                      onClick={() => move(i, i - 1)}
                    >
                      <ArrowUp />
                    </button>
                    <button
                      type="button"
                      aria-label="Move down"
                      disabled={i === questions.length - 1}
                      onClick={() => move(i, i + 1)}
                    >
                      <ArrowDown />
                    </button>
                    <button
                      type="button"
                      aria-label="Remove question"
                      onClick={() =>
                        replace(
                          questions
                            .filter((p) => p !== q)
                            .map((p) =>
                              p.when?.id === id ? { ...p, when: undefined } : p,
                            ),
                        )
                      }
                    >
                      <Trash2 />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {type === "select" ? (
                    <select
                      aria-label={q.label}
                      value={values[0] ?? ""}
                      onChange={(e) => answer([e.target.value])}
                    >
                      <option value="">Choose…</option>
                      {options.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  ) : (
                    <>
                      {!choices(q) && (
                        <input
                          aria-label={q.label}
                          type={type}
                          value={
                            values[0] === "Unsure" || values[0] === "Other"
                              ? ""
                              : (values[0] ?? "")
                          }
                          onChange={(e) => answer([e.target.value])}
                        />
                      )}
                      {options.map((v) => (
                        <label key={v}>
                          <input
                            type={type === "radio" ? "radio" : "checkbox"}
                            name={id}
                            checked={values.includes(v)}
                            onChange={(e) =>
                              answer(
                                !e.target.checked
                                  ? values.filter((a) => a !== v)
                                  : type === "checkbox" && v !== "Unsure"
                                    ? [
                                        ...values.filter((a) => a !== "Unsure"),
                                        v,
                                      ]
                                    : [v],
                              )
                            }
                          />
                          {v}
                        </label>
                      ))}
                    </>
                  )}
                  {values.includes("Other") && (
                    <input
                      aria-label="Other answer"
                      placeholder="Tell us more"
                    />
                  )}
                </>
              )}
            </fieldset>
          );
        })}
        {editing && (
          <button
            type="button"
            onClick={() =>
              replace([
                ...questions,
                {
                  id: crypto.randomUUID(),
                  type: "text",
                  label: "New question",
                  options: [],
                },
              ])
            }
          >
            + Add question
          </button>
        )}
      </form>
      <footer>
        {import.meta.env.DEV && location.pathname === "/preview" && (
          <small>Development preview</small>
        )}
        <div className="row">
          <button
            disabled={!valid}
            onClick={() => copy(formatQuestions(questions), report)}
          >
            Copy Questions
          </button>
          <button
            disabled={!valid}
            onClick={() => save("questions", formatQuestions(questions))}
          >
            Export
          </button>
          <button disabled={!share || busy || !valid} onClick={publish}>
            Share Link
          </button>
        </div>
        {link && (
          <div className="row">
            <a href={"https://wa.me/?text=" + encoded}>WhatsApp</a>
            <a href={"https://mail.google.com/mail/?view=cm&body=" + encoded}>
              Gmail
            </a>
            <a href={"mailto:?body=" + encoded}>Email</a>
            <button onClick={() => copy(link, report)}>Copy Link</button>
          </div>
        )}
        <span role="status">
          {message ||
            (!valid
              ? "Check question text, options and conditions before previewing."
              : !share
                ? "Sharing needs a secure server link."
                : "")}
        </span>
      </footer>
    </dialog>
  );
}
