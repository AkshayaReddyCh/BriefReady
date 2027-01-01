import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Download,
  Printer,
  Share2,
  Trash2,
} from "lucide-react";
import {
  WorkflowApiError,
  workflowApi,
  type ActivityRow,
  type DesignPreferences,
  type DesignRefPick,
  type DesignState,
  type DisplayQuestion,
  type LangCode,
  type ProjectExport,
  type ProjectRow,
  type QuestionnaireRow,
  type RequirementChange,
  type Snapshot,
  type SubmissionRow,
  type VersionSummary,
} from "@/services/workflow";
import { Walkthrough } from "./Walkthrough";
import { DecisionReview, TraceRows } from "./DecisionReview";
import {
  DecisionPanel,
  statusMeta,
  type DecisionPanelItem,
} from "../studio/DecisionPanel";
import { HistoryDrawer } from "../studio/HistoryDrawer";
import {
  STUDIO_STAGES,
  formatDesignStatus,
  getNextAction,
  isLikelyVisualProject,
  type StudioStage,
} from "../studio/nextAction";
import { DesignGallery } from "../design-studio/DesignGallery";
import { findReference } from "../design-studio/referenceLibrary";
import { ReferencePreview } from "../design-studio/ReferencePreview";
import { LanguageSwitcher, useI18n } from "@/i18n/I18nContext";
import { copy, save } from "@/utils/output";
import "../studio/studio.css";

