import { env } from "@/utils/env";
import { auth } from "./auth";

export type LangCode = "en" | "te" | "hi" | "mr" | "kn";

export class WorkflowApiError extends Error {
  status: number;
  code: string;
  migrationPending: boolean;

  constructor(message: string, status: number, code = `HTTP_${status}`) {
    super(message);
    this.name = "WorkflowApiError";
    this.status = status;
    this.code = code;
    this.migrationPending =
      status === 503 &&
      /migration|schema cache|relation .* does not exist|function .* does not exist/i.test(
        message,
      );
  }
}

export function getCookie(name: string): string | null {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split("=").slice(1).join("=")) : null;
}

async function getBearerToken(): Promise<string | null> {
  if (!auth) return null;
  const { data } = await auth.getSession();
  return data.session?.access_token ?? null;
}

export type AccessMode = "account" | "guest" | "project" | "both" | "portal";

async function callApi<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    access?: AccessMode;
    timeoutMs?: number;
  } = {},
): Promise<T> {
  const {
    method = "GET",
    body,
    access = "project",
    timeoutMs = 30000,
  } = options;
  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (access === "account" || access === "project" || access === "both") {
    const token = await getBearerToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }

  const needsCsrf = ["POST", "PATCH", "PUT", "DELETE"].includes(
    method.toUpperCase(),
  );
  if (
    needsCsrf &&
    (access === "guest" ||
      access === "both" ||
      (access === "project" && !headers["Authorization"]))
  ) {
    const csrf = getCookie("briefready_guest_csrf");
    if (csrf) {
      headers["X-CSRF-Token"] = csrf;
    }
  }

  const res = await fetch(`${env.apiBaseUrl}/api/v1${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: access === "portal" ? "omit" : "include",
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code = `HTTP_${res.status}`;
    try {
      const payload = (await res.json()) as {
        error?: { code?: string; message?: string };
        detail?: string;
      };
      if (payload.error?.message) message = payload.error.message;
      else if (typeof payload.detail === "string") message = payload.detail;
      if (payload.error?.code) code = payload.error.code;
    } catch {
      // Keep status fallback
    }
    throw new WorkflowApiError(message, res.status, code);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export interface PageResponse<T> {
  items: T[];
  offset: number;
  limit: number;
  total: number;
}

export interface ClientRow {
  id: string;
  freelancer_id: string;
  name: string;
  company?: string;
  email?: string;
  phone?: string;
  notes?: string;
  archived_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectRow {
  id: string;
  freelancer_id?: string | null;
  client_id?: string | null;
  guest_session_id?: string | null;
  name: string;
  description: string;
  original_request: string;
  status: "Active" | "Completed" | "Archived";
  current_version_number: number;
  latest_analysis_id?: string | null;
  questionnaire_status?: string;
  client_response_status?: string;
  readiness_metrics?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface DashboardSummary {
  clients: number;
  projects: number;
  completed: number;
  attention: number;
  pending: number;
  responses: number;
  mean_readiness: number | null;
  progress_percent: number | null;
  missing_resources: number;
  recent: ProjectRow[];
  activity: ActivityRow[];
}

export interface NotificationRow {
  id: string;
  project_id: string;
  event_type: string;
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface ActivityRow {
  id?: string;
  project_id?: string;
  actor_role: string;
  event_type: string;
  description: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface ProfileRow {
  id: string;
  email: string;
  full_name: string;
  business_name: string;
  default_language: LangCode;
}

export interface ResourceRow {
  id?: string;
  project_id?: string;
  name: string;
  owner_role: "client" | "freelancer";
  is_required: boolean;
  is_received: boolean;
  notes: string;
}

export interface VersionSummary {
  id: string;
  version_number: number;
  label: string;
  approval_status: string;
  created_at: string;
  metrics_snapshot?: Record<string, unknown>;
}

export interface QuestionnaireRow {
  id: string;
  project_id: string;
  title: string;
  analysis_id?: string | null;
  draft: Array<{
    id: string;
    requirement: string;
    label: string;
    type: string;
    options: string[];
    required?: boolean;
    priority?: string;
    category?: string;
    tier?: string;
    group?: string;
    why_it_matters?: string;
    allow_other?: boolean;
    allow_unsure?: boolean;
    when?: { id: string; value: string } | null;
  }>;
  current_revision_number: number;
  status: string;
  updated_at: string;
  revisions?: Array<{
    id: string;
    revision_number: number;
    created_at: string;
  }>;
  links?: Array<{
    id: string;
    status: string;
    expires_at: string;
    revision_id: string;
  }>;
}

export interface SubmissionRow {
  id: string;
  revision_id: string;
  submitted_at: string;
  answer_language: string;
  review_status: string;
}

export const workflowApi = {
  // Profile
  getProfile: () => callApi<ProfileRow>("/profile", { access: "account" }),
  updateProfile: (
    patch: Partial<
      Pick<ProfileRow, "full_name" | "business_name" | "default_language">
    >,
  ) =>
    callApi<ProfileRow>("/profile", {
      method: "PATCH",
      body: patch,
      access: "account",
    }),

  // Clients
  createClient: (body: {
    name: string;
    company?: string;
    email?: string;
    phone?: string;
    notes?: string;
  }) =>
    callApi<ClientRow>("/clients", { method: "POST", body, access: "account" }),
  listClients: (params?: {
    search?: string;
    archived?: boolean;
    offset?: number;
    limit?: number;
  }) => {
    const q = new URLSearchParams();
    if (params?.search) q.set("search", params.search);
    if (params?.archived !== undefined)
      q.set("archived", String(params.archived));
    if (params?.offset !== undefined) q.set("offset", String(params.offset));
    if (params?.limit !== undefined) q.set("limit", String(params.limit));
    return callApi<PageResponse<ClientRow>>(
      `/clients${q.size ? `?${q}` : ""}`,
      { access: "account" },
    );
  },
  getClient: (cid: string) =>
    callApi<ClientRow>(`/clients/${cid}`, { access: "account" }),
  updateClient: (
    cid: string,
    patch: {
      name?: string;
      company?: string;
      email?: string;
      phone?: string;
      notes?: string;
      archived?: boolean;
    },
  ) =>
    callApi<ClientRow>(`/clients/${cid}`, {
      method: "PATCH",
      body: patch,
      access: "account",
    }),

  // Projects
  createProject: (
    cid: string,
    body: { name: string; original_request: string; description?: string },
  ) =>
    callApi<ProjectRow>(`/clients/${cid}/projects`, {
      method: "POST",
      body,
      access: "account",
    }),
  createUnassignedProject: (body: {
    name: string;
    original_request: string;
    description?: string;
  }) =>
    callApi<ProjectRow>("/projects", {
      method: "POST",
      body,
      access: "account",
    }),
  listClientProjects: (
    cid: string,
    params?: {
      status?: string;
      search?: string;
      offset?: number;
      limit?: number;
    },
  ) => {
    const q = new URLSearchParams();
    if (params?.status) q.set("status", params.status);
    if (params?.search) q.set("search", params.search);
    if (params?.offset !== undefined) q.set("offset", String(params.offset));
    if (params?.limit !== undefined) q.set("limit", String(params.limit));
    return callApi<PageResponse<ProjectRow>>(
      `/clients/${cid}/projects${q.size ? `?${q}` : ""}`,
      { access: "account" },
    );
  },
  listProjects: (params?: {
    status?: string;
    search?: string;
    cid?: string;
    offset?: number;
    limit?: number;
  }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set("status", params.status);
    if (params?.search) q.set("search", params.search);
    if (params?.cid) q.set("cid", params.cid);
    if (params?.offset !== undefined) q.set("offset", String(params.offset));
    if (params?.limit !== undefined) q.set("limit", String(params.limit));
    return callApi<PageResponse<ProjectRow>>(
      `/projects${q.size ? `?${q}` : ""}`,
      { access: "account" },
    );
  },
  getProject: (pid: string) =>
    callApi<ProjectRow>(`/projects/${pid}`, { access: "project" }),
  updateProject: (
    pid: string,
    patch: {
      name?: string;
      description?: string;
      client_id?: string;
      status?: "Active" | "Completed" | "Archived";
    },
  ) =>
    callApi<ProjectRow>(`/projects/${pid}`, {
      method: "PATCH",
      body: patch,
      access: "account",
    }),

  // Guest Project & Transfer
  createGuestProject: (body: {
    name: string;
    original_request: string;
    description?: string;
  }) =>
    callApi<ProjectRow>("/guest/project", {
      method: "POST",
      body,
      access: "guest",
    }),
  getGuestProject: () =>
    callApi<ProjectRow | null>("/guest/project?optional=true", {
      access: "guest",
    }),
  transferGuestProject: (project_id: string, confirm: boolean) =>
    callApi<{ project_id: string; status: string }>("/auth/guest/transfer", {
      method: "POST",
      body: { project_id, confirm },
      access: "both",
    }),

  // Dashboard, Notifications, Activity
  getDashboard: () =>
    callApi<DashboardSummary>("/dashboard", { access: "account" }),
  listNotifications: (offset = 0, limit = 25) =>
    callApi<PageResponse<NotificationRow>>(
      `/notifications?offset=${offset}&limit=${limit}`,
      { access: "account" },
    ),
  markNotificationRead: (nid: string) =>
    callApi<NotificationRow>(`/notifications/${nid}`, {
      method: "PATCH",
      access: "account",
    }),
  getProjectActivity: (pid: string) =>
    callApi<ActivityRow[]>(`/projects/${pid}/activity`, { access: "project" }),

  // Reviews, Versions, Compare, Play
  createReview: (
    pid: string,
    body: {
      submission_id?: string;
      clarification?: string;
      label?: string;
      mode?: "gemini" | "rules";
    },
  ) =>
    callApi<{
      review_id: string;
      analysis: Record<string, unknown>;
      changes?: RequirementChange[];
      affected?: unknown[];
      label?: string;
    }>(`/projects/${pid}/reviews`, {
      method: "POST",
      body,
      access: "project",
      timeoutMs: 65000,
    }),
  getReview: (pid: string, rid: string) =>
    callApi<Record<string, unknown>>(`/projects/${pid}/reviews/${rid}`, {
      access: "project",
    }),
  applyReview: (pid: string, rid: string) =>
    callApi<VersionSummary>(`/projects/${pid}/reviews/${rid}/apply`, {
      method: "POST",
      access: "project",
    }),
  listVersions: (pid: string, offset = 0, limit = 25) =>
    callApi<VersionSummary[]>(
      `/projects/${pid}/versions?offset=${offset}&limit=${limit}`,
      { access: "project" },
    ),
  getVersion: (pid: string, number: number) =>
    callApi<Record<string, unknown>>(`/projects/${pid}/versions/${number}`, {
      access: "project",
    }),
  getAnalysisVersion: (pid: string, number: number) =>
    callApi<Snapshot>(`/projects/${pid}/analyses/${number}`, {
      access: "project",
    }),
  compareVersions: (pid: string, before: number, after: number) =>
    callApi<VersionComparison>(
      `/projects/${pid}/compare?before=${before}&after=${after}`,
      { access: "project" },
    ),
  playProject: (
    pid: string,
    options: {
      mode?: "requirements" | "gemini";
      number?: number;
      choices?: Record<string, string>;
    } = {},
  ) => {
    const q = new URLSearchParams();
    if (options.mode) q.set("mode", options.mode);
    if (options.number !== undefined) q.set("number", String(options.number));
    return callApi<{
      actors: { id: string; responsibilities: string[] }[];
      journeys: unknown[];
      entry: string;
      nodes: Array<{
        id: string;
        actor: string;
        action: string;
        response?: string;
        requirement?: string;
        kind?: string;
        pause?: boolean;
        evidence?: EvidenceSpan[];
        dependencies?: string[];
        blocked_by?: string[];
        question_id?: string | null;
        question?: string;
        actor_is_suggested?: boolean;
        impact?: string;
      }>;
      edges: Array<{
        source: string;
        target: string;
        label?: string;
        kind?: string;
      }>;
      dependencies?: unknown[];
      excluded?: string[];
    }>(`/projects/${pid}/play${q.size ? `?${q}` : ""}`, {
      method: "POST",
      body: options.choices ?? {},
      access: "project",
      timeoutMs: 65000,
    });
  },

  // Brief, Resources, Deliverables, Export
  saveBrief: (
    pid: string,
    body: {
      summary: string;
      acceptance: string[];
      constraints: string[];
      client_responsibilities: string[];
      freelancer_responsibilities: string[];
    },
  ) =>
    callApi<Record<string, unknown>>(`/projects/${pid}/brief`, {
      method: "PUT",
      body,
      access: "project",
    }),
  saveResource: (pid: string, body: ResourceRow) =>
    callApi<ResourceRow>(`/projects/${pid}/resources`, {
      method: "PUT",
      body,
      access: "project",
    }),
  setDeliverableDone: (pid: string, did: string, done: boolean) =>
    callApi<Record<string, unknown>>(
      `/projects/${pid}/deliverables/${did}?done=${done}`,
      {
        method: "PATCH",
        access: "project",
      },
    ),
  exportProject: (pid: string) =>
    callApi<ProjectExport>(`/projects/${pid}/export`, {
      access: "project",
    }),

  // Questionnaires & Sharing
  createQuestionnaire: (
    pid: string,
    body: { title: string; questions?: QuestionnaireRow["draft"] },
  ) =>
    callApi<QuestionnaireRow>(`/projects/${pid}/questionnaires`, {
      method: "POST",
      body,
      access: "project",
    }),
  listQuestionnaires: (pid: string) =>
    callApi<QuestionnaireRow[]>(`/projects/${pid}/questionnaires`, {
      access: "project",
    }),
  getQuestionnaire: (pid: string, qid: string) =>
    callApi<QuestionnaireRow>(`/projects/${pid}/questionnaires/${qid}`, {
      access: "project",
    }),
  updateQuestionnaire: (
    pid: string,
    qid: string,
    body: {
      title: string;
      updated_at: string;
      questions: QuestionnaireRow["draft"];
    },
  ) =>
    callApi<QuestionnaireRow>(`/projects/${pid}/questionnaires/${qid}`, {
      method: "PUT",
      body,
      access: "project",
    }),
  previewGuest: (questions: unknown[], language: LangCode) =>
    callApi<{
      questions: DisplayQuestion[];
      translation_status?: string;
    }>(`/guest/questionnaires/translate?language=${language}`, {
      method: "POST",
      body: { questions },
      access: "guest",
      timeoutMs: 65000,
    }),
  previewAccount: (
    title: string,
    questions: unknown[],
    language: LangCode,
  ) =>
    callApi<{
      questions: DisplayQuestion[];
      translation_status?: string;
    }>(`/questionnaires/translate?language=${language}`, {
      method: "POST",
      body: { title, questions },
      access: "account",
      timeoutMs: 65000,
    }),
  translateQuestionnaire: (pid: string, qid: string, language: LangCode) =>
    callApi<{
      language: LangCode;
      questions: DisplayQuestion[];
      translation_status?: string;
    }>(
      `/projects/${pid}/questionnaires/${qid}/translate?language=${language}`,
      { method: "POST", access: "project", timeoutMs: 65000 },
    ),
  publishQuestionnaire: (
    pid: string,
    qid: string,
    body: { updated_at: string; hours?: number; language?: LangCode },
  ) =>
    callApi<{
      link: { id: string; status: string; expires_at: string };
      url: string;
      local_only: boolean;
      compose: { whatsapp: string; gmail: string; email: string };
    }>(`/projects/${pid}/questionnaires/${qid}/publish`, {
      method: "POST",
      body,
      access: "project",
    }),
  revokeLink: (pid: string, linkId: string) =>
    callApi<{ status: string }>(`/projects/${pid}/links/${linkId}`, {
      method: "DELETE",
      access: "project",
    }),
  listResponses: (pid: string) =>
    callApi<SubmissionRow[]>(`/projects/${pid}/responses`, {
      access: "project",
    }),
  getResponse: (pid: string, sid: string) =>
    callApi<Record<string, unknown>>(`/projects/${pid}/responses/${sid}`, {
      access: "project",
    }),

  // Public Client Portal (unauthenticated capability body)
  openPortal: (token: string, language: LangCode = "en") =>
    callApi<{
      translation_status?: string;
      revision_id: string;
      title: string;
      language: LangCode;
      labels?: Record<string, string>;
      questions: Array<{
        id: string;
        canonical_id?: string;
        label: string;
        type: string;
        required?: boolean;
        options: Array<{ value: string; label: string }>;
        when?: { id: string; value: string } | null;
        allow_other?: boolean;
        allow_unsure?: boolean;
      }>;
    }>("/portal/open", {
      method: "POST",
      body: { token, language },
      access: "portal",
      timeoutMs: 65000,
    }),
  playPortal: (token: string) =>
    callApi<{
      entry: string;
      actors: { id: string; responsibilities: string[] }[];
      nodes: Array<{
        id: string;
        actor: string;
        action: string;
        response?: string;
        requirement?: string;
        kind?: string;
        pause?: boolean;
      }>;
      edges: Array<{
        source: string;
        target: string;
        label?: string;
        kind?: string;
      }>;
      excluded: string[];
    }>("/portal/play", {
      method: "POST",
      body: { token },
      access: "portal",
    }),
  submitPortal: (body: {
    token: string;
    revision_id: string;
    language: LangCode;
    answers: Array<{
      question_canonical_id: string;
      selected_option_values: string[];
      custom_answer_text: string;
    }>;
  }) =>
    callApi<{ receipt_id: string; status: string }>("/portal/submit", {
      method: "POST",
      body,
      access: "portal",
    }),

  // Two-sided Alignment & Approvals
  inviteAlignment: (pid: string) =>
    callApi<{ version: string; expires_at: string; local_only: boolean }>(
      `/projects/${pid}/alignment/invite`,
      { method: "POST", access: "account" },
    ),
  openAlignmentPortal: (token: string) =>
    callApi<{
      version: string;
      decisions: Array<{ id: string; title: string }>;
    }>("/portal/alignment/open", {
      method: "POST",
      body: { token },
      access: "portal",
    }),
  submitAlignmentPortal: (body: {
    token: string;
    version: string;
    decision: string;
    action: AlignmentAction;
    text?: string;
    revision?: number;
  }) =>
    callApi<AlignmentResult>("/portal/alignment", {
      method: "POST",
      body,
      access: "portal",
    }),
  submitAlignment: (
    pid: string,
    body: {
      version: string;
      decision: string;
      action: AlignmentAction;
      text?: string;
      revision?: number;
    },
  ) =>
    callApi<AlignmentResult>(`/projects/${pid}/alignment`, {
      method: "POST",
      body,
      access: "project",
    }),
  getApprovals: (pid: string) =>
    callApi<{ history: unknown[]; proposals: unknown[] }>(
      `/projects/${pid}/approvals`,
      { access: "project" },
    ),
  snapshotAgreements: (pid: string) =>
    callApi<VersionSummary>(`/projects/${pid}/agreements/snapshot`, {
      method: "POST",
      access: "project",
    }),

  // Stage 7A — Design Alignment Studio
  listDesignReferences: () =>
    callApi<{ references: DesignReferenceMeta[] }>("/design/references", {
      access: "project",
    }),
  getDesignRecommendations: (pid: string) =>
    callApi<{
      category: string;
      fallback: boolean;
      references: DesignReferenceMeta[];
    }>(`/projects/${pid}/design/recommendations`, { access: "project" }),
  getDesignState: (pid: string, version?: number) =>
    callApi<DesignState>(
      `/projects/${pid}/design${version ? `?version=${version}` : ""}`,
      { access: "project" },
    ),
  designAction: (pid: string, body: DesignActionBody) =>
    callApi<DesignState>(`/projects/${pid}/design`, {
      method: "POST",
      body,
      access: "project",
    }),
  inviteDesign: (
    pid: string,
    body: { version: number; revision: number; recipient?: string },
  ) =>
    callApi<{ expires_at: string }>(`/projects/${pid}/design/invite`, {
      method: "POST",
      body,
      access: "project",
    }),
  openDesignPortal: (token: string) =>
    callApi<{
      offered: DesignRefPick[];
      revision_id: string | null;
      preferences: DesignPreferences | null;
    }>("/portal/design/open", {
      method: "POST",
      body: { token },
      access: "portal",
    }),
  submitDesignPreferences: (
    body: DesignPreferences & { token: string; revision_id: string },
  ) =>
    callApi<{
      offered: DesignRefPick[];
      revision_id: string | null;
      preferences: DesignPreferences | null;
    }>("/portal/design/preferences", {
      method: "POST",
      body,
      access: "portal",
    }),
  designApprovalPortal: (body: {
    token: string;
    action: "read" | "approve" | "reject";
    revision?: number;
    reason?: string;
  }) =>
    callApi<DesignState>("/portal/design/approval", {
      method: "POST",
      body,
      access: "portal",
    }),
};

export interface DesignReferenceMeta {
  id: string;
  version: number;
  name: string;
  categories: string[];
  tags: string[];
  description: string;
  asset_id: string;
  desktop: string | null;
  mobile: string | null;
  source: string | null;
  license: string | null;
  characteristics: string[];
  available: boolean;
}

export interface DesignRefPick {
  id: string;
  version: number;
}

export type DesignChoice = "selected" | "none" | "undecided" | "recommend";

export interface DesignPreferences {
  choice: DesignChoice;
  references: DesignRefPick[];
  overall?: string;
  liked?: string[];
  disliked?: string[];
  changes?: string;
  comments?: string;
  urls?: string[];
}

export type DesignStatus =
  | "not_started"
  | "not_applicable"
  | "awaiting_preferences"
  | "preferences_received"
  | "awaiting_approval"
  | "one_approved"
  | "rejected"
  | "agreed"
  | "review_required";

export interface DesignProposal {
  revision: number;
  direction: string;
  references: DesignRefPick[];
  feasibility?: string;
  votes: { freelancer?: "approve" | "reject"; client?: "approve" | "reject" };
  reasons?: Record<string, string>;
}

export interface DesignState {
  version: number;
  status: DesignStatus;
  revision: number;
  revision_id: string | null;
  offered: DesignRefPick[];
  preferences: DesignPreferences | null;
  proposal: DesignProposal | null;
  history: DesignProposal[];
}

export type DesignActionBody =
  | {
      action: "offer";
      version: number;
      link_id: string;
      references: DesignRefPick[];
    }
  | { action: "skip"; version: number }
  | {
      action: "propose";
      version: number;
      revision: number;
      direction: string;
      references: DesignRefPick[];
      feasibility?: string;
    }
  | { action: "approve"; version: number; revision: number }
  | { action: "reject"; version: number; revision: number; reason: string }
  | { action: "revoke"; version: number; revision: number };

export interface DisplayQuestion {
  id: string;
  label: string;
  group: string;
  why_it_matters: string;
  options: { value: string; label: string }[];
}

export interface RequirementChange {
  id: string;
  kind: string;
  before?: { title: string; status: string } | null;
  after?: { title: string; status: string } | null;
  impact: string;
}
export interface VersionComparison {
  changes: RequirementChange[];
  metrics: Record<string, number>;
}
export type EvidenceSpan = {
  quote: string;
  start_offset: number;
  end_offset: number;
};
export type Snapshot = {
  source: string;
  requirements: { id: string; title: string; status: string }[];
  questions: {
    id: string;
    label: string;
    options: string[];
    requirement: string;
  }[];
};
export type ProjectExport = Record<string, unknown> & {
  version: number;
  suggested_acceptance?: string[];
  approved_scope?: { decision: string; text: string; revision: number }[];
  design?: DesignState | null;
  approved_visual_direction?: DesignProposal | null;
  readiness?: { ready?: boolean; reason?: string } | null;
  traceability?: {
    requirement: string;
    status: string;
    evidence: EvidenceSpan[];
    dependencies: string[];
    questions: string[];
    answers: string[];
    agreed_revisions: number[];
    deliverable_title?: string;
  }[];
};
export type AlignmentAction =
  "read" | "interpret" | "explain" | "propose" | "accept" | "reject";
export type AlignmentResult = {
  state: string;
  submitted?: boolean;
  revision?: number;
  proposal?: string;
  freelancer_accepted?: boolean;
  client_accepted?: boolean;
  review?: {
    decision: string;
    wording_matches: boolean;
    freelancer_evidence: string;
    client_evidence: string;
    suggested_resolution: string;
    requires_consent: boolean;
  };
  advisory?: {
    comparison: string;
    consequences: string;
    clarification: string;
  };
};
