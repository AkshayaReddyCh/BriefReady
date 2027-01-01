import { useState } from "react";
import { MessagesSquare } from "lucide-react";
import { Landing } from "@/App";
import Workspace from "@/features/analysis/Workspace";
import { Dashboard, Login, Alerts, Pop } from "./Dashboard";
import { useStore, repository, write, updateProject } from "./repository";
import { scenarios, create, simulate } from "./scenarios";
import { id, activity, addScope, publish, type Project } from "./model";
import ProjectView from "./ProjectView";
import Portal from "./Portal";
import "./demo.css";
export default function Demo() {
  const db = useStore();
  const [owner, user] = useState(sessionStorage.getItem("br.user") ?? "");
  const account = db.accounts.find((a) => a.id === owner);
  const [visited, visit] = useState(false);
  const [page, show] = useState(
    sessionStorage.getItem("br.page") ?? (account ? "desk" : "home"),
  );
  const [popup, pop] = useState(""),
    [client, choose] = useState(""),
    [name, title] = useState(""),
    [target, select] = useState(""),
    [review, focus] = useState(false);
  const token = location.pathname.split("/")[2];
  if (location.pathname.startsWith("/respond/"))
    return <Portal token={token} />;
  const clients = db.clients.filter((c) => c.owner === account?.id);
  const projects = db.projects.filter((p) =>
    account ? clients.some((c) => c.id === p.client) : p.client === "guest",
  );
  const p = projects.find((x) => x.id === page);
  const samples = db.projects.filter((x) =>
    db.clients.some((c) => c.id === x.client && c.owner === "demo"),
  );
  const chosen =
    samples.find((x) => x.id === target) ??
    samples.find((x) => x.name === scenarios[0][0]) ??
    samples[0];
  function go(next: string) {
    visit(true);
    sessionStorage.setItem("br.page", next);
    show(next);
    pop("");
    focus(false);
    requestAnimationFrame(() => {
      if (next === "desk" && p)
        window.scrollTo(0, Number(sessionStorage.getItem("br.scroll") ?? 0));
      else if (!review) window.scrollTo(0, 0);
      if (next === "new" && !document.activeElement?.closest("#workspace"))
        document.querySelector("textarea")?.focus({ preventScroll: true });
    });
  }
  function login(key: string, next = key ? "desk" : "new") {
    sessionStorage.setItem("br.user", key);
    user(key);
    go(next);
  }
  function open(x: Project, apply = false) {
    if (page === "desk")
      sessionStorage.setItem("br.scroll", String(window.scrollY));
    updateProject(x.id, (r) => (r.opened = Date.now()));
    go(x.id);
    focus(apply);
  }
  function start(c: string) {
    choose(c);
    title("");
    go("new");
  }
  function run(source: string) {
    const key = account ? client || id() : "guest";
    const x = create(
      key,
      name.trim() ||
        scenarios.find((s) => s[1] === source)?.[0] ||
        (source.match(
          /website|dashboard|campaign|booking|menu|logo|application|design/i,
        )?.[0] ?? "Client") + " project",
      source,
    );
    write((s) => {
      if (account && !client)
        s.clients.push({ id: key, owner, name: "Personal projects" });
      s.projects.push(x);
    });
    open(x);
  }
  function reset() {
    if (confirm("Reset all local demo projects, accounts and links?")) {
      repository.reset();
      login("", "home");
    }
  }
  const home = page === "home";
  return (
    <div className={visited ? "demo returning" : "demo"}>
      <header id="home">
        <button className="logo" onClick={() => go("home")}>
          <MessagesSquare />
          BriefReady
        </button>
        <nav>
          {home ? (
            <>
              <a href="#about">About</a>
              <a href="#how">How it works</a>
            </>
          ) : (
            <button onClick={() => go("home")}>Home</button>
          )}
          {account ? (
            <>
              <button onClick={() => go("desk")}>Projects</button>
              <button onClick={() => pop("menu")}>{account.name} ▾</button>
            </>
          ) : (
            <button onClick={() => pop("auth")}>Sign In</button>
          )}
        </nav>
      </header>
      <button className="demoTag" onClick={() => pop("centre")}>
        Local demo · Explore
      </button>
      {home ? (
        <Landing start={() => (account ? go("desk") : start(""))} />
      ) : (
        <main className="studio">
          {account && (
            <div hidden={page !== "desk"}>
              <Dashboard
                account={account}
                clients={clients}
                projects={projects}
                open={open}
                start={start}
              />
            </div>
          )}
          {page === "new" && (
            <>
              {account && (
                <section className="desk">
                  <small>New project</small>
                  <label>
                    Client
                    <select
                      value={client}
                      onChange={(e) => choose(e.target.value)}
                    >
                      <option value="">New personal group</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Project name
                    <input
                      value={name}
                      onChange={(e) => title(e.target.value)}
                    />
                  </label>
                </section>
              )}
              <Workspace
                active
                demo={{
                  scenarios,
                  run,
                  title: account ? "New project" : "Guest workspace",
                }}
              />
              {!account && (
                <section className="desk">
                  <Alerts projects={projects} open={open} />
                  <h3>Guest history</h3>
                  {projects.map((x) => (
                    <button
                      className="projectLine"
                      key={x.id}
                      onClick={() => open(x)}
                    >
                      {x.data.interpretation} · {x.source.slice(0, 40)}
                    </button>
                  ))}
                </section>
              )}
            </>
          )}
          {p ? (
            <ProjectView
              key={p.id}
              project={p}
              client={clients.find((c) => c.id === p.client)?.name ?? "Guest"}
              rerun={(source) => {
                const next = create(
                  p.client,
                  p.name + " · revised request",
                  source,
                );
                write((s) => s.projects.push(next));
                open(next);
              }}
              review={review}
              back={() => go(account ? "desk" : "new")}
              update={(fn, event) =>
                updateProject(p.id, (x) => {
                  fn(x);
                  if (event) activity(x, event);
                })
              }
            />
          ) : (
            page !== "new" &&
            !(account && page === "desk") && (
              <button onClick={() => login("")}>
                Return to guest workspace
              </button>
            )
          )}
        </main>
      )}
      {popup === "auth" && (
        <Login db={db} account={account} login={login} close={() => pop("")} />
      )}
      {popup === "menu" && (
        <Pop title="Profile" close={() => pop("")}>
          <p>{account?.email}</p>
          <button onClick={() => pop("auth")}>Account settings</button> ·{" "}
          <button onClick={() => login("", "home")}>Sign out</button>
        </Pop>
      )}
      {popup === "centre" && (
        <Pop title="Demonstration centre" close={() => pop("")}>
          <p>
            Browser-only simulation. No live accounts, AI or cloud storage. Use
            fictional data.
          </p>
          <div className="actions">
            <button onClick={() => login("")}>Explore as Guest</button>
            <button className="primary" onClick={() => login("demo")}>
              Explore as Freelancer
            </button>
            {chosen && (
              <>
                <label>
                  Demo project
                  <select
                    value={chosen.id}
                    onChange={(e) => select(e.target.value)}
                  >
                    {samples.map((x) => (
                      <option value={x.id} key={x.id}>
                        {x.name} · {x.status}
                      </option>
                    ))}
                  </select>
                </label>
                <button onClick={() => login("demo", chosen.id)}>
                  Open project
                </button>
                <button
                  disabled={
                    !chosen.questions.length &&
                    !chosen.links.some((l) => l.status === "Pending")
                  }
                  onClick={() => {
                    let key = chosen.links.find(
                      (l) => l.status === "Pending",
                    )?.token;
                    if (!key)
                      updateProject(chosen.id, (x) => {
                        key = publish(x, x.questions);
                      });
                    window.open("/respond/" + key, "_blank", "noopener");
                  }}
                >
                  Explore as Client
                </button>
                <button
                  disabled={
                    !chosen.questions.length &&
                    !chosen.links.some((l) => l.status === "Pending")
                  }
                  onClick={() => {
                    updateProject(chosen.id, (x) => simulate(x));
                    login("demo", chosen.id);
                  }}
                >
                  Simulate client response
                </button>
                <button
                  onClick={() => {
                    updateProject(chosen.id, (x) =>
                      addScope(x, "Multilingual support"),
                    );
                    login("demo", chosen.id);
                  }}
                >
                  Simulate scope change
                </button>
              </>
            )}
            <button
              onClick={() => {
                if (confirm("Clear all guest analyses and links?")) {
                  write(
                    (s) =>
                      (s.projects = s.projects.filter(
                        (x) => x.client !== "guest",
                      )),
                  );
                  login("");
                }
              }}
            >
              Clear guest session
            </button>
            <button
              onClick={() => {
                if (confirm("Delete all local projects and their history?")) {
                  write((s) => (s.projects = []));
                  go("home");
                }
              }}
            >
              Delete demonstration history
            </button>
            <button onClick={reset}>Reset demonstration data</button>
          </div>
        </Pop>
      )}
    </div>
  );
}
