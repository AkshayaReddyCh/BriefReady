import { hasGuestCookie } from "@/services/auth";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Bell,
  Plus,
  Archive,
  RotateCcw,
  FolderOpen,
  CheckCircle2,
  Search,
} from "lucide-react";
import {
  WorkflowApiError,
  workflowApi,
  type ClientRow,
  type DashboardSummary,
  type LangCode,
  type NotificationRow,
  type ProfileRow,
  type ProjectRow,
} from "@/services/workflow";
import { LanguageSwitcher, useI18n } from "@/i18n/I18nContext";
import "../studio/studio.css";
import "./dashboard.css";

function clientCoverGradient(name: string, company?: string): string {
  const text = `${name} ${company ?? ""}`.toLowerCase();
  if (/bakery|cake|cafe|food|restaurant/.test(text))
    return "linear-gradient(135deg, #8e4722 0%, #c98b55 100%)";
  if (/hospital|clinic|health|care|medical|dental/.test(text))
    return "linear-gradient(135deg, #1c6e6c 0%, #4b9c99 100%)";
  if (/interior|design|studio|architect|art/.test(text))
    return "linear-gradient(135deg, #3c342e 0%, #8c7a6b 100%)";
  if (/shop|store|commerce|fashion|jewel/.test(text))
    return "linear-gradient(135deg, #5d2e35 0%, #b5656b 100%)";
  if (/tech|software|app|saas|college|school/.test(text))
    return "linear-gradient(135deg, #274469 0%, #5279ab 100%)";
  return "linear-gradient(135deg, #361d19 0%, #7d4c3e 100%)";
}

