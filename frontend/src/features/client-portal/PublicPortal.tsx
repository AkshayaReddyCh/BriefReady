import { DecisionReview } from "../projects/DecisionReview";
import { JourneyMap } from "../projects/JourneyMap";
import { DesignGallery } from "../design-studio/DesignGallery";
import { findReference } from "../design-studio/referenceLibrary";
import { ReferencePreview } from "../design-studio/ReferencePreview";
import { UI_TEXT, uiLabel } from "../questionnaire/Answers";
import "./portal.css";
import "../studio/studio.css";
import { useEffect, useState, type FormEvent } from "react";
import {
  WorkflowApiError,
  workflowApi,
  type DesignPreferences,
  type DesignRefPick,
  type DesignState,
  type LangCode,
} from "@/services/workflow";

const LANGUAGES: Array<{ code: LangCode; label: string }> = [
  { code: "en", label: "English" },
  { code: "te", label: "తెలుగు (Telugu)" },
  { code: "hi", label: "हिन्दी (Hindi)" },
  { code: "mr", label: "मराठी (Marathi)" },
  { code: "kn", label: "ಕನ್ನಡ (Kannada)" },
];

export function QuestionnairePortal() {
  const [initial] = useState(() => new URLSearchParams(location.hash.slice(1)));
  const token = initial.get("token") ?? "";
  useEffect(() => {
    if (token) history.replaceState(null, "", location.pathname);
  }, [token]);
  const [lang, setLang] = useState<LangCode>(
    LANGUAGES.find((l) => l.code === initial.get("lang"))?.code ?? "en",
  );
  const ui = UI_TEXT[lang];
  const t = (key: string) => uiLabel(lang, key);
  const [attempted, mark] = useState(false);
  const [loading, setLoading] = useState(!!token);
  const [error, setError] = useState(
    token ? "" : "This questionnaire link is missing or invalid.",
  );
  const [title, setTitle] = useState(t("Client questionnaire"));
  const [revisionId, setRevisionId] = useState("");
  const [questions, setQuestions] = useState<
    Array<{
      id: string;
      canonical_id?: string;
      label: string;
      group?: string;
      why_it_matters?: string;
      priority?: string;
      type: string;
      required?: boolean;
      options: Array<{ value: string; label: string }>;
      when?: { id: string; value: string } | null;
      allow_other?: boolean;
      allow_unsure?: boolean;
    }>
  >([]);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [customText, setCustomText] = useState<Record<string, string>>({});
  const [receipt, setReceipt] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Stage 7D — optional visual design offer attached to this questionnaire link
  const [designOffer, setDesignOffer] = useState<DesignRefPick[] | null>(null);
  const [designRevId, setDesignRevId] = useState<string | null>(null);
  const [designSaved, setDesignSaved] = useState<DesignPreferences | null>(null);
  const [designPicks, setDesignPicks] = useState<DesignRefPick[]>([]);
  const [designPrefs, setDesignPrefs] = useState<DesignPreferences>({
    choice: "undecided",
    references: [],
  });
  // Read-only client-safe Play My Project graph
  const [portalPlay, setPortalPlay] = useState<Awaited<
    ReturnType<typeof workflowApi.playPortal>
  > | null>(null);
  const [activePlayNode, setActivePlayNode] = useState<string>("");

  const [translation, setTranslation] = useState("");
  async function load(targetLang: LangCode) {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const res = await workflowApi.openPortal(token, targetLang);
      if (revisionId && revisionId !== res.revision_id)
        throw Error("Questionnaire revision changed.");
      setLang(targetLang);
      setTranslation(res.translation_status ?? "");
      setTitle(res.title);
      setRevisionId(res.revision_id);
      setQuestions(res.questions);
    } catch (e) {
      if (e instanceof WorkflowApiError && e.status === 410) {
        setQuestions([]);
        setError(t("Link closed or expired."));
      } else {
        setError(
          e instanceof WorkflowApiError &&
            e.status === 502 &&
            targetLang !== "en"
            ? t("Translation unavailable. Retry or choose another language.")
            : t("Questionnaire unavailable. Try again.") +
                (e instanceof WorkflowApiError ? " (" + e.status + ")" : ""),
        );
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      void load(lang);
      if (token) {
        void workflowApi
          .openDesignPortal(token)
          .then((d) => {
            setDesignOffer(d.offered);
            setDesignRevId(d.revision_id);
            if (d.preferences) {
              setDesignSaved(d.preferences);
              setDesignPrefs(d.preferences);
              setDesignPicks(d.preferences.references ?? []);
            }
          })
          .catch(() => {
            // 404 means this questionnaire has no design offer — expected
          });
        void workflowApi
          .playPortal(token)
          .then((g) => {
            setPortalPlay(g);
            setActivePlayNode(g.entry);
          })
          .catch(() => {
            // Optional if no applied analysis exists
          });
      }
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visibleIds = new Set<string>();
  const visible = questions.filter((q) => {
    if (
      q.when &&
      (!visibleIds.has(q.when.id) ||
        !selected[q.when.id]?.includes(q.when.value))
    )
      return false;
    visibleIds.add(q.id);
    return true;
  });
  const missing = visible.filter((q) => {
    const id = q.canonical_id ?? q.id;
    const values = selected[id] ?? [];
    const filled = customText[id]?.trim();
    return values.includes("__other__")
      ? !filled
      : q.required && (q.options.length ? !values.length : !filled);
  });
  function focusMissing() {
    const target = document.getElementById("field-" + missing[0]?.id);
    target?.scrollIntoView({ block: "center" });
    target?.focus({ preventScroll: true });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token || !revisionId || submitting) return;
    mark(true);
    if (missing.length) {
      requestAnimationFrame(focusMissing);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const answers = visible
        .map((q) => {
          const qid = q.canonical_id ?? q.id;
          const sel = selected[qid] ?? selected[q.id] ?? [];
          const txt =
            q.options.length && !sel.includes("__other__")
              ? ""
              : (customText[qid] ?? customText[q.id] ?? "").trim();
          return {
            question_canonical_id: qid,
            selected_option_values: sel,
            custom_answer_text: txt,
          };
        })
        .filter(
          (a) =>
            a.selected_option_values.length > 0 ||
            a.custom_answer_text.length > 0,
        );
      // Persist visual preferences BEFORE closing the questionnaire link
      if (designOffer && designRevId && !designSaved) {
        const savedPref = await workflowApi.submitDesignPreferences({
          token,
          revision_id: designRevId,
          choice: designPicks.length > 0 ? "selected" : designPrefs.choice,
          references: designPicks,
          overall: designPrefs.overall,
          liked: designPrefs.liked,
          disliked: designPrefs.disliked,
          changes: designPrefs.changes,
          comments: designPrefs.comments,
          urls: designPrefs.urls,
        });
        setDesignSaved(savedPref.preferences ?? designPrefs);
      }
      const res = await workflowApi.submitPortal({
        token,
        revision_id: revisionId,
        language: lang,
        answers,
      });
      setReceipt(res.receipt_id);
    } catch (err) {
      setError(
        err instanceof WorkflowApiError && err.status === 422
          ? t("Check your answers and try again.")
          : err instanceof WorkflowApiError && err.status === 410
            ? t("Link closed or expired.")
            : t("Could not submit your answers.") +
              (err instanceof WorkflowApiError ? " (" + err.status + ")" : ""),
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (receipt) {
    return (
      <section id="workspace" className="project portal" lang={lang}>
        <article className="results">
          <small>BriefReady · {t("Client questionnaire")}</small>
          <h2>{t("Responses submitted")}</h2>
          <p>
            {t(
              "Thank you. Your answers are saved for review. The brief has not changed.",
            )}
          </p>
          <p>
            <b>{t("Receipt ID")}:</b> <code>{receipt}</code>
          </p>
        </article>
      </section>
    );
  }

  return (
    <section id="workspace" className="project portal" lang={lang}>
      <div className="row">
        <small>BriefReady · {t("Client questionnaire")}</small>
        <select
          aria-label={t("Language")}
          value={lang}
          onChange={(e) => {
            void load(e.target.value as LangCode);
          }}
          disabled={loading || submitting}
        >
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
      </div>
      <h2>
        {loading
          ? t("Client questionnaire")
          : error && !questions.length
            ? t("Client questionnaire")
            : title}
      </h2>
      {loading && <p role="status">{t("Loading questionnaire…")}</p>}
      {error && !questions.length && (
        <p role="alert">
          {error}{" "}
          {token && (
            <button type="button" onClick={() => void load(lang)}>
              {t("Retry")}
            </button>
          )}
        </p>
      )}
      {!loading &&
        questions.length > 0 &&
        translation === "machine_translated_unverified" && (
          <p>
            Machine translation · switch to English to check the original
            wording.
          </p>
        )}
      {!loading && questions.length > 0 && (
        <form className="sheet" onSubmit={handleSubmit}>
          {(designOffer || portalPlay) && (
            <nav
              aria-label="Client questionnaire chapters"
              style={{
                display: "flex",
                gap: 10,
                flexWrap: "wrap",
                padding: "10px 14px",
                marginBottom: 18,
                borderRadius: 12,
                background: "#fff5ec",
                border: "1px solid var(--line)",
                fontSize: "0.9375rem",
                fontWeight: 600,
              }}
            >
              <span>1. Your needs</span>
              {portalPlay && (
                <>
                  <span style={{ color: "#8c6558" }}>→</span>
                  <span>2. How it works</span>
                </>
              )}
              {designOffer && (
                <>
                  <span style={{ color: "#8c6558" }}>→</span>
                  <span>
                    {portalPlay ? "3." : "2."} Look and feel {designSaved ? "✓" : ""}
                  </span>
                </>
              )}
              <span style={{ color: "#8c6558" }}>→</span>
              <span>
                {portalPlay && designOffer ? "4." : portalPlay || designOffer ? "3." : "2."} Review &amp; submit
              </span>
            </nav>
          )}
          {visible.map((q, idx) => {
            const qid = q.canonical_id ?? q.id;
            const vals = selected[qid] ?? [];
            const isChoice = ["radio", "checkbox", "select"].includes(q.type);
            return (
              <fieldset
                key={qid}
                id={"field-" + q.id}
                tabIndex={-1}
                aria-invalid={attempted && missing.includes(q)}
              >
                <legend>
                  <small>
                    {[
                      q.group,
                      t(q.priority ?? ""),
                      t(q.required ? "required" : "optional"),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                  {q.when && (
                    <small>
                      {ui.ifLabel}{" "}
                      {visible.find((x) => x.id === q.when?.id)?.label} ={" "}
                      {
                        visible
                          .find((x) => x.id === q.when?.id)
                          ?.options.find((o) => o.value === q.when?.value)
                          ?.label
                      }
                    </small>
                  )}
                  {idx + 1}. {q.label}
                  {q.required ? " *" : ""}
                </legend>
                {attempted && missing.includes(q) && (
                  <p role="alert">{t("Answer this question.")}</p>
                )}
                {q.why_it_matters && <p>{q.why_it_matters}</p>}
                {q.type === "select" ? (
                  <select
                    aria-label={q.label}
                    value={vals[0] ?? ""}
                    onChange={(e) =>
                      setSelected((p) => ({
                        ...p,
                        [qid]: e.target.value ? [e.target.value] : [],
                      }))
                    }
                  >
                    <option value="">{ui.choose}</option>
                    {q.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                    {q.allow_other !== false && (
                      <option value="__other__">{ui.other}</option>
                    )}
                    {q.allow_unsure !== false && (
                      <option value="__unsure__">{ui.unsure}</option>
                    )}
                  </select>
                ) : isChoice ? (
                  <>
                    {q.options.map((o) => (
                      <label key={o.value}>
                        <input
                          type={q.type === "radio" ? "radio" : "checkbox"}
                          name={qid}
                          checked={vals.includes(o.value)}
                          onChange={(e) => {
                            if (q.type === "radio") {
                              setSelected((p) => ({ ...p, [qid]: [o.value] }));
                            } else {
                              setSelected((p) => ({
                                ...p,
                                [qid]: e.target.checked
                                  ? [
                                      ...vals.filter((v) => v !== "__unsure__"),
                                      o.value,
                                    ]
                                  : vals.filter((v) => v !== o.value),
                              }));
                            }
                          }}
                        />
                        {o.label}
                      </label>
                    ))}
                    {q.allow_other !== false && (
                      <label>
                        <input
                          type={q.type === "radio" ? "radio" : "checkbox"}
                          name={qid}
                          checked={vals.includes("__other__")}
                          onChange={(e) =>
                            setSelected((p) => ({
                              ...p,
                              [qid]:
                                q.type === "radio"
                                  ? ["__other__"]
                                  : e.target.checked
                                    ? [
                                        ...vals.filter(
                                          (v) => v !== "__unsure__",
                                        ),
                                        "__other__",
                                      ]
                                    : vals.filter((v) => v !== "__other__"),
                            }))
                          }
                        />
                        {ui.other}
                      </label>
                    )}
                    {q.allow_unsure !== false && (
                      <label>
                        <input
                          type={q.type === "radio" ? "radio" : "checkbox"}
                          name={qid}
                          checked={vals.includes("__unsure__")}
                          onChange={(e) =>
                            setSelected((p) => ({
                              ...p,
                              [qid]: e.target.checked ? ["__unsure__"] : [],
                            }))
                          }
                        />
                        {ui.unsure}
                      </label>
                    )}
                  </>
                ) : q.type === "long" ? (
                  <textarea
                    aria-label={q.label}
                    maxLength={3000}
                    value={customText[qid] ?? ""}
                    onChange={(e) =>
                      setCustomText((p) => ({ ...p, [qid]: e.target.value }))
                    }
                  />
                ) : (
                  <input
                    aria-label={q.label}
                    maxLength={500}
                    step="any"
                    type={
                      q.type === "date"
                        ? "date"
                        : q.type === "number"
                          ? "number"
                          : "text"
                    }
                    value={customText[qid] ?? ""}
                    onChange={(e) =>
                      setCustomText((p) => ({ ...p, [qid]: e.target.value }))
                    }
                  />
                )}
                {vals.includes("__other__") && (
                  <input
                    maxLength={3000}
                    placeholder={ui.specify}
                    aria-label={ui.other}
                    value={customText[qid] ?? ""}
                    onChange={(e) =>
                      setCustomText((p) => ({ ...p, [qid]: e.target.value }))
                    }
                  />
                )}
              </fieldset>
            );
          })}
          {portalPlay && portalPlay.nodes.length > 0 && (
            <section
              aria-label="How your product will work"
              style={{ borderTop: "1px solid var(--line)", paddingTop: 28, marginTop: 20 }}
            >
              <p className="studio-eyebrow" style={{ marginBottom: 4 }}>
                How your product will work
              </p>
              <h3 style={{ font: "600 26px/1.2 var(--serif)", margin: "0 0 8px" }}>
                Explore the proposed journey (read-only preview)
              </h3>
              <p style={{ color: "#5b382f", margin: "0 0 14px" }}>
                Click any step to see what happens. Dashed paths are optional ideas — nothing is
                changed until both sides agree.
              </p>
              <JourneyMap
                rawNodes={portalPlay.nodes}
                rawEdges={portalPlay.edges}
                activeId={activePlayNode || portalPlay.entry}
                excluded={portalPlay.excluded}
                onSelectNode={(id) => setActivePlayNode(id)}
              />
              {(() => {
                const selectedNode = portalPlay.nodes.find(
                  (n) => n.id === (activePlayNode || portalPlay.entry),
                );
                if (!selectedNode) return null;
                return (
                  <div
                    style={{
                      marginTop: 12,
                      padding: "14px 18px",
                      borderRadius: 12,
                      background: "#fffaf5",
                      border: "1px solid var(--line)",
                    }}
                  >
                    <strong>{selectedNode.action}</strong>
                    {selectedNode.response && (
                      <p style={{ margin: "4px 0 0", color: "#4d2e26" }}>
                        {selectedNode.response}
                      </p>
                    )}
                  </div>
                );
              })()}
            </section>
          )}
          {designOffer && (
            <div style={{ borderTop: "1px solid var(--line)", paddingTop: 28, marginTop: 20 }}>
              {designSaved ? (
                <div className="studio-banner studio-banner-ok">
                  Your visual preferences are saved ({designSaved.choice}).
                </div>
              ) : (
                <DesignGallery
                  mode="client"
                  offeredIds={designOffer}
                  selectedPicks={designPicks}
                  onChangePicks={setDesignPicks}
                  preferences={designPrefs}
                  onChangePreferences={setDesignPrefs}
                  backendAvailable={true}
                />
              )}
            </div>
          )}
          {attempted && missing.length > 0 && (
            <p role="alert">
              <button type="button" onClick={focusMissing}>
                {t("Check these questions")} ({missing.length}) ·{" "}
                {missing.map((q) => visible.indexOf(q) + 1).join(", ")}
              </button>
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="primary" disabled={submitting}>
            {t(submitting ? "Submitting…" : "Submit Responses")}
          </button>
        </form>
      )}
    </section>
  );
}

export function AlignmentPortal() {
  const [token] = useState(
    () => new URLSearchParams(location.hash.slice(1)).get("token") ?? "",
  );
  const [version, setVersion] = useState("");
  const [decisions, setDecisions] = useState<
    Array<{ id: string; title: string }>
  >([]);
  const [error, setError] = useState(
    token ? "" : "This alignment link is missing or invalid.",
  );
  const [loading, setLoading] = useState(!!token);

  useEffect(() => {
    if (!token) return;
    history.replaceState(null, "", location.pathname);
    const timer = setTimeout(
      () =>
        void workflowApi
          .openAlignmentPortal(token)
          .then((res) => {
            setVersion(res.version);
            setDecisions(res.decisions);
          })
          .catch((e) =>
            setError(
              e instanceof Error ? e.message : "Could not open alignment link.",
            ),
          )
          .finally(() => setLoading(false)),
      0,
    );
    return () => clearTimeout(timer);
  }, [token]);

  return (
    <section id="workspace" className="project">
      <small>BriefReady · Two-Sided Alignment</small>
      <h2>Share your interpretation</h2>
      <p>
        Your answers stay hidden from the freelancer until both sides have
        submitted independently.
      </p>
      {loading && <p role="status">Loading decisions…</p>}
      {error && <p role="alert">{error}</p>}
      {decisions.map((d) => (
        <article className="results" key={d.id}>
          <h3>{d.title}</h3>
          <DecisionReview token={token} version={version} decision={d.id} />
        </article>
      ))}
    </section>
  );
}

export function DesignApprovalPortal() {
  const [token] = useState(
    () => new URLSearchParams(location.hash.slice(1)).get("token") ?? "",
  );
  const [state, setState] = useState<DesignState | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    token ? "" : "This visual approval link is missing or invalid.",
  );

  useEffect(() => {
    if (!token) return;
    history.replaceState(null, "", location.pathname);
    const timer = setTimeout(() => {
      setBusy(true);
      void workflowApi
        .designApprovalPortal({ token, action: "read" })
        .then(setState)
        .catch((e) =>
          setError(
            e instanceof Error
              ? e.message
              : "Could not open this visual approval link.",
          ),
        )
        .finally(() => setBusy(false));
    }, 0);
    return () => clearTimeout(timer);
  }, [token]);

  async function vote(action: "approve" | "reject") {
    if (!state?.proposal) return;
    setBusy(true);
    setError("");
    try {
      const next = await workflowApi.designApprovalPortal({
        token,
        action,
        revision: state.proposal.revision,
        ...(action === "reject" ? { reason: reason.trim() } : {}),
      });
      setState(next);
      if (action === "reject") setReason("");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not record your decision.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="workspace" className="studio-shell">
      <p className="studio-eyebrow">BriefReady · Visual Direction Approval</p>
      <h2 className="studio-title">Review the proposed look & feel</h2>
      {busy && !state && <p role="status">Loading visual proposal…</p>}
      {error && <div className="studio-banner" role="alert">{error}</div>}
      {state && state.proposal && (
        <article className="brief-doc" style={{ marginTop: 20 }}>
          <p className="studio-eyebrow">
            Version {state.version} · Revision {state.proposal.revision} ·{" "}
            {state.status}
          </p>
          <p dir="auto" style={{ fontSize: "1.1rem" }}>
            {state.proposal.direction}
          </p>
          {state.proposal.references.length > 0 && (
            <div className="ds-gallery">
              {state.proposal.references.map((pick) => {
                const ref = findReference(pick.id);
                if (!ref) return null;
                return (
                  <div key={pick.id} className="ds-card">
                    <ReferencePreview reference={ref} size="card" />
                    <div className="ds-card-body">
                      <strong>{ref.name}</strong>
                      <span style={{ fontSize: "0.85rem", color: "#5b382f" }}>
                        {ref.tags[0]}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <p style={{ color: "#5b382f" }}>
            Freelancer: <strong>{state.proposal.votes.freelancer ?? "Pending"}</strong>{" "}
            · Client: <strong>{state.proposal.votes.client ?? "Pending"}</strong>
          </p>
          {state.status !== "agreed" &&
            !state.proposal.votes.client && (
              <div style={{ display: "grid", gap: 12, marginTop: 18, maxWidth: 520 }}>
                <button
                  type="button"
                  className="studio-btn studio-btn-primary"
                  disabled={busy}
                  onClick={() => void vote("approve")}
                >
                  Approve revision {state.proposal.revision}
                </button>
                <input
                  type="text"
                  placeholder="Optional reason if requesting changes"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  style={{ minHeight: 44 }}
                />
                <button
                  type="button"
                  className="studio-btn"
                  disabled={busy || !reason.trim()}
                  onClick={() => void vote("reject")}
                >
                  Request changes
                </button>
              </div>
            )}
          {state.status === "agreed" && (
            <div className="studio-banner studio-banner-ok" style={{ marginTop: 16 }}>
              Both parties have approved this visual direction.
            </div>
          )}
        </article>
      )}
    </section>
  );
}
