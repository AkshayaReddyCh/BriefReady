import { useState, useEffect, useRef, type ReactNode } from "react";
import { write } from "./repository";
import {
  id,
  linkStatus,
  unresolved,
  metrics,
  type Account,
  type Project,
  type Store,
} from "./model";
export function Pop({
  close,
  children,
  title,
}: {
  close: () => void;
  children: ReactNode;
  title: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const n = ref.current!;
    n.showModal();
    return () => n.close();
  }, []);
  return (
    <dialog className="pop" aria-label={title} ref={ref} onCancel={close}>
      <div className="row top">
        <h3>{title}</h3>
        <button onClick={close}>Close</button>
      </div>
      <div className="sheet">{children}</div>
    </dialog>
  );
}
export function Login({
  db,
  account,
  login,
  close,
}: {
  db: Store;
  account?: Account;
  login: (a: string) => void;
  close: () => void;
}) {
  const [mode, set] = useState(account ? "Account settings" : "Sign in"),
    [error, report] = useState(""),
    [busy, wait] = useState(false),
    [visible, toggle] = useState(false);
  const signup = mode === "Sign up",
    forgot = mode === "Forgot password";
  return (
    <Pop title={mode} close={close}>
      <p>
        Local simulation only. Use a fictional email. No passwords are
        collected.
      </p>
      <form
        key={mode}
        onSubmit={(e) => {
          e.preventDefault();
          const values = new FormData(e.currentTarget),
            email = String(values.get("email")).trim().toLowerCase(),
            name = String(values.get("name")).trim();
          const existing = db.accounts.find((a) => a.email === email);
          if ((signup || account) && !name) return report("Enter a name.");
          if ((signup || account) && existing && existing.id !== account?.id)
            return report("That address already has a demo account.");
          if (forgot)
            return report(
              "Reset simulated. No email sent. Use the demo passphrase to return.",
            );
          if (!account && !signup && !existing)
            return report("No local account found. Sign up or try the demo.");
          wait(true);
          const key = account?.id ?? existing?.id ?? id();
          if (account || signup)
            write((s) => {
              s.accounts = s.accounts.filter((a) => a.id !== key);
              s.accounts.push({ id: key, email, name });
            });
          if (account) login(key);
          else setTimeout(() => login(key), 300);
        }}
      >
        {(signup || account) && (
          <label>
            Display name
            <input name="name" required defaultValue={account?.name} />
          </label>
        )}
        <label>
          Email
          <input
            name="email"
            type="email"
            required
            pattern=".+@.+[.].+"
            defaultValue={account?.email}
          />
        </label>
        {!forgot && !account && (
          <>
            <label>
              Demo password
              <input
                type={visible ? "text" : "password"}
                value="brief-demo"
                readOnly
                autoComplete="off"
              />
            </label>
            <button type="button" onClick={() => toggle(!visible)}>
              {visible ? "Hide" : "Show"} password
            </button>
          </>
        )}
        <p role="status">{error}</p>
        <button className="primary" disabled={busy}>
          {busy
            ? "Opening…"
            : account
              ? "Save settings"
              : forgot
                ? "Simulate reset"
                : mode}
        </button>
      </form>
      {!account && (
        <>
          <div className="row">
            {["Sign in", "Sign up", "Forgot password"]
              .filter((x) => x !== mode)
              .map((x) => (
                <button
                  key={x}
                  onClick={() => {
                    set(x);
                    report("");
                  }}
                >
                  {x}
                </button>
              ))}
          </div>
          <button onClick={() => login("demo")}>Demo freelancer login</button> ·{" "}
          <button onClick={() => login("")}>Continue as guest</button>
        </>
      )}
    </Pop>
  );
}
export function Alerts({
  projects,
  open,
}: {
  projects: Project[];
  open: (p: Project, review?: boolean) => void;
}) {
  return (
    <>
      {projects.map((p) => {
        const l = p.links.find((x) => x.status === "Client Updated");
        return (
          l && (
            <div key={p.id} className="notice row" role="status">
              <span>
                <b>Client Updated</b> · {p.name} ·{" "}
                {Object.keys(l.answers ?? {}).length} answers
              </span>
              <button onClick={() => open(p, true)}>
                Review Updated Details
              </button>
            </div>
          )
        );
      })}
    </>
  );
}
export function Dashboard({
  account,
  clients,
  projects,
  open,
  start,
}: {
  account: Account;
  clients: Store["clients"];
  projects: Project[];
  open: (p: Project, review?: boolean) => void;
  start: (client: string) => void;
}) {
  const [term, search] = useState(""),
    [filter, set] = useState("All"),
    [sort, order] = useState("Recent activity"),
    [editing, edit] = useState<string>();
  const client = clients.find((c) => c.id === editing);
  function matches(p: Project, k: string) {
    return (
      k === "All" ||
      p.status === k ||
      linkStatus(p) === k ||
      (k === "Needs Clarification" && !!unresolved(p).length)
    );
  }
  const recent = projects.slice().sort((a, b) => b.updated - a.updated);
  const includes = (s: string) => s.toLowerCase().includes(term.toLowerCase());
  const list = clients
    .map((c) => ({
      ...c,
      rows: recent
        .filter(
          (p) =>
            p.client === c.id &&
            matches(p, filter) &&
            (includes(c.name) || includes(p.name)),
        )
        .sort((a, b) =>
          sort === "Name"
            ? a.name.localeCompare(b.name)
            : b.updated - a.updated,
        ),
    }))
    .filter((c) => c.rows.length || (filter === "All" && includes(c.name)))
    .sort((a, b) =>
      sort === "Name"
        ? a.name.localeCompare(b.name)
        : (b.rows[0]?.updated ?? 0) - (a.rows[0]?.updated ?? 0),
    );
  return (
    <section className="desk">
      <small>Freelancer workspace · {clients.length} clients</small>
      <h2>Welcome, {account.name}.</h2>
      <div className="row actions">
        <button className="primary" onClick={() => start(clients[0]?.id ?? "")}>
          New analysis
        </button>
        <button onClick={() => edit("")}>+ New client</button>
        <button onClick={() => start(clients[0]?.id ?? "")}>
          + New project
        </button>
      </div>
      <Alerts projects={projects} open={open} />
      <div className="counts">
        {[
          "All",
          "Active",
          "Completed",
          "Pending",
          "Needs Clarification",
          "Client Updated",
          "Archived",
        ].map((k) => (
          <button key={k} aria-pressed={filter === k} onClick={() => set(k)}>
            <b>{projects.filter((p) => matches(p, k)).length}</b>
            {k === "All" ? "Total projects" : k}
          </button>
        ))}
      </div>
      <div className="search">
        <input
          type="search"
          placeholder="Search clients or projects"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Sort"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          <option>Recent activity</option>
          <option>Name</option>
        </select>
      </div>
      {!list.length && (
        <p>No matching projects. Try another filter or create a client.</p>
      )}
      {list.map((c) => (
        <section key={c.id} className="group">
          <div className="row">
            <h3>{c.name}</h3>
            <div className="row">
              <button onClick={() => start(c.id)}>+ Project</button>
              <button onClick={() => edit(c.id)}>Edit client</button>
              <button
                onClick={() => {
                  if (
                    confirm(
                      "Delete " +
                        c.name +
                        " and all their local projects and links?",
                    )
                  )
                    write((s) => {
                      s.clients = s.clients.filter((x) => x.id !== c.id);
                      s.projects = s.projects.filter((x) => x.client !== c.id);
                    });
                }}
              >
                Delete client
              </button>
            </div>
          </div>
          {c.rows.map((p) => (
            <button key={p.id} className="projectLine" onClick={() => open(p)}>
              <b>{p.name}</b>
              <span>{p.status}</span>
              <span>{linkStatus(p)}</span>
              <span>{metrics(p).overall}% ready →</span>
            </button>
          ))}
        </section>
      ))}
      <h3>Recently opened</h3>
      <div className="row">
        {projects
          .filter((p) => p.opened)
          .sort((a, b) => b.opened - a.opened)
          .slice(0, 4)
          .map((p) => (
            <button key={p.id} onClick={() => open(p)}>
              {p.name}
            </button>
          ))}
        {!projects.some((p) => p.opened) && "Open a project to see it here."}
      </div>
      <h3>Recent activity</h3>
      {recent.slice(0, 5).map((p) => (
        <p key={p.id}>
          {p.name} · {p.events[0]}
        </p>
      ))}
      {editing !== undefined && (
        <Pop
          title={client ? "Edit client" : "New client"}
          close={() => edit(undefined)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(
                new FormData(e.currentTarget).get("name"),
              ).trim();
              if (!name) return;
              write((s) => {
                if (client)
                  s.clients.find((x) => x.id === client.id)!.name = name;
                else s.clients.push({ name, id: id(), owner: account.id });
              });
              edit(undefined);
              search("");
              set("All");
            }}
          >
            <label>
              Client name
              <input required name="name" defaultValue={client?.name} />
            </label>
            <button className="primary">Save client</button>
          </form>
        </Pop>
      )}
    </section>
  );
}
