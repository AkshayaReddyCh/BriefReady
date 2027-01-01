import AccountMenu from "./features/authentication/Account";
import { restoreGuest } from "./services/auth";
import {
  AlignmentPortal,
  DesignApprovalPortal,
  QuestionnairePortal,
} from "./features/client-portal/PublicPortal";
import FreelancerDashboard from "./features/dashboard/FreelancerDashboard";
import ProjectWorkspace from "./features/projects/ProjectWorkspace";
import type { ProjectRow } from "./services/workflow";
import { lazy, Suspense, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowRight,
  MessagesSquare,
} from "lucide-react";
const AboutStory = lazy(() => import("./features/about/AboutStory"));
import developer from "./assets/illustrations/developer.png";
import client from "./assets/illustrations/owner.png";
import "./demo/demo.css";
import Workspace from "./features/analysis/Workspace";
const queryClient = new QueryClient();
const steps = [
  [
    "Paste a request",
    "Start with the client’s own words, in any mix of languages.",
    "“We need a booking site by Friday. Maybe take a deposit?”",
  ],
  [
    "Analyse requirements",
    "Separate firm commitments from open decisions.",
    "Confirmed · Booking site\nUndecided · Deposit",
  ],
  [
    "Review highlighted evidence",
    "Trace a finding back to the exact phrase that prompted it.",
    "“Maybe take a deposit?”",
  ],
  [
    "Clarify with the client",
    "Turn uncertainty into a question the client can answer.",
    "Should customers pay a deposit when booking?",
  ],
  [
    "Finalise the brief",
    "Review the agreed scope and deliverables together.",
    "Booking site due Friday. Customers pay on arrival.",
  ],
];
export function Landing({ start }: { start: () => void }) {
  const [step, set] = useState(0);
  return (
    <>
      <section className="hero">
        <svg
          aria-hidden="true"
          className="sky"
          viewBox="0 0 1440 480"
          preserveAspectRatio="none"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
        >
          {Array.from({ length: 24 }, (_, i) => {
            const h = [
              195, 270, 220, 395, 249, 316, 155, 204, 142, 105, 127, 87, 110,
              134, 88, 168, 213, 176, 268, 356, 225, 292, 184, 263,
            ][i];
            return (
              <g
                key={i}
                transform={"translate(" + i * 60 + " " + (480 - h) + ")"}
              >
                <path
                  d={
                    "M1 " +
                    h +
                    " L2 22 11 21 12 10 48 9 49 22 59 21 60 " +
                    h +
                    " M48 22L49 " +
                    h +
                    " M3 27L59 26"
                  }
                />
                {h > 300 && (
                  <path d="M16 9V-9H22L30 -44 31 -72 32 -44 39 -10H44V9 M25 -9V8 M35 -9V8" />
                )}
                {Array.from({ length: Math.floor((h - 32) / 20) }, (_, j) => (
                  <path
                    key={j}
                    transform={"translate(0 " + (32 + j * 20) + ")"}
                    d="M10 0v10m9 -10v10m10 -10v10m10 -10v10m15 -10v10"
                  />
                ))}
              </g>
            );
          })}
        </svg>
        <figure className="developer" aria-hidden>
          <img src={developer} alt="" />
          <svg viewBox="0 0 100 100">
            <path
              className="code"
              stroke="#fff8f1"
              strokeWidth=".45"
              d="M27 33h7"
            />
            <path className="cursor" stroke="#fff8f1" d="M35 32v2" />
          </svg>
        </figure>
        <div className="intro">
          <svg
            className="flight"
            aria-hidden
            viewBox="0 0 300 80"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path
              strokeDasharray="5 5"
              d="M8 62Q68 70 108 39C155 3 145 77 112 56S148 14 199 29"
            />
            <path
              strokeLinejoin="round"
              fill="#fff0df"
              d="M197 24L259 7 222 52 217 34 197 24ZM217 34L259 7 227 39M217 34L216 46 222 52"
            />
          </svg>
          <h1>BriefReady</h1>
          <p>Make sure you both mean the same thing.</p>
          <div className="purpose">
            Turn client messages into clear questions and an agreed project
            brief.
          </div>
          <button className="primary" onClick={start}>
            Get Started <ArrowRight />
          </button>
        </div>
        <figure className="client" aria-hidden>
          <img src={client} alt="" />
        </figure>
        <a className="scroll" href="#about" aria-label="Scroll to About">
          <ArrowDown />
        </a>
      </section>
      <Suspense fallback={<section id="about" style={{ padding: "80px 6%", textAlign: "center" }}>Loading BriefReady story…</section>}>
        <AboutStory start={start} />
      </Suspense>
      <section id="how">
        <h2>How it works</h2>
        <div className="columns">
          <div>
            {steps.map(([name], i) => (
              <button
                key={name}
                aria-pressed={step === i}
                onClick={() => set(i)}
              >
                0{i + 1}　{name}
              </button>
            ))}
          </div>
          <article aria-live="polite">
            <small>Booking site · Example {step + 1}/5</small>
            <h3>{steps[step][2]}</h3>
            {steps[step][1]}
          </article>
        </div>
        <button className="primary" onClick={start}>
          Get Started <ArrowRight />
        </button>
      </section>
    </>
  );
}
const Demo =
  import.meta.env.DEV &&
  (location.pathname === "/preview" ||
    location.pathname.startsWith("/respond/"))
    ? lazy(() => import("./demo/Demo"))
    : null;