export default function ProjectWorkspace({
  initialProject,
  onBack,
}: {
  initialProject: ProjectRow;
  onBack: () => void;
}) {
  const { t } = useI18n();
  const [project, setProject] = useState<ProjectRow>(initialProject);
  const [stage, setStage] = useState<StudioStage>("Understand");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedDecisionId, setSelectedDecisionId] = useState<string | null>(
    null,
  );
  const [filter, setFilter] = useState("All");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [versions, setVersions] = useState<VersionSummary[]>([]);
  const [questionnaires, setQuestionnaires] = useState<QuestionnaireRow[]>([]);
  const [responses, setResponses] = useState<SubmissionRow[]>([]);
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [exportData, setExportData] = useState<ProjectExport | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot>();

  const [stagedReview, setStagedReview] = useState<{
    review_id: string;
    label?: string;
    changes?: RequirementChange[];
    analysis: Record<string, unknown>;
  } | null>(null);
  const [clarificationText, setClarificationText] = useState("");
  const [reviewMode, setReviewMode] = useState<"gemini" | "rules">("gemini");

  const [publishResult, setPublishResult] = useState<{
    url: string;
    local_only: boolean;
    compose: { whatsapp: string; gmail: string; email: string };
    link_id?: string;
  } | null>(null);
  const [selectedLang, setSelectedLang] = useState<LangCode>("en");
  const [translatedPreview, setTranslatedPreview] = useState<
    DisplayQuestion[] | null
  >(null);
  const [translationStatus, setTranslationStatus] = useState("");

  const [alignTrack, setAlignTrack] = useState<"functional" | "visual">(
    "functional",
  );
  const [alignDecision, setAlignDecision] = useState("");
  const [linkedQuestion, setLinkedQuestion] = useState("");
  const [approvals, setApprovals] = useState<{
    history: unknown[];
    proposals: unknown[];
  } | null>(null);

  // Stage 7A Design Alignment Studio state
  const [designState, setDesignState] = useState<DesignState | null>(null);
  const [designBackendReady, setDesignBackendReady] = useState<
    boolean | undefined
  >(undefined);
  const [designPicks, setDesignPicks] = useState<DesignRefPick[]>([]);
  const [designPrefs, setDesignPrefs] = useState<DesignPreferences>({
    choice: "undecided",
    references: [],
  });

  const [briefSummary, setBriefSummary] = useState("");
  const [briefAcceptance, setBriefAcceptance] = useState("");

  const isVisual = isLikelyVisualProject(
    project.original_request,
    project.description,
    designState?.status,
  );

  function handleErr(err: unknown) {
    setError(err instanceof Error ? err.message : "Operation failed.");
  }

  const refresh = useCallback(async () => {
    setError("");
    try {
      const p = await workflowApi.getProject(project.id);
      setProject(p);
      const [vs, qs, rs, acts] = await Promise.allSettled([
        workflowApi.listVersions(p.id),
        workflowApi.listQuestionnaires(p.id),
        workflowApi.listResponses(p.id),
        workflowApi.getProjectActivity(p.id),
      ]);
      if (vs.status === "fulfilled") setVersions(vs.value);
      if (qs.status === "fulfilled") setQuestionnaires(qs.value);
      if (rs.status === "fulfilled") setResponses(rs.value);
      if (acts.status === "fulfilled") setActivity(acts.value);
    } catch (e) {
      handleErr(e);
    }
    try {
      const ds = await workflowApi.getDesignState(project.id);
      setDesignState(ds);
      setDesignBackendReady(true);
      if (ds.offered?.length) setDesignPicks(ds.offered);
    } catch (e) {
      if (
        e instanceof WorkflowApiError &&
        (e.status === 404 || e.status === 503)
      ) {
        setDesignBackendReady(false);
      }
    }
  }, [project.id]);

  useEffect(() => {
    const initial = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void workflowApi
          .listResponses(project.id)
          .then(setResponses)
          .catch(() => undefined);
      }
    }, 25000);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [refresh, project.id]);

  useEffect(() => {
    let active = true;
    setSnapshot(undefined);
    setAlignDecision("");
    setExportData(null);
    if (project.latest_analysis_id) {
      workflowApi
        .getAnalysisVersion(project.id, project.current_version_number)
        .then((s) => {
          if (active) setSnapshot(s);
        })
        .catch((e) => {
          if (active) handleErr(e);
        });
    }
    return () => {
      active = false;
    };
  }, [project.id, project.current_version_number, project.latest_analysis_id]);

  useEffect(() => {
    if (stage === "Clarify" && linkedQuestion && snapshot) {
      const el = document.getElementById("clarification-" + linkedQuestion);
      el?.scrollIntoView({ block: "center" });
      el?.focus({ preventScroll: true });
    }
  }, [stage, linkedQuestion, snapshot]);

  const requirements = useMemo(
    () => snapshot?.requirements ?? [],
    [snapshot],
  );
  const unresolved = useMemo(
    () =>
      requirements.filter(
        (r) => !["Confirmed", "Excluded", "Optional"].includes(r.status),
      ),
    [requirements],
  );
  const counts = useMemo(() => {
    const c = {
      All: requirements.length,
      Confirmed: 0,
      Unclear: 0,
      Conflicting: 0,
      Missing: 0,
      Excluded: 0,
      Suggested: 0,
    };
    for (const r of requirements) {
      const label = statusMeta(r.status).label;
      if (label in c) c[label as keyof typeof c]++;
    }
    return c;
  }, [requirements]);

  const filteredReqs = requirements.filter(
    (r) => filter === "All" || statusMeta(r.status).label === filter,
  );

  const alignVersion = versions.find(
    (v) => v.version_number === project.current_version_number,
  )?.id;

  const hasPublishedLink = questionnaires.some((q) =>
    q.links?.some((l) => l.status === "Pending"),
  );
  const pendingResponse = responses.some((r) => r.review_status === "Pending");

  const nextAction = getNextAction({
    hasAnalysis: Boolean(project.latest_analysis_id),
    blockingCount: unresolved.length,
    contradictionCount: requirements.filter((r) => r.status === "Contradictory")
      .length,
    questionCount: snapshot?.questions.length ?? 0,
    hasPublishedLink,
    hasPendingResponse: pendingResponse,
    hasStagedReview: Boolean(stagedReview),
    isVisualProject: isVisual,
    designStatus: designState?.status ?? null,
  });

  const decisionPanelItem: DecisionPanelItem | null = useMemo(() => {
    if (!selectedDecisionId || !snapshot) return null;
    const req = snapshot.requirements.find((r) => r.id === selectedDecisionId);
    if (!req) return null;
    const q = snapshot.questions.find((x) => x.requirement === req.id);
    return {
      id: req.id,
      title: req.title,
      status: req.status,
      question: q
        ? { id: q.id, label: q.label, options: q.options }
        : null,
    };
  }, [selectedDecisionId, snapshot]);

  async function runReview(payload: {
    submission_id?: string;
    clarification?: string;
    label?: string;
  }) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await workflowApi.createReview(project.id, {
        ...payload,
        mode: reviewMode,
      });
      setStagedReview(res);
      setStage("Clarify");
      setNotice("Staged review ready. Inspect changes before clicking Apply.");
    } catch (e) {
      handleErr(e);
    } finally {
      setBusy(false);
    }
  }

  async function applyStagedReview() {
    if (!stagedReview) return;
    setBusy(true);
    setError("");
    try {
      const ver = await workflowApi.applyReview(
        project.id,
        stagedReview.review_id,
      );
      setStagedReview(null);
      setNotice(`Saved version v${ver.version_number}: ${ver.label}`);
      await refresh();
    } catch (e) {
      handleErr(e);
    } finally {
      setBusy(false);
    }
  }

  async function handleExport() {
    setBusy(true);
    try {
      const data = await workflowApi.exportProject(project.id);
      setExportData(data);
      save(
        `${project.name.replace(/\s+/g, "-")}-export`,
        JSON.stringify(data, null, 2),
      );
      setNotice("Project export downloaded.");
    } catch (e) {
      handleErr(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="studio-page" id="workspace">
      <div className="studio-inner">
        {/* Unified Studio Header */}
        <header className="studio-header">
          <div className="studio-header-top">
            <button type="button" className="studio-back" onClick={onBack}>
              <ArrowLeft size={16} /> Back to Dashboard
            </button>
            <div className="studio-header-actions">
              <LanguageSwitcher compact />
              <button
                type="button"
                className="studio-btn studio-btn-ghost"
                onClick={() => setHistoryOpen(true)}
              >
                <Clock size={16} /> {t("history")}
              </button>
              <button
                type="button"
                className="studio-btn"
                disabled={busy}
                onClick={() => void handleExport()}
              >
                <Download size={15} /> Export
              </button>
              <button
                type="button"
                className="studio-btn studio-btn-primary"
                disabled={busy}
                onClick={() => {
                  if (nextAction.kind === "design") {
                    setAlignTrack("visual");
                    setStage("Design & Agreement");
                  } else {
                    setStage(nextAction.stage);
                  }
                }}
              >
                {nextAction.label} <ArrowRight size={15} />
              </button>
            </div>
          </div>

          <div className="studio-header-main">
            <div className="studio-title-block">
              <h2 className="studio-title" dir="auto">
                {project.name}
              </h2>
              <div className="studio-meta-line">
                <span className="studio-meta-item">
                  {project.status} · v{project.current_version_number}
                </span>
                <span className="studio-meta-item">
                  {unresolved.length} detail{unresolved.length === 1 ? "" : "s"} still to be confirmed
                </span>
                {responses.length > 0 && (
                  <span className="studio-meta-item">
                    {responses.length} client response
                    {responses.length === 1 ? "" : "s"}
                  </span>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* 5-Stage Horizontal Studio Navigation */}
        <nav className="studio-nav" aria-label="Project Studio stages">
          {STUDIO_STAGES.map((name) => {
            const label =
              name === "Understand"
                ? t("understand")
                : name === "Clarify"
                  ? t("clarify")
                  : name === "Play My Project"
                    ? t("playProject")
                    : name === "Design & Agreement"
                      ? t("designAgreement")
                      : t("brief");
            return (
              <button
                key={name}
                type="button"
                className="studio-nav-btn"
                aria-current={stage === name ? "page" : undefined}
                onClick={() => setStage(name)}
              >
                {label}
                {name === "Clarify" && responses.length > 0 && (
                  <span className="studio-nav-count">{responses.length}</span>
                )}
              </button>
            );
          })}
        </nav>

      {/* Contextual Next-Action Strip */}
      <div className="studio-next-strip">
        <span>
          <strong>Recommended next step:</strong> {nextAction.description}
        </span>
        {notice && (
          <span role="status" style={{ color: "#1f5c3e", fontWeight: 600 }}>
            {notice}
          </span>
        )}
      </div>

      {error && (
        <div className="studio-banner" role="alert">
          {error}
        </div>
      )}

      {/* STAGE 1 — UNDERSTAND (Full v2 Bento Parity) */}
      {stage === "Understand" && (
        <section aria-label="Understand project">
          {requirements.length > 0 && (
            <div className="kpi-grid" role="group" aria-label="Summary counts">
              {(
                [
                  ["Confirmed", "Confirmed"],
                  ["Unclear", "Needs clarification"],
                  ["Missing", "Missing"],
                  ["Conflicting", "Conflicting"],
                  ["Excluded", "Not included"],
                  ["Suggested", "Suggestions"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className="kpi-tile"
                  aria-pressed={filter === key}
                  onClick={() => setFilter(filter === key ? "All" : key)}
                >
                  <span className={`kpi-label status-${key.toLowerCase()}`}>
                    {label}
                  </span>
                  <span className="kpi-num">{counts[key]}</span>
                </button>
              ))}
            </div>
          )}

          <div className="bento-2">
            <div className="bento-card">
              <div className="bento-card-head">
                <h3 className="bento-card-title">{t("originalWording")}</h3>
              </div>
              <div className="doc-source" dir="auto">
                {snapshot?.source ?? project.original_request}
              </div>
            </div>

            <div className="bento-card">
              <div className="bento-card-head">
                <h3 className="bento-card-title">Important questions to resolve</h3>
              </div>
              {!project.latest_analysis_id ? (
                <button
                  type="button"
                  className="studio-btn studio-btn-primary"
                  disabled={busy}
                  onClick={() => void runReview({ label: "Initial analysis" })}
                >
                  Run initial analysis
                </button>
              ) : (
                <div style={{ display: "grid", gap: 10 }}>
                  {unresolved.slice(0, 5).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className="req-card"
                      data-status={r.status}
                      onClick={() => setSelectedDecisionId(r.id)}
                    >
                      <span className={`status-tag ${statusMeta(r.status).cls}`}>
                        {statusMeta(r.status).label}
                      </span>
                      <span className="doc-row-title">{r.title}</span>
                    </button>
                  ))}
                  {!unresolved.length && (
                    <p style={{ color: "#1f5c3e", margin: 0 }}>
                      All major questions look clear.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {requirements.length > 0 && (
            <div className="bento-card">
              <div className="bento-card-head" style={{ flexWrap: "wrap" }}>
                <h3 className="bento-card-title">
                  {t("allFindings")} ({filteredReqs.length})
                </h3>
                <div className="filter-strip" style={{ margin: 0 }}>
                  {(Object.keys(counts) as (keyof typeof counts)[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      className="filter-chip"
                      aria-pressed={filter === k}
                      onClick={() => setFilter(k)}
                    >
                      {k === "Excluded" ? "Not included" : k === "Suggested" ? "Suggestions" : k} ({counts[k]})
                    </button>
                  ))}
                </div>
              </div>
              <div className="req-card-grid">
                {filteredReqs.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className="req-card"
                    data-status={r.status}
                    aria-selected={selectedDecisionId === r.id}
                    onClick={() => setSelectedDecisionId(r.id)}
                  >
                    <span className={`status-tag ${statusMeta(r.status).cls}`}>
                      {statusMeta(r.status).label}
                    </span>
                    <span className="doc-row-title">{r.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* STAGE 2 — CLARIFY (Questionnaires, Sharing, Responses & Review) */}
      {stage === "Clarify" && (
        <section className="clarify-letter" aria-label="Clarify with client">
          <div className="clarify-chapter" style={{ marginTop: 0, borderTop: 0, paddingTop: 0 }}>
            <h3>What to build · Questionnaires & Sharing</h3>
            {snapshot && (
              <details open={Boolean(linkedQuestion)} style={{ marginBottom: 16 }}>
                <summary>Current clarification questions ({snapshot.questions.length})</summary>
                {snapshot.questions.map((q) => (
                  <p
                    key={q.id}
                    tabIndex={-1}
                    id={"clarification-" + q.id}
                    style={{ margin: "6px 0", padding: "4px 6px" }}
                  >
                    <strong>{q.id}</strong> · {q.label}
                  </p>
                ))}
              </details>
            )}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
              <button
                type="button"
                className="studio-btn studio-btn-primary"
                disabled={busy || !project.latest_analysis_id}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await workflowApi.createQuestionnaire(project.id, {
                      title: `${project.name} questionnaire`,
                    });
                    setNotice("Questionnaire generated from latest analysis.");
                    await refresh();
                  } catch (e) {
                    handleErr(e);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Generate Questionnaire
              </button>
              <select
                aria-label="Questionnaire language"
                value={selectedLang}
                disabled={busy}
                onChange={(e) => {
                  setSelectedLang(e.target.value as LangCode);
                  setTranslatedPreview(null);
                  setTranslationStatus("");
                  setPublishResult(null);
                }}
              >
                <option value="en">English</option>
                <option value="te">Telugu (తెలుగు)</option>
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="mr">Marathi (मराठी)</option>
                <option value="kn">Kannada (ಕನ್ನಡ)</option>
              </select>
            </div>

            {questionnaires.map((q) => (
              <div className="clarify-q-row" key={q.id}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                  <div>
                    <strong>{q.title}</strong>
                    <span style={{ fontSize: "0.875rem", color: "#6b4136" }}>
                      {" "}· {q.status} · Rev {q.current_revision_number} · {q.draft.length} questions
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="studio-btn"
                      disabled={busy}
                      onClick={async () => {
                        try {
                          setBusy(true);
                          setError("");
                          const t = await workflowApi.translateQuestionnaire(
                            project.id,
                            q.id,
                            selectedLang,
                          );
                          setTranslatedPreview(t.questions);
                          setTranslationStatus(t.translation_status ?? "");
                          setNotice(`Translated preview loaded (${selectedLang}).`);
                        } catch (e) {
                          handleErr(e);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Translate ({selectedLang})
                    </button>
                    <button
                      type="button"
                      className="studio-btn studio-btn-primary"
                      disabled={busy}
                      onClick={async () => {
                        try {
                          setBusy(true);
                          setError("");
                          const pub = await workflowApi.publishQuestionnaire(
                            project.id,
                            q.id,
                            {
                              updated_at: q.updated_at,
                              hours: 72,
                              language: selectedLang,
                            },
                          );
                          setPublishResult({ ...pub, link_id: pub.link.id });
                          setNotice("Secure link published (shown once).");
                          await refresh();
                        } catch (e) {
                          handleErr(e);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      <Share2 size={14} /> Publish link
                    </button>
                  </div>
                </div>
                {q.links?.map((l) => (
                  <div
                    key={l.id}
                    style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 8, fontSize: "0.875rem" }}
                  >
                    <span>
                      Link {l.status} · Expires {new Date(l.expires_at).toLocaleString()}
                    </span>
                    {l.status === "Pending" && (
                      <button
                        type="button"
                        className="studio-btn studio-btn-ghost"
                        onClick={async () => {
                          await workflowApi.revokeLink(project.id, l.id);
                          setNotice("Link revoked.");
                          await refresh();
                        }}
                      >
                        <Trash2 size={13} /> Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ))}

            {publishResult && (
              <div className="studio-banner studio-banner-ok" style={{ marginTop: 16 }}>
                <strong>Shareable link (shown once)</strong>
                <div style={{ wordBreak: "break-all", margin: "6px 0" }}>
                  <code>{publishResult.url}</code>
                </div>
                {publishResult.local_only && (
                  <p style={{ fontSize: "0.85rem", margin: "4px 0" }}>
                    Localhost link works only on this device.
                  </p>
                )}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
                  <button
                    type="button"
                    className="studio-btn"
                    onClick={() => void copy(publishResult.url, setNotice)}
                  >
                    Copy Link
                  </button>
                  <a
                    className="studio-btn"
                    href={publishResult.compose.whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    WhatsApp
                  </a>
                  <a
                    className="studio-btn"
                    href={publishResult.compose.gmail}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Gmail
                  </a>
                  <a className="studio-btn" href={publishResult.compose.email}>
                    Email
                  </a>
                </div>
              </div>
            )}

            {translatedPreview && (
              <details open style={{ marginTop: 16 }}>
                <summary>Translated questions preview ({selectedLang})</summary>
                {(translationStatus === "machine_translated_unverified" ||
                  (!translationStatus && selectedLang !== "en")) && (
                  <p style={{ color: "#6b4136" }}>
                    Machine translation · review against the original before sharing.
                  </p>
                )}
                <ol>
                  {translatedPreview.map((tq) => (
                    <li key={tq.id} style={{ marginBottom: 10 }}>
                      <div style={{ fontSize: "0.8rem", color: "#6b4136" }}>{tq.group}</div>
                      <strong>{tq.label}</strong>
                      <p style={{ margin: "2px 0" }}>{tq.why_it_matters}</p>
                      {tq.options.map((o) => (
                        <div key={o.value} style={{ fontSize: "0.9rem" }}>• {o.label}</div>
                      ))}
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </div>

          {isVisual && (
            <div className="clarify-chapter">
              <h3>How it should look</h3>
              <p style={{ color: "#5b382f" }}>
                Offer curated complete website references to your client so they can point
                to what feels right.
              </p>
              <button
                type="button"
                className="studio-btn"
                onClick={() => {
                  setAlignTrack("visual");
                  setStage("Design & Agreement");
                }}
              >
                Open Design Alignment Studio <ArrowRight size={15} />
              </button>
            </div>
          )}

          {/* Client responses & Review Updated Details */}
          <div className="clarify-chapter">
            <h3>Client responses & reanalysis</h3>
            {!responses.length && (
              <p style={{ color: "#5b382f" }}>No client submissions yet.</p>
            )}
            {responses.map((s) => (
              <div
                key={s.id}
                className="clarify-q-row"
                style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}
              >
                <div>
                  <strong>{s.review_status}</strong> · {s.answer_language} ·{" "}
                  {new Date(s.submitted_at).toLocaleString()}
                </div>
                <button
                  type="button"
                  className="studio-btn studio-btn-primary"
                  disabled={busy}
                  onClick={() =>
                    void runReview({
                      submission_id: s.id,
                      label: "Client clarifications",
                    })
                  }
                >
                  Review Updated Details
                </button>
              </div>
            ))}

            <div style={{ marginTop: 18, display: "grid", gap: 10 }}>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <select
                  aria-label="Analysis mode"
                  value={reviewMode}
                  onChange={(e) =>
                    setReviewMode(e.target.value as "gemini" | "rules")
                  }
                >
                  <option value="gemini">AI analysis</option>
                  <option value="rules">Rules only</option>
                </select>
                <button
                  type="button"
                  className="studio-btn"
                  disabled={busy}
                  onClick={() =>
                    void runReview({ label: "Original request review" })
                  }
                >
                  Review original request
                </button>
              </div>
              <textarea
                rows={3}
                value={clarificationText}
                onChange={(e) => setClarificationText(e.target.value)}
                placeholder="Add scope change or client clarification to stage a new review…"
              />
              <button
                type="button"
                className="studio-btn studio-btn-primary"
                style={{ justifySelf: "start" }}
                disabled={busy || !clarificationText.trim()}
                onClick={() =>
                  void runReview({
                    clarification: clarificationText.trim(),
                    label: "Scope change",
                  })
                }
              >
                Stage clarification review
              </button>
            </div>

            {stagedReview && (
              <div className="studio-banner studio-banner-ok" style={{ marginTop: 18 }}>
                <strong>
                  Staged preview: {stagedReview.label || "Review ready"}
                </strong>
                <p style={{ margin: "6px 0" }}>
                  {Array.isArray(stagedReview.changes)
                    ? `${stagedReview.changes.length} change(s) detected.`
                    : "Ready to apply as a new version."}
                </p>
                {stagedReview.changes && stagedReview.changes.length > 0 && (
                  <ul style={{ margin: "6px 0 12px 18px" }}>
                    {stagedReview.changes.map((c) => (
                      <li key={c.id}>
                        <strong>{c.after?.title ?? c.before?.title ?? c.id}:</strong>{" "}
                        {c.impact}
                      </li>
                    ))}
                  </ul>
                )}
                <button
                  type="button"
                  className="studio-btn studio-btn-primary"
                  disabled={busy}
                  onClick={() => void applyStagedReview()}
                >
                  Apply & Save Version
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* STAGE 3 — PLAY MY PROJECT */}
      {stage === "Play My Project" &&
        (project.latest_analysis_id ? (
          <Walkthrough
            key={`${project.id}:${project.current_version_number}`}
            project={project}
            onInspectDecision={(id) => setSelectedDecisionId(id)}
            clarify={(id) => {
              setLinkedQuestion(id);
              setStage("Clarify");
              setNotice("Highlighted " + id + " from the current version.");
            }}
          />
        ) : (
          <p>Apply the initial review in Understand to enable playback.</p>
        ))}

      {/* STAGE 4 — DESIGN & AGREEMENT (Functional + Visual Tracks) */}
      {stage === "Design & Agreement" && (
        <section aria-label="Align expectations">
          <div className="align-tracks">
            <button
              type="button"
              className="align-track-btn"
              aria-pressed={alignTrack === "functional"}
              onClick={() => setAlignTrack("functional")}
            >
              <strong>What to build</strong>
              <span>Independent interpretations, conflicts & mutual approvals</span>
            </button>
            <button
              type="button"
              className="align-track-btn"
              aria-pressed={alignTrack === "visual"}
              onClick={() => setAlignTrack("visual")}
            >
              <strong>How it should look</strong>
              <span>
                {isVisual
                  ? `Design Alignment Studio · ${formatDesignStatus(designState?.status)}`
                  : "Optional for nonvisual projects"}
              </span>
            </button>
          </div>

          {alignTrack === "functional" && (
            <div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
                <button
                  type="button"
                  className="studio-btn studio-btn-primary"
                  disabled={busy}
                  onClick={async () => {
                    try {
                      setBusy(true);
                      await workflowApi.inviteAlignment(project.id);
                      setNotice("Alignment invitation email sent to client.");
                    } catch (e) {
                      handleErr(e);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Invite client
                </button>
                <button
                  type="button"
                  className="studio-btn"
                  disabled={busy}
                  onClick={async () => {
                    try {
                      setApprovals(await workflowApi.getApprovals(project.id));
                    } catch (e) {
                      handleErr(e);
                    }
                  }}
                >
                  Load approvals
                </button>
                <button
                  type="button"
                  className="studio-btn"
                  disabled={busy}
                  onClick={async () => {
                    try {
                      const snap = await workflowApi.snapshotAgreements(project.id);
                      setNotice(
                        `Agreement snapshot saved as v${snap.version_number}.`,
                      );
                      await refresh();
                    } catch (e) {
                      handleErr(e);
                    }
                  }}
                >
                  Snapshot agreements
                </button>
              </div>
              {alignVersion && snapshot ? (
                <>
                  <label style={{ display: "grid", gap: 6, maxWidth: 460, marginBottom: 18, fontWeight: 600 }}>
                    Choose a decision to align
                    <select
                      value={alignDecision}
                      onChange={(e) => setAlignDecision(e.target.value)}
                      style={{ minHeight: 44 }}
                    >
                      <option value="">Choose a requirement…</option>
                      {snapshot.requirements.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.title} ({statusMeta(f.status).label})
                        </option>
                      ))}
                    </select>
                  </label>
                  {alignDecision && (
                    <DecisionReview
                      key={alignVersion + alignDecision}
                      version={alignVersion}
                      decision={alignDecision}
                      pid={project.id}
                    />
                  )}
                </>
              ) : (
                <p style={{ color: "#5b382f" }}>
                  Apply an initial analysis first to align specific decisions.
                </p>
              )}
              {approvals && (
                <details style={{ marginTop: 18 }}>
                  <summary>
                    Approval history ({approvals.history.length} records ·{" "}
                    {approvals.proposals.length} proposals)
                  </summary>
                  <pre>{JSON.stringify(approvals, null, 2)}</pre>
                </details>
              )}
            </div>
          )}

          {alignTrack === "visual" && (
            <div style={{ display: "grid", gap: 28 }}>
              <DesignGallery
                mode="freelancer"
                source={project.original_request}
                domain={project.description}
                selectedPicks={designPicks}
                onChangePicks={setDesignPicks}
                preferences={designPrefs}
                onChangePreferences={setDesignPrefs}
                designState={designState}
                backendAvailable={designBackendReady}
                busy={busy}
                onSkip={async () => {
                  setBusy(true);
                  try {
                    const ds = await workflowApi.designAction(project.id, {
                      action: "skip",
                      version: project.current_version_number,
                    });
                    setDesignState(ds);
                    setNotice("Marked as nonvisual project.");
                  } catch (e) {
                    handleErr(e);
                  } finally {
                    setBusy(false);
                  }
                }}
                onOffer={async (refs) => {
                  const linkId = publishResult?.link_id;
                  if (!linkId) {
                    setError(
                      "Publish a questionnaire link in Clarify first, then offer these references.",
                    );
                    return;
                  }
                  setBusy(true);
                  try {
                    const ds = await workflowApi.designAction(project.id, {
                      action: "offer",
                      version: project.current_version_number,
                      link_id: linkId,
                      references: refs,
                    });
                    setDesignState(ds);
                    setNotice("Visual references attached to your questionnaire offer.");
                  } catch (e) {
                    handleErr(e);
                  } finally {
                    setBusy(false);
                  }
                }}
              />
              {designBackendReady && (
                <DesignGallery
                  mode="review"
                  selectedPicks={designPicks}
                  onChangePicks={setDesignPicks}
                  designState={designState}
                  backendAvailable={designBackendReady}
                  busy={busy}
                  onPropose={async (direction, refs, feasibility) => {
                    setBusy(true);
                    try {
                      const ds = await workflowApi.designAction(project.id, {
                        action: "propose",
                        version: project.current_version_number,
                        revision: designState?.revision ?? 0,
                        direction,
                        references: refs,
                        feasibility,
                      });
                      setDesignState(ds);
                      setNotice("Visual direction proposal saved.");
                    } catch (e) {
                      handleErr(e);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  onVote={async (action, reason) => {
                    setBusy(true);
                    try {
                      const ds =
                        action === "approve"
                          ? await workflowApi.designAction(project.id, {
                              action: "approve",
                              version: project.current_version_number,
                              revision: designState?.revision ?? 1,
                            })
                          : await workflowApi.designAction(project.id, {
                              action: "reject",
                              version: project.current_version_number,
                              revision: designState?.revision ?? 1,
                              reason: reason || "Changes requested",
                            });
                      setDesignState(ds);
                      setNotice(
                        action === "approve"
                          ? "Visual approval recorded."
                          : "Changes requested.",
                      );
                    } catch (e) {
                      handleErr(e);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  onInviteApproval={async (recipient) => {
                    setBusy(true);
                    try {
                      await workflowApi.inviteDesign(project.id, {
                        version: project.current_version_number,
                        revision: designState?.revision ?? 1,
                        recipient,
                      });
                      setNotice("Visual approval link emailed to client.");
                    } catch (e) {
                      handleErr(e);
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
              )}
            </div>
          )}
        </section>
      )}

      {/* STAGE 5 — BRIEF (Printable Document + Resources + Traceability) */}
      {stage === "Brief" && (
        <section aria-label="Project brief">
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }} className="no-print">
            <button
              type="button"
              className="studio-btn studio-btn-primary"
              disabled={busy}
              onClick={() => void handleExport()}
            >
              <Download size={15} /> Export JSON
            </button>
            <button
              type="button"
              className="studio-btn"
              onClick={() => window.print()}
            >
              <Printer size={15} /> Print / Save PDF
            </button>
            {project.latest_analysis_id && (
              <button
                type="button"
                className="studio-btn"
                onClick={async () => {
                  try {
                    setExportData(await workflowApi.exportProject(project.id));
                  } catch (e) {
                    handleErr(e);
                  }
                }}
              >
                Load traceability
              </button>
            )}
          </div>

          <article className="brief-doc">
            <p className="studio-eyebrow">
              {project.name} · Version {project.current_version_number}
            </p>
            <h2>Editable project brief</h2>

            <form
              onSubmit={async (e: FormEvent) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await workflowApi.saveBrief(project.id, {
                    summary: briefSummary,
                    acceptance: briefAcceptance
                      .split("\n")
                      .map((s) => s.trim())
                      .filter(Boolean),
                    constraints: [],
                    client_responsibilities: [],
                    freelancer_responsibilities: [],
                  });
                  setNotice("Brief saved.");
                } catch (err) {
                  handleErr(err);
                } finally {
                  setBusy(false);
                }
              }}
              style={{ display: "grid", gap: 14 }}
            >
              <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
                Summary
                <textarea
                  rows={4}
                  value={briefSummary}
                  onChange={(e) => setBriefSummary(e.target.value)}
                  placeholder="Write or refine the project brief summary…"
                />
              </label>
              <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
                Suggested acceptance criteria (one per line · separate from agreed scope)
                <textarea
                  rows={3}
                  value={briefAcceptance}
                  onChange={(e) => setBriefAcceptance(e.target.value)}
                  placeholder="e.g. Menu and prices visible on mobile"
                />
              </label>
              <button
                type="submit"
                className="studio-btn studio-btn-primary no-print"
                style={{ justifySelf: "start" }}
                disabled={busy}
              >
                Save Brief
              </button>
            </form>

            {designState?.status === "agreed" &&
              designState.proposal && (
                <div className="brief-doc-section">
                  <h3>Approved visual direction</h3>
                  <p>{designState.proposal.direction}</p>
                  <div className="ds-gallery" style={{ marginTop: 10 }}>
                    {designState.proposal.references.map((pick) => {
                      const ref = findReference(pick.id);
                      if (!ref) return null;
                      return (
                        <div key={pick.id} className="ds-card">
                          <ReferencePreview reference={ref} size="thumb" />
                          <div className="ds-card-body">
                            <strong>{ref.name}</strong>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            <div className="brief-doc-section no-print">
              <h3>Resources & assets</h3>
              <form
                style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  try {
                    await workflowApi.saveResource(project.id, {
                      name: String(fd.get("name") ?? "").trim(),
                      owner_role: String(fd.get("owner_role") ?? "client") as
                        | "client"
                        | "freelancer",
                      is_required: fd.get("is_required") === "on",
                      is_received: fd.get("is_received") === "on",
                      notes: String(fd.get("notes") ?? ""),
                    });
                    e.currentTarget.reset();
                    setNotice("Resource saved.");
                  } catch (err) {
                    handleErr(err);
                  }
                }}
              >
                <input name="name" placeholder="Asset name (e.g. Logo)" required />
                <select name="owner_role" defaultValue="client">
                  <option value="client">Client</option>
                  <option value="freelancer">Freelancer</option>
                </select>
                <label>
                  <input name="is_required" type="checkbox" defaultChecked /> Required
                </label>
                <label>
                  <input name="is_received" type="checkbox" /> Received
                </label>
                <input name="notes" placeholder="Notes" />
                <button type="submit" className="studio-btn" disabled={busy}>
                  Save resource
                </button>
              </form>
            </div>

            {exportData?.version === project.current_version_number && (
              <div className="brief-doc-section">
                <TraceRows data={exportData} />
              </div>
            )}
          </article>
        </section>
      )}

      {/* Shared Decision Panel */}
      <DecisionPanel
        item={decisionPanelItem}
        onClose={() => setSelectedDecisionId(null)}
        onOpenQuestion={(qid) => {
          setLinkedQuestion(qid);
          setStage("Clarify");
        }}
        onOpenAlign={(reqId) => {
          setAlignDecision(reqId);
          setAlignTrack("functional");
          setStage("Design & Agreement");
        }}
      />

      {/* Secondary History Drawer */}
      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        activity={activity}
        versions={versions}
        onCompare={(b, a) => workflowApi.compareVersions(project.id, b, a)}
      />
      </div>
    </section>
  );
}
