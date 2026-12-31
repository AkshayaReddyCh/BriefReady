import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowRight,
  MessagesSquare,
  MessageCircleMore,
} from "lucide-react";
import developer from "./assets/illustrations/developer.png";
import client from "./assets/illustrations/client.png";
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
function Landing({ start }: { start: () => void }) {
  const [step, set] = useState(0);
  return (
    <>
      <section className="hero">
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
          <button className="primary" onClick={start}>
            Get Started <ArrowRight />
          </button>
        </div>
        <figure className="client" aria-hidden>
          <img src={client} alt="" />
          <MessageCircleMore />
          <span />
        </figure>
        <a className="scroll" href="#about" aria-label="Scroll to About">
          <ArrowDown />
        </a>
      </section>
      <section id="about">
        <small>About BriefReady</small>
        <h2>“Just a simple website.”</h2>
        <p>
          Does that include bookings? Who writes the copy? A short message can
          leave you and your client picturing very different projects.
        </p>
        <p>
          BriefReady shows what’s confirmed, points back to the client’s words
          and helps you ask what’s missing. You both get a brief you can check
          before work begins.
        </p>
      </section>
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
export default function App() {
  const [active, set] = useState(false);
  function go(id: string) {
    document.querySelector(".hero")?.classList.add("visited");
    history.replaceState(null, "", location.pathname + location.search);
    set(id === "workspace");
    requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView();
      if (id === "workspace")
        document.querySelector("textarea")?.focus({ preventScroll: true });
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
            <>
              <button onClick={() => go("home")}>Home</button>
              <button disabled title="Authentication coming soon">
                Sign In
              </button>
            </>
          ) : (
            <>
              <a href="#about">About</a>
              <a href="#how">How it works</a>
            </>
          )}
        </nav>
      </header>
      <main>
        <div hidden={active}>
          <Landing start={() => go("workspace")} />
        </div>
        <div hidden={!active}>
          <Workspace active={active} />
        </div>
      </main>
    </QueryClientProvider>
  );
}