export default function App() {
  if (location.pathname === "/questionnaire") {
    return (
      <QueryClientProvider client={queryClient}>
        <header id="home">
          <a className="logo" href="/">
            <MessagesSquare />
            BriefReady
          </a>
        </header>
        <main>
          <QuestionnairePortal />
        </main>
      </QueryClientProvider>
    );
  }
  if (location.pathname === "/alignment") {
    return (
      <QueryClientProvider client={queryClient}>
        <header id="home">
          <a className="logo" href="/">
            <MessagesSquare />
            BriefReady
          </a>
        </header>
        <main>
          <AlignmentPortal />
        </main>
      </QueryClientProvider>
    );
  }
  if (location.pathname === "/design") {
    return (
      <QueryClientProvider client={queryClient}>
        <header id="home">
          <a className="logo" href="/">
            <MessagesSquare />
            BriefReady
          </a>
        </header>
        <main>
          <DesignApprovalPortal />
        </main>
      </QueryClientProvider>
    );
  }
  return Demo ? (
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={<p>Opening local demo…</p>}>
        <Demo />
      </Suspense>
    </QueryClientProvider>
  ) : (
    <Live />
  );
}
function Live() {
  const [account, setAccount] = useState<{ id: string; email: string } | null>(
    null,
  );
  const [sessionNote, setNote] = useState("");
  const [view, setView] = useState<"home" | "workspace" | "dashboard" | "project">("home");
  const [openProject, setOpenProject] = useState<ProjectRow | null>(null);

  function startWorkspace() {
    setView("workspace");
    go("workspace");
    if (!account)
      void restoreGuest()
        .then(() => setNote(""))
        .catch(() =>
          setNote("Guest session unavailable. Work stays in this tab."),
        );
  }
  const active = view !== "home";
  function go(id: string) {
    document.querySelector(".hero")?.classList.add("visited");
    history.replaceState(null, "", location.pathname + location.search);
    if (id === "home") setView("home");
    requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView();
      if (id === "workspace")
        document
          .querySelector<HTMLElement>("#overviewTitle, #source")
          ?.focus({ preventScroll: true });
    });
  }
  return (
    <QueryClientProvider client={queryClient}>
      <header id="home">
        <button className="logo" onClick={() => go("home")}>
          <MessagesSquare />
          BriefReady
        </button>
        <nav>
          {active ? (
            <button onClick={() => go("home")}>Home</button>
          ) : (
            <>
              <a href="#about">About</a>
              <a href="#how">How it works</a>
            </>
          )}
          {account && (
            <button
              onClick={() => {
                setOpenProject(null);
                setView("dashboard");
                document.querySelector(".hero")?.classList.add("visited");
              }}
            >
              Dashboard
            </button>
          )}
          <AccountMenu
            account={account}
            change={(next) => {
              setAccount(next);
              if (!next && (view === "dashboard" || view === "project")) {
                setOpenProject(null);
                setView("home");
              }
            }}
            guest={() => {
              if (account) {
                setOpenProject(null);
                setView("dashboard");
                document.querySelector(".hero")?.classList.add("visited");
              } else {
                startWorkspace();
              }
            }}
          />
        </nav>
      </header>
      <main>
        <div hidden={active}>
          <Landing start={startWorkspace} />
        </div>
        {view === "dashboard" && account && (
          <FreelancerDashboard
            onOpenProject={(p) => {
              setOpenProject(p);
              setView("project");
            }}
            onGuestWorkspace={() => setView("workspace")}
          />
        )}
        {view === "project" && openProject && (
          <ProjectWorkspace
            initialProject={openProject}
            onBack={() => {
              setOpenProject(null);
              setView("dashboard");
            }}
          />
        )}
        <div hidden={view !== "workspace"}>
          <Workspace
            key={account?.id ?? "guest"}
            active={view === "workspace"}
            account={account}
            accountLabel={
              account ? "Freelancer workspace" : sessionNote || undefined
            }
          />
        </div>
      </main>
    </QueryClientProvider>
  );
}
