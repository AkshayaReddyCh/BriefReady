import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  CircleDashed,
  MinusCircle,
  Sparkles,
  Printer,
  Copy as CopyIcon,
  MessageSquare,
  Check,
  ShieldAlert,
} from "lucide-react";
import { type LiveAnalysis, type Question } from "@/services/analysis";
import {
  workflowApi,
  WorkflowApiError,
  type ActivityRow,
  type DesignPreferences,
  type DesignRefPick,
  type DesignState,
  type ProjectExport,
  type ProjectRow,
  type QuestionnaireRow,
  type VersionSummary,
} from "@/services/workflow";
import Evidence from "../evidence/Evidence";
import Questionnaire from "../questionnaire/Questionnaire";
import type { LanguageCode } from "../questionnaire/Answers";
import { Walkthrough } from "../projects/Walkthrough";
import { TraceRows } from "../projects/DecisionReview";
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
import { LanguageSwitcher, useI18n } from "@/i18n/I18nContext";
import { authRequest } from "@/services/auth";
import { getCookie } from "@/services/workflow";
import { copy } from "@/utils/output";
import "../studio/studio.css";

function shortProjectTitle(
  domain?: string,
  interpretation?: string,
  requirements?: LiveAnalysis["requirements"],
): string {
  const projReq = requirements?.find((r) => r.id === "r_project");
  if (projReq?.title && projReq.title.trim().length >= 4 && projReq.title.length <= 48) {
    return projReq.title.trim();
  }
  if (
    domain &&
    domain.trim() &&
    !["website", "application", "general", "project"].includes(domain.trim().toLowerCase()) &&
    domain.trim().length <= 48
  ) {
    return domain.trim().replace(/\b\w/g, (c) => c.toUpperCase());
  }
  const text = (interpretation ?? "Untitled Project").trim();
  const firstClause = text.split(/[.,;:\n]/)[0] ?? text;
  return firstClause.length > 54 ? firstClause.slice(0, 52) + "…" : firstClause;
}

function statusIcon(status: string) {
  switch (status) {
    case "Confirmed":
      return <CheckCircle2 size={16} />;
    case "Contradictory":
      return <AlertTriangle size={16} />;
    case "Ambiguous":
    case "Requires client clarification":
    case "Client clarification":
      return <HelpCircle size={16} />;
    case "Missing":
      return <CircleDashed size={16} />;
    case "Excluded":
      return <MinusCircle size={16} />;
    case "Optional":
      return <Sparkles size={16} />;
    default:
      return null;
  }
}

