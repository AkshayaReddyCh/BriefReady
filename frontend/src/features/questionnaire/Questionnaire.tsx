import type { DisplayQuestion } from "@/services/workflow";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, ArrowDown, X, Trash2 } from "lucide-react";
import type { Question } from "@/services/analysis";
import {
  UI_TEXT,
  uiLabel,
  Fields,
  Language,
  type Answers,
  type LanguageCode,
} from "./Answers";
import { printDocument, copy, formatQuestions, save } from "@/utils/output";
type Props = {
  focusQuestion?: string;
  projectName?: string;
  questions: Question[];
  change: (q: Question[]) => void;
  close: () => void;
  share?: (questions: Question[], lang: LanguageCode) => Promise<string>;
  preview?: (
    questions: Question[],
    lang: LanguageCode,
  ) => Promise<{ questions: DisplayQuestion[]; translation_status?: string }>;
};
const types = ["radio", "checkbox", "select", "date", "number", "text", "long"];
const choices = (q: Question) => types.slice(0, 3).includes(q.type);
export default function Questionnaire({
  questions,
  change,
  close,
  share,
  preview,
  projectName,
  focusQuestion,
}: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const [editing, edit] = useState(!questions.length);
  const [answers, set] = useState<Answers>({});
  const [lang, setLang] = useState<LanguageCode>(
    (questions[0]?.language_code as LanguageCode | undefined) ?? "en",
  );
  const [message, report] = useState("");
  const [link, setLink] = useState("");
  const [busy, wait] = useState(false);
  useEffect(() => {
    const node = modal.current!;
    node.showModal();
    if (focusQuestion) {
      const field = node.querySelector<HTMLElement>(
        '[data-question="' + CSS.escape(focusQuestion) + '"]',
      );
      if (field) {
        field.focus();
        field.scrollIntoView({ block: "center" });
      } else
        report(
          "This question is conditional or unavailable in the edited draft. Check the saved version.",
        );
    }
    return () => node.close();
  }, []);
  async function dismiss() {
    const node = modal.current!;
    node.classList.add("leaving");
    await Promise.allSettled(node.getAnimations().map((a) => a.finished));
    node.close();
    close();
  }
  const [translating, translatingNow] = useState(false);
  const [display, localize] = useState<DisplayQuestion[]>([]);
  const [translationStatus, setTranslationStatus] = useState("");
  async function handleLanguage(next: LanguageCode) {
    if (preview) {
      if (busy) return;
      translatingNow(true);
      wait(true);
      report("");
      try {
        const res = next === "en" ? null : await preview(questions, next);
        localize(res ? res.questions : []);
        setTranslationStatus(res?.translation_status ?? "");
        setLang(next);
        setLink("");
      } catch {
        report(
          "Translation unavailable. Your answers and previous language are unchanged.",
        );
      } finally {
        translatingNow(false);
        wait(false);
      }
      return;
    }
    setLang(next);
    set({});
    setLink("");
  }
  async function publish() {
    if (!share) {
      report("Secure server sharing requires saving this project first.");
      return;
    }
    wait(true);
    report("");
    try {
      const url = new URL(await share(questions, lang));
      if (url.protocol !== "https:" && url.origin !== location.origin)
        throw Error("Invalid share origin.");
      setLink(url.href);
    } catch (err) {
      report(
        err instanceof Error && err.message
          ? err.message
          : "Unable to create a secure share link.",
      );
    } finally {
      wait(false);
    }
  }
  const exportText = () => {
    if (!display.length)
      return formatQuestions(
        questions.map((q) =>
          lang === "te" && q.te && q.language_code !== "te"
            ? { ...q, label: q.te }
            : q,
        ),
      );
    const ui = UI_TEXT[lang];
    return display
      .map((item, index) => {
        const canonical = questions.find((q) => q.id === item.id)!;
        const condition = canonical.when;
        const parent = display.find((q) => q.id === condition?.id);
        return [
          [
            item.group,
            uiLabel(lang, canonical.priority),
            uiLabel(lang, canonical.required ? "required" : "optional"),
          ].join(" · "),
          index + 1 + ". " + item.label,
          condition &&
            parent &&
            ui.ifLabel +
              " " +
              parent.label +
              " = " +
              parent.options.find((o) => o.value === condition.value)?.label,
          item.why_it_matters,
          ...item.options.map((o) => "• " + o.label),
          canonical.allow_other !== false && ui.other,
          canonical.allow_unsure !== false && ui.unsure,
        ]
          .filter(Boolean)
          .join("\n");
      })
      .join("\n\n");
  };
  const encoded = encodeURIComponent(
    "Please review the questions for " +
      (projectName || "this project") +
      " and submit your answers here: " +
      link,
  );

  const valid =
    questions.length > 0 &&
    questions.every(
      (q) =>
        q.label.trim() &&
        (!q.when ||
          questions.some(
            (p) => p.id === q.when?.id && p.options.includes(q.when.value),
          )) &&
        (!choices(q) ||
          (new Set(q.options).size === q.options.length &&
            q.options.every(
              (o) => o.trim() && !["Other", "Unsure"].includes(o),
            ) &&
            q.options.length)),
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
        <h3 id="question-title">{uiLabel(lang, "Client questionnaire")}</h3>
        <button
          disabled={busy || (!!preview && lang !== "en") || (editing && !valid)}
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
        {(!preview || !editing) && (
          <Language lang={lang} setLang={handleLanguage} />
        )}
        {preview &&
          lang !== "en" &&
          (translationStatus === "machine_translated_unverified" ||
            !translationStatus) && (
            <p>Machine translation · review against English before sharing.</p>
          )}
        {translating && <p role="status">Translating questionnaire…</p>}
        {!editing ? (
          <Fields
            display={display}
            qs={questions}
            a={answers}
            set={set}
            lang={lang}
          />
        ) : (
          questions.map((q, i) => {
            const { id, when, type } = q;
            function patch(fields: Partial<Question>) {
              replace(
                questions.map((p) => (p === q ? { ...q, ...fields } : p)),
              );
            }

            return (
              <fieldset key={id}>
                <legend>
                  {i + 1}. {q.label}
                </legend>
                {
                  <>
                    <input
                      aria-label="Question text"
                      value={q.label}
                      onChange={(e) => patch({ label: e.target.value })}
                    />
                    <input
                      aria-label="Telugu question"
                      placeholder="Telugu translation (optional)"
                      value={q.te ?? ""}
                      onChange={(e) => patch({ te: e.target.value })}
                    />
                    <label>
                      <input
                        type="checkbox"
                        checked={!!q.required}
                        onChange={(e) => patch({ required: e.target.checked })}
                      />
                      Required
                    </label>
                    <input
                      aria-label="Category"
                      placeholder="Category"
                      value={q.category ?? ""}
                      onChange={(e) => patch({ category: e.target.value })}
                    />
                    <select
                      aria-label="Priority"
                      value={q.priority ?? "Normal"}
                      onChange={(e) => patch({ priority: e.target.value })}
                    >
                      <option>High</option>
                      <option>Normal</option>
                      <option>Low</option>
                    </select>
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
                      <>
                        {q.options.map((opt, k) => (
                          <div className="row" key={k}>
                            <input
                              aria-label="Option"
                              value={opt}
                              onChange={(e) =>
                                patch({
                                  options: q.options.map((v, j) =>
                                    j === k ? e.target.value : v,
                                  ),
                                })
                              }
                            />
                            <button
                              type="button"
                              aria-label="Raise option"
                              disabled={!k}
                              onClick={() => {
                                const a = q.options.slice();
                                a.splice(k - 1, 0, ...a.splice(k, 1));
                                patch({ options: a });
                              }}
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              aria-label="Remove option"
                              onClick={() =>
                                patch({
                                  options: q.options.filter((_, j) => j !== k),
                                })
                              }
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => patch({ options: [...q.options, ""] })}
                        >
                          + Add option
                        </button>
                      </>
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
                                p.when?.id === id
                                  ? { ...p, when: undefined }
                                  : p,
                              ),
                          )
                        }
                      >
                        <Trash2 />
                      </button>
                    </div>
                  </>
                }
              </fieldset>
            );
          })
        )}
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
          <button disabled={!valid} onClick={() => copy(exportText(), report)}>
            Copy Questions
          </button>
          <button
            disabled={!valid}
            onClick={() => save("questions", exportText())}
          >
            Export
          </button>
          <button
            disabled={!valid}
            onClick={() =>
              printDocument(uiLabel(lang, "Client questionnaire"), exportText())
            }
          >
            Export PDF
          </button>
          <button disabled={!share || busy || !valid} onClick={publish}>
            {busy && !translating ? "Publishing…" : "Share Link"}
          </button>
        </div>
        {link && (
          <div className="row">
            <p>
              {link.includes("/respond/")
                ? "Local demo link · same browser profile only."
                : "Secure questionnaire link ready (expires in 72 hours or with your guest session)."}
            </p>
            <a href={link} target="_blank" rel="noopener">
              Open client preview
            </a>
            <a
              target="_blank"
              rel="noopener noreferrer"
              href={"https://wa.me/?text=" + encoded}
            >
              WhatsApp
            </a>
            <a
              target="_blank"
              rel="noopener noreferrer"
              href={
                "https://mail.google.com/mail/?view=cm&su=Project%20questions&body=" +
                encoded
              }
            >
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
              : "")}
        </span>
      </footer>
    </dialog>
  );
}