function clientDomainArtwork(name: string, company?: string) {
  const t = `${name} ${company ?? ""}`.toLowerCase();
  if (/bakery|cake|cafe|food|restaurant/.test(t)) {
    return (
      <svg aria-hidden="true" viewBox="0 0 80 80" width="58" height="58" fill="none" stroke="rgba(255,250,244,0.8)" strokeWidth="2.4" strokeLinecap="round">
        <path d="M18 46h44v14a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4V46Z" />
        <path d="M18 46c0-10 10-16 22-16s22 6 22 16" />
        <path d="M40 20v10" />
        <circle cx="40" cy="17" r="3" fill="rgba(255,250,244,0.8)" />
      </svg>
    );
  }
  if (/hospital|clinic|health|care|medical|dental/.test(t)) {
    return (
      <svg aria-hidden="true" viewBox="0 0 80 80" width="58" height="58" fill="none" stroke="rgba(255,250,244,0.82)" strokeWidth="2.6" strokeLinecap="round">
        <rect x="18" y="18" width="44" height="44" rx="12" />
        <path d="M40 29v22M29 40h22" />
      </svg>
    );
  }
  if (/interior|design|studio|architect|art/.test(t)) {
    return (
      <svg aria-hidden="true" viewBox="0 0 80 80" width="58" height="58" fill="none" stroke="rgba(255,250,244,0.82)" strokeWidth="2.4" strokeLinecap="round">
        <rect x="16" y="20" width="24" height="40" rx="3" />
        <rect x="44" y="20" width="20" height="22" rx="3" />
        <circle cx="54" cy="54" r="7" />
      </svg>
    );
  }
  if (/shop|store|commerce|fashion|jewel/.test(t)) {
    return (
      <svg aria-hidden="true" viewBox="0 0 80 80" width="58" height="58" fill="none" stroke="rgba(255,250,244,0.82)" strokeWidth="2.4" strokeLinecap="round">
        <path d="M22 30h36l4 32H18l4-32Z" />
        <path d="M31 30v-5a9 9 0 0 1 18 0v5" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 80 80" width="58" height="58" fill="none" stroke="rgba(255,250,244,0.75)" strokeWidth="2.4" strokeLinecap="round">
      <rect x="16" y="22" width="48" height="36" rx="6" />
      <path d="M16 34h48M28 46h16" />
    </svg>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export default function FreelancerDashboard({
  onOpenProject,
  onGuestWorkspace,
}: {
  onOpenProject: (project: ProjectRow) => void;
  onGuestWorkspace: () => void;
}) {
  const { t, setLang } = useI18n();
  // Exactly FOUR primary dashboard tabs: Overview, Projects, Notifications, Profile
  const [tab, setTab] = useState<
    "overview" | "projects" | "notifications" | "profile"
  >("overview");
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [guestProject, setGuestProject] = useState<ProjectRow | null>(null);
  const [transferConfirm, setTransferConfirm] = useState(false);

  const [statusFilter, setStatusFilter] = useState("");
  const [clientFilter, setClientFilter] = useState("");
  const [clientSearch, setClientSearch] = useState("");
  const [projectSearch, setProjectSearch] = useState("");
  const [showArchivedClients, setShowArchivedClients] = useState(false);
  const [showAddClient, setShowAddClient] = useState(false);
  const [showCreateProject, setShowCreateProject] = useState(false);
  const [preselectedClientId, setPreselectedClientId] = useState("");

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setError("");
    try {
      const [cRes, pRes, nRes, prof] = await Promise.all([
        workflowApi.listClients({ archived: showArchivedClients, limit: 100 }),
        workflowApi.listProjects({
          status: statusFilter || undefined,
          search: projectSearch || undefined,
          limit: 100,
        }),
        workflowApi.listNotifications(0, 50),
        workflowApi.getProfile(),
      ]);
      setClients(cRes.items);
      setProjects(pRes.items);
      setNotifications(nRes.items);
      setProfile(prof);
      try {
        setSummary(await workflowApi.getDashboard());
      } catch {
        // Summary optional if unavailable
      }
      try {
        setGuestProject(
          hasGuestCookie() ? await workflowApi.getGuestProject() : null,
        );
      } catch {
        setGuestProject(null);
      }
    } catch (e) {
      if (e instanceof WorkflowApiError && e.status === 401) {
        setError("Please sign in again to access your workspace.");
      } else {
        setError(e instanceof Error ? e.message : "Could not load dashboard.");
      }
    }
  }, [showArchivedClients, statusFilter, projectSearch]);

  useEffect(() => {
    const initial = setTimeout(() => void loadAll(), 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void workflowApi
          .listNotifications(0, 50)
          .then((r) => setNotifications(r.items))
          .catch(() => undefined);
      }
    }, 25000);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [loadAll]);

  const clientById = useMemo(
    () => new Map(clients.map((c) => [c.id, c])),
    [clients],
  );

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.company ?? "").toLowerCase().includes(q),
    );
  }, [clients, clientSearch]);

  const filteredProjects = useMemo(() => {
    if (!clientFilter) return projects;
    if (clientFilter === "__unassigned__")
      return projects.filter((p) => !p.client_id);
    return projects.filter((p) => p.client_id === clientFilter);
  }, [projects, clientFilter]);

  async function handleCreateClient(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const name = String(fd.get("name") ?? "").trim();
    if (!name) return;
    setBusy(true);
    setNotice("");
    try {
      await workflowApi.createClient({
        name,
        company: String(fd.get("company") ?? "").trim(),
        email: String(fd.get("email") ?? "").trim(),
        phone: String(fd.get("phone") ?? "").trim(),
      });
      form.reset();
      setShowAddClient(false);
      setNotice("Client added.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create client.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateProject(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const clientId = String(fd.get("client_id") ?? "").trim();
    const name = String(fd.get("name") ?? "").trim();
    const originalRequest = String(fd.get("original_request") ?? "").trim();
    if (!name || !originalRequest) return;
    setBusy(true);
    setNotice("");
    try {
      const created = clientId
        ? await workflowApi.createProject(clientId, {
            name,
            original_request: originalRequest,
            description: String(fd.get("description") ?? "").trim(),
          })
        : await workflowApi.createUnassignedProject({
            name,
            original_request: originalRequest,
            description: String(fd.get("description") ?? "").trim(),
          });
      form.reset();
      setShowCreateProject(false);
      setPreselectedClientId("");
      setNotice("Project created.");
      await loadAll();
      onOpenProject(created);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create project.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleTransferGuest() {
    if (!guestProject || !transferConfirm) return;
    setBusy(true);
    setError("");
    try {
      await workflowApi.transferGuestProject(guestProject.id, true);
      setGuestProject(null);
      setTransferConfirm(false);
      setNotice("Guest project moved to your account.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Transfer failed.");
    } finally {
      setBusy(false);
    }
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <section id="workspace" className="db-shell">
      <div className="db-top">
        <div>
          <h2>{t("dashboard")}</h2>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <LanguageSwitcher compact />
          <button
            type="button"
            className="studio-btn studio-btn-primary"
            onClick={onGuestWorkspace}
          >
            {t("newRequest")}
          </button>
          <button
            type="button"
            className="studio-btn"
            onClick={() => void loadAll()}
            disabled={busy}
          >
            {t("refresh")}
          </button>
        </div>
      </div>

      {/* Compact non-dominating summary strip */}
      <div className="db-summary-strip">
        <span>
          <strong>{summary?.clients ?? clients.length}</strong> {t("clientsLabel")}
        </span>
        <span>
          <strong>{projects.filter((p) => p.status === "Active").length}</strong>{" "}
          {t("activeProjects")}
        </span>
        <span>
          <strong>{summary?.responses ?? 0}</strong> {t("awaitingResponses")}
        </span>
        <span>
          <strong>{summary?.attention ?? 0}</strong> {t("needAttention")}
        </span>
      </div>

      {error && <div className="studio-banner" role="alert">{error}</div>}
      {notice && <div className="studio-banner studio-banner-ok" role="status">{notice}</div>}

      {guestProject && (
        <div className="studio-banner" style={{ marginBottom: 20 }}>
          <strong>Transfer temporary guest project: {guestProject.name}</strong>
          <p style={{ margin: "6px 0" }}>
            Move it into your account to keep its history and revoke pending guest links.
          </p>
          <label style={{ display: "inline-flex", gap: 8, alignItems: "center", marginRight: 16 }}>
            <input
              type="checkbox"
              checked={transferConfirm}
              onChange={(e) => setTransferConfirm(e.target.checked)}
            />
            Confirm transfer
          </label>
          <button
            type="button"
            className="studio-btn studio-btn-primary"
            disabled={!transferConfirm || busy}
            onClick={() => void handleTransferGuest()}
          >
            Transfer project
          </button>
        </div>
      )}

      {/* EXACTLY 4 primary tabs */}
      <nav className="db-tabs" aria-label="Dashboard sections">
        {(
          [
            ["overview", t("overview")],
            ["projects", t("projects")],
            ["notifications", `${t("notifications")} (${unreadCount})`],
            ["profile", t("profile")],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className="studio-nav-btn"
            aria-current={tab === key ? "page" : undefined}
            onClick={() => setTab(key)}
          >
            {key === "notifications" && <Bell size={15} />}
            {label}
          </button>
        ))}
      </nav>

      {/* TAB 1: OVERVIEW — VISUAL CLIENT COLLECTION */}
      {tab === "overview" && (
        <section aria-label="Client collection">
          <div className="db-toolbar">
            <div style={{ display: "flex", gap: 10, alignItems: "center", flex: "1 1 280px", maxWidth: 420 }}>
              <Search size={17} />
              <input
                placeholder={t("searchClients")}
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
                style={{ margin: 0 }}
              />
            </div>
            <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <label style={{ display: "inline-flex", gap: 6, alignItems: "center", fontSize: "0.9rem" }}>
                <input
                  type="checkbox"
                  checked={showArchivedClients}
                  onChange={(e) => setShowArchivedClients(e.target.checked)}
                />
                Show archived
              </label>
              <button
                type="button"
                className="studio-btn studio-btn-primary"
                onClick={() => setShowAddClient((s) => !s)}
              >
                <Plus size={16} /> {t("addClient")}
              </button>
            </div>
          </div>

          {showAddClient && (
            <form
              onSubmit={handleCreateClient}
              style={{
                background: "#fff",
                border: "1px solid var(--line)",
                borderRadius: 16,
                padding: 20,
                marginBottom: 24,
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: 12,
                alignItems: "end",
              }}
            >
              <input name="name" placeholder="Client name *" required />
              <input name="company" placeholder="Company or business" />
              <input name="email" type="email" placeholder="Client email" />
              <input name="phone" placeholder="Phone (optional)" />
              <button type="submit" className="studio-btn studio-btn-primary" disabled={busy}>
                Save client
              </button>
            </form>
          )}

          {showCreateProject && (
            <form
              onSubmit={handleCreateProject}
              style={{
                background: "#fff",
                border: "1px solid var(--line)",
                borderRadius: 16,
                padding: 20,
                marginBottom: 24,
                display: "grid",
                gap: 12,
              }}
            >
              <strong>Create project</strong>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
                <select name="client_id" defaultValue={preselectedClientId}>
                  <option value="">Standalone (no client yet)</option>
                  {clients
                    .filter((c) => !c.archived_at)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
                <input name="name" placeholder="Project name *" required />
              </div>
              <textarea
                name="original_request"
                rows={3}
                required
                placeholder="Paste the client's original request in any language…"
              />
              <div style={{ display: "flex", gap: 10 }}>
                <button type="submit" className="studio-btn studio-btn-primary" disabled={busy}>
                  Create & open project
                </button>
                <button
                  type="button"
                  className="studio-btn studio-btn-ghost"
                  onClick={() => setShowCreateProject(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {filteredClients.length === 0 ? (
            <div style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 18, padding: 36, textAlign: "center" }}>
              <h3 style={{ font: "600 28px/1.2 var(--serif)", margin: "0 0 8px" }}>
                {t("noClientsTitle")}
              </h3>
              <p style={{ color: "#5b382f", margin: "0 0 18px" }}>
                {t("noClientsBody")}
              </p>
              <button
                type="button"
                className="studio-btn studio-btn-primary"
                onClick={() => setShowAddClient(true)}
              >
                <Plus size={16} /> {t("addClient")}
              </button>
            </div>
          ) : (
            <div className="db-client-grid">
              {filteredClients.map((c) => {
                const cProjects = projects.filter((p) => p.client_id === c.id);
                return (
                  <article key={c.id} className="db-client-card">
                    <div
                      className="db-client-cover"
                      style={{ background: clientCoverGradient(c.name, c.company), alignItems: "center" }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        {clientDomainArtwork(c.name, c.company)}
                        <span className="db-client-initials">{initials(c.name)}</span>
                      </div>
                      <span className="db-client-count">
                        {cProjects.length} project{cProjects.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div className="db-client-body">
                      <div>
                        <h3 className="db-client-title">{c.name}</h3>
                        <p className="db-client-sub">
                          {[c.company, c.email].filter(Boolean).join(" · ") || "Client workspace"}
                        </p>
                      </div>

                      <div className="db-client-projects">
                        {cProjects.slice(0, 4).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            className="db-proj-pill"
                            onClick={() => onOpenProject(p)}
                          >
                            <span>{p.name}</span>
                            <span style={{ fontSize: "0.8rem", color: "#6b4136" }}>
                              {p.status} · v{p.current_version_number}
                            </span>
                          </button>
                        ))}
                        {cProjects.length === 0 && (
                          <span style={{ fontSize: "0.875rem", color: "#6b4136" }}>
                            No projects yet.
                          </span>
                        )}
                      </div>

                      <div style={{ display: "flex", gap: 8, marginTop: "auto", paddingTop: 10, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="studio-btn"
                          style={{ flex: 1 }}
                          onClick={() => {
                            setPreselectedClientId(c.id);
                            setShowCreateProject(true);
                          }}
                        >
                          <Plus size={14} /> {t("newProject")}
                        </button>
                        <button
                          type="button"
                          className="studio-btn studio-btn-ghost"
                          onClick={async () => {
                            await workflowApi.updateClient(c.id, {
                              archived: !c.archived_at,
                            });
                            await loadAll();
                          }}
                        >
                          {c.archived_at ? (
                            <>
                              <RotateCcw size={14} /> Restore
                            </>
                          ) : (
                            <>
                              <Archive size={14} /> Archive
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: PROJECTS — STRUCTURED TABLE */}
      {tab === "projects" && (
        <section aria-label="All projects">
          <div className="db-toolbar">
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <input
                placeholder={t("searchProjects")}
                value={projectSearch}
                onChange={(e) => setProjectSearch(e.target.value)}
                style={{ width: 260, margin: 0 }}
              />
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{ width: "auto", margin: 0 }}
              >
                <option value="">All statuses</option>
                <option value="Active">Active</option>
                <option value="Completed">Completed</option>
                <option value="Archived">Archived</option>
              </select>
              <select
                aria-label="Filter by client"
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value)}
                style={{ width: "auto", margin: 0 }}
              >
                <option value="">All clients</option>
                <option value="__unassigned__">Standalone (unassigned)</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="studio-btn studio-btn-primary"
              onClick={() => {
                setPreselectedClientId("");
                setShowCreateProject(true);
                setTab("overview");
              }}
            >
              <Plus size={16} /> {t("newProject")}
            </button>
          </div>

          <div className="db-table-wrap">
            <table className="db-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Client</th>
                  <th>Status</th>
                  <th>Version</th>
                  <th>Responses</th>
                  <th>Updated</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredProjects.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: "center", color: "#5b382f", padding: 28 }}>
                      {t("noProjects")}
                    </td>
                  </tr>
                ) : (
                  filteredProjects.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.name}</strong></td>
                      <td>
                        {p.client_id
                          ? clientById.get(p.client_id)?.name ?? "Client"
                          : "Standalone"}
                      </td>
                      <td>{p.status}</td>
                      <td>v{p.current_version_number}</td>
                      <td>{p.client_response_status || "Pending"}</td>
                      <td>{new Date(p.updated_at).toLocaleDateString()}</td>
                      <td style={{ display: "flex", gap: 8 }}>
                        <button
                          type="button"
                          className="studio-btn"
                          style={{ minHeight: 38, padding: "0 12px" }}
                          onClick={() => onOpenProject(p)}
                        >
                          <FolderOpen size={14} /> {t("openProject")}
                        </button>
                        {p.status === "Active" ? (
                          <>
                            <button
                              type="button"
                              className="studio-btn studio-btn-ghost"
                              onClick={async () => {
                                await workflowApi.updateProject(p.id, { status: "Completed" });
                                await loadAll();
                              }}
                            >
                              <CheckCircle2 size={14} />
                            </button>
                            <button
                              type="button"
                              className="studio-btn studio-btn-ghost"
                              onClick={async () => {
                                await workflowApi.updateProject(p.id, { status: "Archived" });
                                await loadAll();
                              }}
                            >
                              <Archive size={14} />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="studio-btn studio-btn-ghost"
                            onClick={async () => {
                              await workflowApi.updateProject(p.id, { status: "Active" });
                              await loadAll();
                            }}
                          >
                            <RotateCcw size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: NOTIFICATIONS — ACTIONABLE */}
      {tab === "notifications" && (
        <section aria-label="Notifications">
          {!notifications.length ? (
            <div style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 16, padding: 32, textAlign: "center", color: "#5b382f" }}>
              {t("noNotifications")}
            </div>
          ) : (
            <div style={{ border: "1px solid var(--line)", borderRadius: 16, overflow: "hidden" }}>
              {notifications.map((n) => {
                const targetProject = projects.find((p) => p.id === n.project_id);
                return (
                  <div
                    key={n.id}
                    className="db-notif-row"
                    data-unread={!n.is_read}
                    onClick={async () => {
                      if (!n.is_read) {
                        await workflowApi.markNotificationRead(n.id);
                        setNotifications((prev) =>
                          prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)),
                        );
                      }
                      if (targetProject) onOpenProject(targetProject);
                    }}
                  >
                    <div>
                      <strong>{n.title}</strong>
                      <p style={{ margin: "4px 0 2px", color: "#4d2e26" }}>{n.message}</p>
                      <span style={{ fontSize: "0.85rem", color: "#6b4136" }}>
                        {targetProject ? `${targetProject.name} · ` : ""}
                        {new Date(n.created_at).toLocaleString()}
                      </span>
                    </div>
                    {!n.is_read && (
                      <button
                        type="button"
                        className="studio-btn"
                        onClick={async (e) => {
                          e.stopPropagation();
                          await workflowApi.markNotificationRead(n.id);
                          await loadAll();
                        }}
                      >
                        {t("markRead")}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: PROFILE */}
      {tab === "profile" && profile && (
        <section aria-label="Profile">
          <form
            style={{
              background: "#fff",
              border: "1px solid var(--line)",
              borderRadius: 18,
              padding: 28,
              maxWidth: 640,
              display: "grid",
              gap: 16,
            }}
            onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const nextLang = String(fd.get("default_language") ?? "en") as LangCode;
              setBusy(true);
              try {
                const updated = await workflowApi.updateProfile({
                  full_name: String(fd.get("full_name") ?? ""),
                  business_name: String(fd.get("business_name") ?? ""),
                  default_language: nextLang,
                });
                setProfile(updated);
                setLang(nextLang);
                setNotice("Profile updated.");
              } catch (err) {
                setError(err instanceof Error ? err.message : "Update failed.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
              Email
              <input value={profile.email} disabled />
            </label>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
              Full name
              <input name="full_name" defaultValue={profile.full_name} />
            </label>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
              Business name
              <input name="business_name" defaultValue={profile.business_name} />
            </label>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
              {t("preferredLanguage")}
              <select name="default_language" defaultValue={profile.default_language}>
                <option value="en">English</option>
                <option value="te">తెలుగు (Telugu)</option>
                <option value="hi">हिन्दी (Hindi)</option>
                <option value="mr">मराठी (Marathi)</option>
                <option value="kn">ಕನ್ನಡ (Kannada)</option>
              </select>
            </label>
            <button
              type="submit"
              className="studio-btn studio-btn-primary"
              style={{ justifySelf: "start" }}
              disabled={busy}
            >
              {t("saveProfile")}
            </button>
          </form>
        </section>
      )}
    </section>
  );
}