export default function LiveProject({
  data,
  account = null,
  back,
}: {
  data: LiveAnalysis;
  account?: { id: string; email: string } | null;
  back: () => void;
}) {
  const { t } = useI18n();
  const [stage, setStage] = useState<StudioStage>("Understand");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedDecisionId, setSelectedDecisionId] = useState<string | null>(null);
  const [filter, setFilter] = useState("All");
  const [focusQuestion, setFocusQuestion] = useState("");
  const [questions, setQuestions] = useState<Question[]>(data.questions);
  const [qOpen, setQOpen] = useState(false);

  const [project, setProject] = useState<ProjectRow>();
  const [guestConflict, setGuestConflict] = useState<ProjectRow | null>(null);
  const [trace, setTrace] = useState<ProjectExport>();
  const [versions, setVersions] = useState<VersionSummary[]>([]);
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");

  const [alignTrack, setAlignTrack] = useState<"functional" | "visual">("functional");
  const [designPicks, setDesignPicks] = useState<DesignRefPick[]>([]);
  const [designPrefs, setDesignPrefs] = useState<DesignPreferences>({
    choice: "undecided",
    references: [],
  });
  const [designState, setDesignState] = useState<DesignState | null>(null);
  const [designBackendReady, setDesignBackendReady] = useState<boolean | undefined>(undefined);

  const [briefText, setBriefText] = useState(data.brief);
  const [deliverables, setDeliverables] = useState(
    data.deliverables.map((label) => ({ label, done: false })),
  );

  const displayTitle = shortProjectTitle(data.domain, data.interpretation, data.requirements);
  const isVisual = isLikelyVisualProject(data.source, data.domain, designState?.status);

  // Registered users ALWAYS use authenticated endpoints; guests handle existing-project conflicts gracefully!
  async function ensureProject(override?: ProjectRow): Promise<ProjectRow> {
    if (override) {
      setProject(override);
      setGuestConflict(null);
      return override;
    }
    if (project) return project;
    let proj: ProjectRow;
    if (account) {
      proj = await workflowApi.createUnassignedProject({
        name: displayTitle,
        original_request: data.source,
      });
    } else {
      const existing = await workflowApi.getGuestProject();
      if (existing && existing.original_request !== data.source) {
        setGuestConflict(existing);
        throw Error(
          `Your previous temporary project (“${existing.name}”) is still saved in this browser. Choose below to continue it or keep working on this draft.`,
        );
      }
      proj =
        existing ??
        (await workflowApi.createGuestProject({
          name: displayTitle,
          original_request: data.source,
        }));
    }
    const fresh = await workflowApi.getProject(proj.id);
    if (!fresh.latest_analysis_id) {
      const review = await workflowApi.createReview(proj.id, {
        label: "Initial analysis",
        mode: "rules",
      });
      await workflowApi.applyReview(proj.id, review.review_id);
    }
    const saved = fresh.latest_analysis_id
      ? fresh
      : await workflowApi.getProject(proj.id);
    setProject(saved);
    setGuestConflict(null);
    try {
      const ds = await workflowApi.getDesignState(saved.id);
      setDesignState(ds);
      setDesignBackendReady(true);
    } catch (e) {
      if (e instanceof WorkflowApiError && (e.status === 404 || e.status === 503)) {
        setDesignBackendReady(false);
      }
    }
    return saved;
  }

  async function startFreshGuestProject() {
    setLoading(true);
    setFailure("");
    try {
      const csrf = getCookie("briefready_guest_csrf");
      await authRequest("guest", {
        method: "DELETE",
        headers: csrf ? { "X-CSRF-Token": csrf } : {},
      }).catch(() => undefined);
      await authRequest("guest", { method: "POST" });
      const created = await workflowApi.createGuestProject({
        name: displayTitle,
        original_request: data.source,
      });
      const review = await workflowApi.createReview(created.id, {
        label: "Initial analysis",
        mode: "rules",
      });
      await workflowApi.applyReview(created.id, review.review_id);
      const saved = await workflowApi.getProject(created.id);
      setGuestConflict(null);
      setProject(saved);
      setNotice("Started a fresh temporary session and saved this project.");
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function publishQuestionnaire(qs: Question[], language: LanguageCode): Promise<string> {
    const savedProject = await ensureProject();
    const canonicalQuestions: QuestionnaireRow["draft"] = qs.map((q) => ({
      id: q.id,
      requirement: q.requirement ?? q.id.replace(/^q_/, "r_"),
      label: q.label,
      type: q.type,
      options: q.options,
      required: q.required,
      priority: q.priority,
      category: q.category,
      tier: q.tier,
      group: q.group,
      why_it_matters: q.why_it_matters,
      allow_other: q.allow_other,
      allow_unsure: q.allow_unsure,
      when: q.when ?? null,
    }));
    const saved = await workflowApi.createQuestionnaire(savedProject.id, {
      title: "Client questionnaire",
      questions: canonicalQuestions,
    });
    const published = await workflowApi.publishQuestionnaire(savedProject.id, saved.id, {
      updated_at: saved.updated_at,
      hours: 72,
      language,
    });
    return published.url;
  }

  async function previewTranslate(qs: Question[], lang: LanguageCode) {
    if (account) {
      return workflowApi.previewAccount(displayTitle, qs, lang);
    }
    return workflowApi.previewGuest(qs, lang);
  }

  useEffect(() => {
    document.getElementById("studioTitle")?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
    void workflowApi
      .listDesignReferences()
      .then((res) => setDesignBackendReady(res.references.length > 0))
      .catch(() => setDesignBackendReady(false));
  }, []);

  useEffect(() => {
    if (!project || !historyOpen) return;
    void Promise.allSettled([
      workflowApi.listVersions(project.id),
      workflowApi.getProjectActivity(project.id),
    ]).then(([v, a]) => {
      if (v.status === "fulfilled") setVersions(v.value);
      if (a.status === "fulfilled") setActivity(a.value);
    });
  }, [project, historyOpen]);

  const prioritized = useMemo(
    () =>
      [...data.requirements].sort(
        (a, b) =>
          Number(b.blocking) - Number(a.blocking) ||
          Number(b.status === "Contradictory") - Number(a.status === "Contradictory") ||
          Number(b.priority === "High") - Number(a.priority === "High"),
      ),
    [data.requirements],
  );

  const unresolved = useMemo(
    () => prioritized.filter((r) => !["Confirmed", "Excluded", "Optional"].includes(r.status)),
    [prioritized],
  );

  const counts = useMemo(() => {
    const c = {
      All: data.requirements.length,
      Confirmed: 0,
      Unclear: 0,
      Conflicting: 0,
      Missing: 0,
      Excluded: 0,
      Suggested: 0,
    };
    for (const r of data.requirements) {
      const label = statusMeta(r.status).label;
      if (label in c) c[label as keyof typeof c]++;
    }
    return c;
  }, [data.requirements]);

  const groupedQuestions = useMemo(() => {
    const groups = new Map<string, Question[]>();
    for (const q of questions) {
      const key = q.group || q.category || "General details";
      groups.set(key, [...(groups.get(key) ?? []), q]);
    }
    return Array.from(groups.entries());
  }, [questions]);

  const filteredRows = prioritized.filter(
    (r) => filter === "All" || statusMeta(r.status).label === filter,
  );

  const nextAction = getNextAction({
    hasAnalysis: true,
    blockingCount: data.metrics.blocking,
    contradictionCount: data.requirements.filter((r) => r.status === "Contradictory").length,
    questionCount: questions.length,
    isVisualProject: isVisual,
    designStatus: designState?.status ?? null,
  });

  const decisionPanelItem: DecisionPanelItem | null = useMemo(() => {
    if (!selectedDecisionId) return null;
    const req = data.requirements.find((r) => r.id === selectedDecisionId);
    if (!req) return null;
    const linkedQ = questions.find((q) => q.requirement === req.id);
    const deps = req.related
      .map((id) => data.requirements.find((r) => r.id === id))
      .filter((x): x is NonNullable<typeof x> => !!x)
      .map((d) => ({ id: d.id, title: d.title, status: d.status }));
    return {
      id: req.id,
      title: req.title,
      status: req.status,
      priority: req.priority,
      blocking: req.blocking,
      interpretation: req.interpretation,
      whyItMatters: req.impact,
      consequences: req.consequences,
      evidence: req.evidence,
      dependencies: deps,
      question: linkedQ
        ? {
            id: linkedQ.id,
            label: linkedQ.label,
            options: linkedQ.options,
            whyItMatters: linkedQ.why_it_matters,
          }
        : null,
      answer: req.answer,
    };
  }, [selectedDecisionId, data.requirements, questions]);

  function runNextAction() {
    if (nextAction.kind === "review_questions") {
      setStage("Clarify");
      setQOpen(true);
    } else if (nextAction.kind === "design") {
      setAlignTrack("visual");
      setStage("Design & Agreement");
    } else {
      setStage(nextAction.stage);
    }
  }

  return (
    <div className="studio-page" id="workspace">
      <div className="studio-inner">
        {/* Clean Project Header */}
        <header className="studio-header">
          <div className="studio-header-top">
            <button type="button" className="studio-back" onClick={back}>
              <ArrowLeft size={16} /> {t("editRequest")}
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
              {!project && (
                <button
                  type="button"
                  className="studio-btn"
                  disabled={loading}
                  onClick={async () => {
                    setLoading(true);
                    setFailure("");
                    try {
                      await ensureProject();
                      setNotice(
                        account
                          ? "Project saved to your account."
                          : "Project saved temporarily in this browser.",
                      );
                    } catch (e) {
                      setFailure((e as Error).message);
                    } finally {
                      setLoading(false);
                    }
                  }}
                >
                  {loading ? "Saving…" : t("saveProject")}
                </button>
              )}
              <button
                type="button"
                className="studio-btn"
                onClick={() => setQOpen(true)}
                disabled={!questions.length}
              >
                <MessageSquare size={15} /> {t("shareWithClient")}
              </button>
              <button
                type="button"
                className="studio-btn studio-btn-primary"
                onClick={runNextAction}
              >
                {nextAction.label} <ArrowRight size={15} />
              </button>
            </div>
          </div>

          <div className="studio-header-main">
            <div className="studio-title-block">
              <h2 className="studio-title" tabIndex={-1} id="studioTitle" dir="auto">
                {displayTitle}
              </h2>
              <div className="studio-meta-line">
                {project && (
                  <span className="studio-meta-item">
                    <Check size={15} /> {t("saved")}
                  </span>
                )}
                <span className="studio-meta-item">
                  {data.metrics.blocking} important question{data.metrics.blocking === 1 ? "" : "s"} to resolve
                </span>
                <span className="studio-meta-item">
                  {unresolved.length} detail{unresolved.length === 1 ? "" : "s"} still to be confirmed
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* 5-Stage Horizontal Navigation */}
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
                {name === "Clarify" && questions.length > 0 && (
                  <span className="studio-nav-count">{questions.length}</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Guest Existing-Project Conflict Resolution Banner */}
        {guestConflict && (
          <div className="bento-card" style={{ marginBottom: 20, borderLeft: "4px solid var(--rust)" }} role="alert">
            <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <ShieldAlert size={22} color="#913d25" style={{ flexShrink: 0, marginTop: 2 }} />
              <div style={{ flex: 1 }}>
                <strong style={{ fontSize: "1.05rem" }}>
                  You already have a saved temporary project
                </strong>
                <p style={{ margin: "6px 0 12px", color: "#4d2e26" }}>
                  “{guestConflict.name}” is currently linked to this browser. Your new draft is
                  safe in this tab. Sign in to save multiple projects permanently, or continue
                  with the previous project.
                </p>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="studio-btn studio-btn-primary"
                    onClick={() => void ensureProject(guestConflict)}
                  >
                    Continue “{guestConflict.name}”
                  </button>
                  <button
                    type="button"
                    className="studio-btn"
                    disabled={loading}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Starting a fresh session will disconnect this browser from “${guestConflict.name}” and its share links. Continue?`,
                        )
                      ) {
                        void startFreshGuestProject();
                      }
                    }}
                  >
                    Start fresh session &amp; save this project
                  </button>
                  <button
                    type="button"
                    className="studio-btn studio-btn-ghost"
                    onClick={() => setGuestConflict(null)}
                  >
                    Keep viewing draft
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {failure && !guestConflict && (
          <div className="studio-banner" role="alert">
            {failure}
          </div>
        )}

        {notice && (
          <div className="studio-banner studio-banner-ok" role="status">
            {notice}
          </div>
        )}

        {/* STAGE 1 — UNDERSTAND (Visual Bento Dashboard) */}
        {stage === "Understand" && (
          <section aria-label="Understand project">
            {/* 6 Interactive Visual Summary Tiles */}
            <div className="kpi-grid" role="group" aria-label="Summary counts">
              {(
                [
                  ["Confirmed", "Confirmed", <CheckCircle2 size={16} />],
                  ["Unclear", "Needs clarification", <HelpCircle size={16} />],
                  ["Missing", "Missing", <CircleDashed size={16} />],
                  ["Conflicting", "Conflicting", <AlertTriangle size={16} />],
                  ["Excluded", "Not included", <MinusCircle size={16} />],
                  ["Suggested", "Suggestions", <Sparkles size={16} />],
                ] as const
              ).map(([key, label, icon]) => (
                <button
                  key={key}
                  type="button"
                  className="kpi-tile"
                  aria-pressed={filter === key}
                  onClick={() => setFilter(filter === key ? "All" : key)}
                >
                  <span className={`kpi-label status-${key.toLowerCase()}`}>
                    {icon} {label}
                  </span>
                  <span className="kpi-num">{counts[key]}</span>
                </button>
              ))}
            </div>

            {/* 2-Column Visual Bento: Original Request + Important Questions */}
            <div className="bento-2">
              <div className="bento-card">
                <div className="bento-card-head">
                  <h3 className="bento-card-title">{t("originalWording")}</h3>
                </div>
                <p style={{ margin: "0 0 12px", color: "#4d2e26" }} dir="auto">
                  {data.interpretation}
                </p>
                <div className="doc-source">
                  <Evidence
                    source={data.source}
                    findings={data.requirements}
                    selected={selectedDecisionId ?? ""}
                    choose={(id) => setSelectedDecisionId(id)}
                  />
                </div>
              </div>

              <div className="bento-card">
                <div className="bento-card-head">
                  <h3 className="bento-card-title">Important questions to resolve</h3>
                  <button
                    type="button"
                    className="studio-btn"
                    style={{ minHeight: 38, padding: "0 14px" }}
                    onClick={() => setStage("Clarify")}
                  >
                    See all {questions.length}
                  </button>
                </div>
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
                        {statusIcon(r.status)} {statusMeta(r.status).label}
                      </span>
                      <span className="doc-row-title">{r.title}</span>
                      <span className="doc-row-sub">
                        {r.suggestion || r.impact || r.interpretation}
                      </span>
                    </button>
                  ))}
                  {!unresolved.length && (
                    <p style={{ color: "#1f5c3e", margin: 0 }}>
                      All major questions look clear.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Filterable Structured Requirement Cards */}
            <div className="bento-card">
              <div className="bento-card-head" style={{ flexWrap: "wrap" }}>
                <h3 className="bento-card-title">
                  {t("allFindings")} ({filteredRows.length})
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
                {filteredRows.map((r) => {
                  const meta = statusMeta(r.status);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      className="req-card"
                      data-status={r.status}
                      aria-selected={selectedDecisionId === r.id}
                      onClick={() => setSelectedDecisionId(r.id)}
                    >
                      <span className={`status-tag ${meta.cls}`}>
                        {statusIcon(r.status)} {meta.label}
                      </span>
                      <span className="doc-row-title">{r.title}</span>
                      <span className="doc-row-sub" dir="auto">
                        {r.interpretation}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* STAGE 2 — CLARIFY (Visual Category Cards) */}
        {stage === "Clarify" && (
          <section aria-label="Clarify with client">
            <div className="bento-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20, flexWrap: "wrap", marginBottom: 22 }}>
              <div>
                <h3 className="bento-card-title" style={{ fontSize: 28 }}>
                  Prepare your client questionnaire
                </h3>
                <p style={{ margin: "6px 0 0", color: "#543229" }}>
                  Edit, reorder or translate into any of 5 languages, then share a secure link.
                </p>
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="studio-btn studio-btn-primary"
                  onClick={() => setQOpen(true)}
                >
                  Edit, Preview &amp; Share
                </button>
                {isVisual && (
                  <button
                    type="button"
                    className="studio-btn"
                    onClick={() => {
                      setAlignTrack("visual");
                      setStage("Design & Agreement");
                    }}
                  >
                    Choose website designs
                  </button>
                )}
              </div>
            </div>

            <div className="q-group-grid">
              {groupedQuestions.map(([groupName, items]) => (
                <div key={groupName} className="q-card">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <h4 style={{ font: "600 21px/1.2 var(--serif)", margin: 0 }}>{groupName}</h4>
                    <span className="q-opt-chip">{items.length} question{items.length === 1 ? "" : "s"}</span>
                  </div>
                  {items.map((q) => (
                    <div key={q.id} style={{ paddingTop: 10, borderTop: "1px solid #361d1916" }}>
                      <strong dir="auto" style={{ fontSize: "0.98rem" }}>{q.label}</strong>
                      {q.why_it_matters && (
                        <p style={{ fontSize: "0.9rem", color: "#543229", margin: "4px 0 6px" }}>
                          {q.why_it_matters}
                        </p>
                      )}
                      {q.options.length > 0 && (
                        <div className="q-opt-chips">
                          {q.options.slice(0, 4).map((opt) => (
                            <span key={opt} className="q-opt-chip">{opt}</span>
                          ))}
                          {q.options.length > 4 && (
                            <span className="q-opt-chip">+{q.options.length - 4} more</span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* STAGE 3 — PLAY MY PROJECT */}
        {stage === "Play My Project" && (
          <section aria-label="Play My Project">
            {!project ? (
              <div className="bento-card" style={{ padding: "36px 40px", textAlign: "center" }}>
                <p className="studio-eyebrow">Interactive product walkthrough</p>
                <h3 style={{ font: "600 clamp(26px,2.8vw,38px)/1.15 var(--serif)", margin: "6px 0 12px" }}>
                  Experience how your product will work
                </h3>
                <p style={{ color: "#543229", maxWidth: 640, margin: "0 auto 22px" }}>
                  Explore a connected visual journey showing each user step, pause on unresolved
                  decisions, and preview optional “what-if” branches without changing scope.
                </p>
                <button
                  type="button"
                  className="studio-btn studio-btn-primary"
                  disabled={loading}
                  onClick={async () => {
                    setLoading(true);
                    setFailure("");
                    try {
                      await ensureProject();
                    } catch (e) {
                      setFailure((e as Error).message);
                    } finally {
                      setLoading(false);
                    }
                  }}
                >
                  {loading ? "Preparing visual journey…" : "Open visual journey"}
                </button>
              </div>
            ) : (
              <>
                <Walkthrough
                  key={`${project.id}:${project.current_version_number}`}
                  project={project}
                  onInspectDecision={(id) => setSelectedDecisionId(id)}
                  clarify={(id) => {
                    setFocusQuestion(id);
                    setQOpen(true);
                  }}
                />
                <div style={{ marginTop: 20 }}>
                  <button
                    type="button"
                    className="studio-btn"
                    onClick={async () => {
                      try {
                        setTrace(await workflowApi.exportProject(project.id));
                      } catch (e) {
                        setFailure((e as Error).message);
                      }
                    }}
                  >
                    Show source evidence &amp; related decisions
                  </button>
                  {trace?.version === project.current_version_number && <TraceRows data={trace} />}
                </div>
              </>
            )}
          </section>
        )}

        {/* STAGE 4 — DESIGN & AGREEMENT */}
        {stage === "Design & Agreement" && (
          <section aria-label="Design and Agreement">
            <div className="align-tracks">
              <button
                type="button"
                className="align-track-btn"
                aria-pressed={alignTrack === "functional"}
                onClick={() => setAlignTrack("functional")}
              >
                <strong>Agree on what to build</strong>
                <span>Compare both sides’ expectations and approve scope decisions</span>
              </button>
              <button
                type="button"
                className="align-track-btn"
                aria-pressed={alignTrack === "visual"}
                onClick={() => setAlignTrack("visual")}
              >
                <strong>Agree on how it should look</strong>
                <span>
                  {isVisual
                    ? `Website references · ${formatDesignStatus(designState?.status)}`
                    : "Optional for nonvisual projects"}
                </span>
              </button>
            </div>

            {alignTrack === "functional" && (
              <div className="bento-card">
                <h3 className="bento-card-title" style={{ marginBottom: 8 }}>
                  Agree on what to build
                </h3>
                <p style={{ color: "#543229", marginTop: 0 }}>
                  Interpretations stay private until both sides respond. Save this project and
                  assign a client to send a private agreement link.
                </p>
                <div className="req-card-grid">
                  {unresolved.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className="req-card"
                      data-status={r.status}
                      onClick={() => setSelectedDecisionId(r.id)}
                    >
                      <span className={`status-tag ${statusMeta(r.status).cls}`}>
                        {statusIcon(r.status)} {statusMeta(r.status).label}
                      </span>
                      <span className="doc-row-title">{r.title}</span>
                      <span className="doc-row-sub">{r.suggestion || r.interpretation}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {alignTrack === "visual" && (
              <DesignGallery
                mode="freelancer"
                source={data.source}
                domain={data.domain}
                selectedPicks={designPicks}
                onChangePicks={setDesignPicks}
                preferences={designPrefs}
                onChangePreferences={setDesignPrefs}
                designState={designState}
                backendAvailable={designBackendReady ?? false}
              />
            )}
          </section>
        )}

        {/* STAGE 5 — BRIEF (Full-Width Structured Bento) */}
        {stage === "Brief" && (
          <section aria-label="Project brief">
            <div className="bento-card no-print" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap", marginBottom: 20 }}>
              <div>
                <h2 style={{ font: "600 clamp(26px,2.8vw,36px)/1.12 var(--serif)", margin: 0 }}>
                  {displayTitle}
                </h2>
                <p style={{ margin: "4px 0 0", color: "#543229" }}>
                  {unresolved.length > 0
                    ? `${unresolved.length} details still awaiting agreement`
                    : "Ready for final confirmation"}
                </p>
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="studio-btn studio-btn-primary"
                  onClick={() => void copy(briefText, (msg) => setNotice(msg))}
                >
                  <CopyIcon size={15} /> {t("copyBrief")}
                </button>
                <button
                  type="button"
                  className="studio-btn"
                  onClick={() => window.print()}
                >
                  <Printer size={15} /> {t("printPdf")}
                </button>
              </div>
            </div>

            <div className="brief-bento">
              <div className="bento-card">
                <h3 className="bento-card-title" style={{ marginBottom: 12 }}>
                  {t("confirmedFunctionality")}
                </h3>
                {data.requirements.some((r) => r.status === "Confirmed") ? (
                  <div style={{ display: "grid", gap: 10 }}>
                    {data.requirements
                      .filter((r) => r.status === "Confirmed")
                      .map((r) => (
                        <div
                          key={r.id}
                          style={{ padding: "12px 14px", borderRadius: 12, background: "#f2faf5", border: "1px solid #96c7a9" }}
                        >
                          <strong style={{ color: "#1d5738" }}>{r.title}</strong>
                          <p style={{ margin: "4px 0 0", fontSize: "0.9375rem", color: "#314d3d" }}>
                            {r.interpretation}
                          </p>
                        </div>
                      ))}
                  </div>
                ) : (
                  <p style={{ color: "#543229" }}>No confirmed requirements yet.</p>
                )}
              </div>

              <div className="bento-card">
                <h3 className="bento-card-title" style={{ marginBottom: 12 }}>
                  {t("whatWillBeDelivered")}
                </h3>
                {deliverables.map((d, idx) => (
                  <label
                    key={d.label}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      padding: "10px 12px",
                      borderRadius: 12,
                      background: d.done ? "#f0f8f3" : "#fffaf5",
                      border: "1px solid #361d191e",
                      marginBottom: 8,
                      cursor: "pointer",
                    }}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                      <input
                        type="checkbox"
                        checked={d.done}
                        onChange={() =>
                          setDeliverables((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, done: !x.done } : x)),
                          )
                        }
                      />
                      <span>{d.label}</span>
                    </span>
                    <span style={{ fontSize: "0.875rem", fontWeight: 700, color: d.done ? "#1f5c3e" : "#6b4136" }}>
                      {d.done ? t("completed") : t("inScope")}
                    </span>
                  </label>
                ))}
              </div>

              <div className="bento-card">
                <h3 className="bento-card-title" style={{ marginBottom: 10 }}>
                  {t("notIncluded")}
                </h3>
                {data.exclusions.length > 0 ? (
                  <ul style={{ margin: 0, paddingLeft: 20 }}>
                    {data.exclusions.map((ex, i) => (
                      <li key={i} dir="auto" style={{ marginBottom: 6 }}>{ex}</li>
                    ))}
                  </ul>
                ) : (
                  <p style={{ color: "#543229", margin: 0 }}>No explicit exclusions stated.</p>
                )}
              </div>

              <div className="bento-card">
                <h3 className="bento-card-title" style={{ marginBottom: 10 }}>
                  Details still to be confirmed
                </h3>
                {unresolved.length > 0 ? (
                  <div style={{ display: "grid", gap: 6 }}>
                    {unresolved.slice(0, 6).map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        className="studio-btn studio-btn-ghost"
                        style={{ justifyContent: "space-between", padding: "6px 10px" }}
                        onClick={() => setSelectedDecisionId(u.id)}
                      >
                        <span>{u.title}</span>
                        <span className={`status-tag ${statusMeta(u.status).cls}`}>
                          {statusMeta(u.status).label}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p style={{ color: "#1f5c3e", margin: 0 }}>All details confirmed.</p>
                )}
              </div>

              <div className="bento-card" style={{ gridColumn: "1 / -1" }}>
                <h3 className="bento-card-title" style={{ marginBottom: 10 }}>
                  Editable project summary
                </h3>
                <textarea
                  rows={5}
                  value={briefText}
                  onChange={(e) => setBriefText(e.target.value)}
                  style={{ width: "100%", fontSize: "1rem", lineHeight: 1.65 }}
                />
              </div>
            </div>
          </section>
        )}

        {/* Modals & Drawers */}
        {qOpen && (
          <Questionnaire
            projectName={displayTitle}
            questions={questions}
            change={setQuestions}
            share={publishQuestionnaire}
            preview={previewTranslate}
            focusQuestion={focusQuestion}
            close={() => {
              setQOpen(false);
              setFocusQuestion("");
            }}
          />
        )}

        <DecisionPanel
          item={decisionPanelItem}
          onClose={() => setSelectedDecisionId(null)}
          onSelectDependency={(id) => setSelectedDecisionId(id)}
          onOpenQuestion={(qid) => {
            setFocusQuestion(qid);
            setQOpen(true);
          }}
          onOpenAlign={() => {
            setAlignTrack("functional");
            setStage("Design & Agreement");
          }}
        />

        <HistoryDrawer
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          activity={activity}
          versions={versions}
        />
      </div>
    </div>
  );
}
