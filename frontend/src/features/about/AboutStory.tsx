import { useEffect, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  RotateCcw,
  Check,
  X,
  Mic,
  Languages,
  Send,
  FileText,
  Sparkles,
  LockKeyhole,
  Compass,
  Files,
} from "lucide-react";
import clientArt from "@/assets/illustrations/client.png";
import ownerArt from "@/assets/illustrations/owner.png";
import { CURATED_REFERENCES } from "../design-studio/referenceLibrary";
import { ReferencePreview } from "../design-studio/ReferencePreview";
import "./about.css";

const JUMP_LINKS = [
  ["#ab-problem", "Problem"],
  ["#ab-solution", "Solution"],
  ["#ab-workflow", "Workflow"],
  ["#ab-organized", "Organization"],
  ["#ab-language", "Languages"],
  ["#ab-play", "Play My Project"],
  ["#ab-align", "Alignment"],
  ["#ab-design", "Design Studio"],
  ["#ab-brief", "Final Brief"],
  ["#ab-access", "Who uses it"],
  ["#ab-diff", "Difference"],
];

const PHRASES = [
  { id: "bakery", text: "bakery website", kind: "confirmed", label: "Confirmed", note: "Website for the bakery business." },
  { id: "products", text: "see our products", kind: "confirmed", label: "Confirmed", note: "Product showcase page showing cakes and items." },
  { id: "ordering", text: "don't need online ordering", kind: "excluded", label: "Not included", note: "Excluded from scope so checkout is never built by mistake." },
  { id: "payment", text: "should be a payment option", kind: "unclear", label: "Unclear", note: "Payment purpose is open — deposit, invoice, or in-store?" },
  { id: "modern", text: "modern", kind: "unclear", label: "Unclear", note: "Needs visual examples so both sides picture the same style." },
  { id: "soon", text: "soon", kind: "unclear", label: "Unclear", note: "Needs a concrete target date before committing." },
] as const;

const WORKFLOW_STEPS = [
  { n: 1, lane: "Freelancer", title: "Paste or speak the request", preview: "Freelancer types, pastes, or dictates in any language and clicks Analyse." },
  { n: 2, lane: "BriefReady", title: "Find clear, unclear & missing items", preview: "Separates confirmed scope, exclusions, conflicts, unclear words and missing budget or dates." },
  { n: 3, lane: "BriefReady", title: "Draft focused questions", preview: "Turns each open decision into plain-language options instead of long email threads." },
  { n: 4, lane: "Freelancer", title: "Review and edit questions", preview: "Reorder, adjust wording, or pick visual references before sharing." },
  { n: 5, lane: "Freelancer", title: "Share a secure link", preview: "Copy a compact link or open WhatsApp / Gmail with the message pre-filled." },
  { n: 6, lane: "Client", title: "Answer without an account", preview: "Client picks their language, answers functional questions and selects visual preferences." },
  { n: 7, lane: "Freelancer", title: "Receive Client Updated", preview: "Responses appear on the project with original questions shown beside each answer." },
  { n: 8, lane: "BriefReady", title: "Update analysis & save new version", preview: "Reanalyses responses and creates an immutable new version you can compare." },
  { n: 9, lane: "Client", title: "Align and approve both sides", preview: "Both freelancer and client independently review and approve the same proposal." },
  { n: 10, lane: "Freelancer", title: "Edit, copy & export the brief", preview: "Deliverables, exclusions, approved resolutions and visual direction in one document." },
] as const;

const MULTILANG = {
  en: { label: "English", q: "What should the payment option cover?", opts: ["Custom cake deposit", "Full invoice payment", "Not decided yet"] },
  te: { label: "తెలుగు", q: "చెల్లింపు ఎంపిక దేనిని కవర్ చేయాలి?", opts: ["కస్టమ్ కేక్ డిపాజిట్", "పూర్తి ఇన్‌వాయిస్ చెల్లింపు", "ఇంకా నిర్ణయించలేదు"] },
  hi: { label: "हिन्दी", q: "भुगतान विकल्प किसके लिए होना चाहिए?", opts: ["कस्टम केक डिपॉज़िट", "पूरा इनवॉइस भुगतान", "अभी तय नहीं है"] },
  mr: { label: "मराठी", q: "पेमेंट पर्याय कशासाठी असावा?", opts: ["कस्टम केक डिपॉझिट", "पूर्ण इनव्हॉइस पेमेंट", "अजून ठरलेले नाही"] },
  kn: { label: "ಕನ್ನಡ", q: "ಪಾವತಿ ಆಯ್ಕೆ ಯಾವುದಕ್ಕೆ ಇರಬೇಕು?", opts: ["ಕಸ್ಟಮ್ ಕೇಕ್ ಠೇವಣಿ", "ಪೂರ್ಣ ಇನ್‌ವಾಯ್ಸ್ ಪಾವತಿ", "ಇನ್ನೂ ನಿರ್ಧರಿಸಿಲ್ಲ"] },
} as const;

type LangKey = keyof typeof MULTILANG;

const ALIGN_FRAMES = [
  { t: "1. Answer privately", d: "Freelancer thinks booking requires a patient account. Client expects booking with just a phone number. Neither sees the other's answer yet." },
  { t: "2. Both views revealed", d: "Only after both submit do both interpretations appear side by side — no copying or anchoring." },
  { t: "3. Difference highlighted", d: "BriefReady flags the mismatch and its effect: login adds development work and changes patient friction." },
  { t: "4. Two separate signatures", d: "Proposed resolution: “Allow guest booking by phone OTP; accounts optional.” Both sign independently." },
];

export default function AboutStory({ start }: { start: () => void }) {
  const [activePhrase, setActivePhrase] = useState<string>("payment");
  const [wfStep, setWfStep] = useState(1);
  const [wfPlaying, setWfPlaying] = useState(false);
  const [lang, setLang] = useState<LangKey>("en");
  const [branchChoice, setBranchChoice] = useState<"yes" | "no" | "other" | "unsure">("yes");
  const [playNode, setPlayNode] = useState<"arrive" | "browse" | "payment" | "deposit" | "invoice">("payment");
  const [alignFrame, setAlignFrame] = useState(0);

  useEffect(() => {
    if (!wfPlaying) return;
    const t = setTimeout(() => {
      if (wfStep >= 10) setWfPlaying(false);
      else setWfStep((s) => s + 1);
    }, 2600);
    return () => clearTimeout(t);
  }, [wfPlaying, wfStep]);

  const currentWf = WORKFLOW_STEPS[wfStep - 1];
  const sampleDesignRefs = CURATED_REFERENCES.slice(0, 3);

  return (
    <div id="about" className="ab-root">
      {/* Slim jump navigation below the existing header — does not alter main nav */}
      <nav className="ab-jump" aria-label="About BriefReady sections">
        {JUMP_LINKS.map(([href, label]) => (
          <a key={href} href={href}>
            {label}
          </a>
        ))}
      </nav>

      <div className="ab-thread">
        {/* 1. OPENING */}
        <section className="ab-sec" aria-labelledby="ab-open-title">
          <div className="ab-sec-head">
            <span className="ab-eyebrow">About BriefReady</span>
            <h2 id="ab-open-title">Understand before you build. Agree before you commit.</h2>
            <p>
              “Just a simple website.” Does that include bookings? Who writes the copy?
              BriefReady closes this gap before work starts.
            </p>
          </div>

          <div className="ab-opening-grid">
            <div className="ab-mockup">
              <div className="ab-mockup-bar">What the client imagines</div>
              <div className="ab-mockup-body">
                <strong>Warm bakery site + easy deposit link</strong>
                <div className="ab-wire-row" style={{ width: "80%", background: "#ffd1b5" }} />
                <div className="ab-wire-row" style={{ width: "60%" }} />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <div style={{ height: 48, borderRadius: 8, background: "#f7decb" }} />
                  <div style={{ height: 48, borderRadius: 8, background: "#f7decb" }} />
                </div>
                <span style={{ fontSize: "0.9rem", color: "#5b382f" }}>
                  Custom cake enquiries · Pay deposit · Ready this month
                </span>
              </div>
            </div>

            <div className="ab-msg-center">
              <span className="ab-example-tag" style={{ background: "#ffd1b5", color: "#361d19" }}>
                Example client message
              </span>
              <blockquote>
                “I need a modern bakery website. Customers should be able to see our
                products. We don’t need online ordering, but there should be a payment
                option. I need it soon.”
              </blockquote>
            </div>

            <div className="ab-mockup">
              <div className="ab-mockup-bar">What the freelancer might build</div>
              <div className="ab-mockup-body">
                <strong>Minimal static menu page</strong>
                <div className="ab-wire-row" style={{ width: "55%", background: "#d6dde3" }} />
                <div className="ab-wire-row" style={{ width: "90%" }} />
                <div style={{ height: 48, borderRadius: 8, background: "#e7ecef" }} />
                <span style={{ fontSize: "0.9rem", color: "#5b382f" }}>
                  No payment screen · Plain grid · Delivered next quarter
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 2. THE PROBLEM */}
        <section id="ab-problem" className="ab-sec">
          <div className="ab-sec-head">
            <span className="ab-eyebrow">The problem</span>
            <h2>How one vague message grows into rework</h2>
            <p>Where assumptions begin: hidden guesses quietly branch into project risk.</p>
          </div>
          <div className="ab-panel">
            <div className="ab-branch-root">Unclear request</div>
            <div className="ab-branch-grid">
              {[
                "Misunderstood requirements",
                "Unnecessary assumptions",
                "Repeated conversations",
                "Scope creep",
                "Rework",
                "Missed expectations",
                "Disagreements on features & design",
                "Unhappy client",
              ].map((item) => (
                <div key={item} className="ab-branch-node">
                  {item}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. THE SOLUTION */}
        <section id="ab-solution" className="ab-sec">
          <div className="ab-sec-head">
            <span className="ab-eyebrow">The solution</span>
            <h2>From message to structured evidence</h2>
            <p>Select any highlighted phrase or finding to trace what is confirmed, excluded, unclear or missing.</p>
          </div>
          <div className="ab-panel ab-split-2">
            <div>
              <span className="ab-example-tag">Example · Tap a phrase</span>
              <p style={{ fontSize: "1.2rem", lineHeight: 1.9 }}>
                “I need a{" "}
                <button
                  type="button"
                  className="ab-phrase"
                  data-kind="unclear"
                  data-active={activePhrase === "modern"}
                  onClick={() => setActivePhrase("modern")}
                >
                  modern
                </button>{" "}
                <button
                  type="button"
                  className="ab-phrase"
                  data-kind="confirmed"
                  data-active={activePhrase === "bakery"}
                  onClick={() => setActivePhrase("bakery")}
                >
                  bakery website
                </button>
                . Customers should be able to{" "}
                <button
                  type="button"
                  className="ab-phrase"
                  data-kind="confirmed"
                  data-active={activePhrase === "products"}
                  onClick={() => setActivePhrase("products")}
                >
                  see our products
                </button>
                . We{" "}
                <button
                  type="button"
                  className="ab-phrase"
                  data-kind="excluded"
                  data-active={activePhrase === "ordering"}
                  onClick={() => setActivePhrase("ordering")}
                >
                  don’t need online ordering
                </button>
                , but there{" "}
                <button
                  type="button"
                  className="ab-phrase"
                  data-kind="unclear"
                  data-active={activePhrase === "payment"}
                  onClick={() => setActivePhrase("payment")}
                >
                  should be a payment option
                </button>
                . I need it{" "}
                <button
                  type="button"
                  className="ab-phrase"
                  data-kind="unclear"
                  data-active={activePhrase === "soon"}
                  onClick={() => setActivePhrase("soon")}
                >
                  soon
                </button>
                .”
              </p>
              <p style={{ color: "#5b382f", marginTop: 14 }}>
                Also detected when present: <strong>contradictions</strong>,{" "}
                <strong>dependencies</strong>, <strong>deliverables</strong> and{" "}
                <strong>original Unicode evidence</strong>.
              </p>
            </div>

            <div>
              {PHRASES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="ab-finding-btn"
                  data-active={activePhrase === p.id}
                  onClick={() => setActivePhrase(p.id)}
                >
                  <span>
                    <strong>{p.text}</strong>
                    <span style={{ display: "block", fontSize: "0.9rem", color: "#5b382f" }}>
                      {p.note}
                    </span>
                  </span>
                  <span className={`ab-badge ab-b-${p.kind}`}>{p.label}</span>
                </button>
              ))}
              <div className="ab-finding-btn" data-kind="suggested">
                <span>
                  <strong>Budget &amp; currency</strong>
                  <span style={{ display: "block", fontSize: "0.9rem", color: "#5b382f" }}>
                    No budget mentioned yet.
                  </span>
                </span>
                <span className="ab-badge ab-b-missing">Missing</span>
              </div>
              <div className="ab-finding-btn" data-kind="suggested">
                <span>
                  <strong>Mobile accessibility check</strong>
                  <span style={{ display: "block", fontSize: "0.9rem", color: "#5b382f" }}>
                    Helpful suggestion — never counted as confirmed scope.
                  </span>
                </span>
                <span className="ab-badge ab-b-suggested">Optional suggestion</span>
              </div>
            </div>
          </div>
        </section>

        {/* 4. WORKFLOW */}
        <section id="ab-workflow" className="ab-sec">
          <div className="ab-sec-head">
            <span className="ab-eyebrow">How it works</span>
            <h2>Three lanes, ten clear steps</h2>
            <p>One conversation, fewer repeats. Click any step to preview that moment.</p>
          </div>
          <div className="ab-panel">
            <div className="ab-workflow-lanes">
              {(["Freelancer", "BriefReady", "Client"] as const).map((lane) => (
                <div key={lane} className="ab-lane">
                  <div className="ab-lane-title">{lane}</div>
                  {WORKFLOW_STEPS.filter((s) => s.lane === lane).map((s) => (
                    <button
                      key={s.n}
                      type="button"
                      className="ab-step-btn"
                      aria-current={wfStep === s.n ? "step" : undefined}
                      onClick={() => {
                        setWfPlaying(false);
                        setWfStep(s.n);
                      }}
                    >
                      <span className="ab-step-num">{s.n}.</span>
                      <span>{s.title}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>

            <div className="ab-step-preview" aria-live="polite">
              <div style={{ maxWidth: 680 }}>
                <span className="ab-example-tag">
                  Step {currentWf.n} of 10 · {currentWf.lane}
                </span>
                <h3 style={{ font: "600 28px/1.2 var(--serif)", margin: "0 0 6px" }}>
                  {currentWf.title}
                </h3>
                <p style={{ margin: 0, color: "#4d2e26" }}>{currentWf.preview}</p>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="ab-pill"
                  disabled={wfStep === 1}
                  onClick={() => {
                    setWfPlaying(false);
                    setWfStep((s) => Math.max(1, s - 1));
                  }}
                >
                  <ChevronLeft size={16} /> Previous
                </button>
                <button
                  type="button"
                  className="ab-pill"
                  onClick={() => setWfPlaying((p) => !p)}
                >
                  {wfPlaying ? <Pause size={15} /> : <Play size={15} />}
                  {wfPlaying ? "Pause" : "Play"}
                </button>
                <button
                  type="button"
                  className="ab-pill"
                  disabled={wfStep === 10}
                  onClick={() => {
                    setWfPlaying(false);
                    setWfStep((s) => Math.min(10, s + 1));
                  }}
                >
                  Next <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 5. ORGANIZATION */}
        <section id="ab-organized" className="ab-sec">
          <div className="ab-sec-head">
            <span className="ab-eyebrow">Staying organized</span>
            <h2>Every client and version in one calm structure</h2>
            <p>Real project statuses and history — no scattered folders or lost chats.</p>
          </div>
          <div className="ab-org-tree">
            <div className="ab-org-box">
              <Compass size={22} />
              <h4>Dashboard</h4>
              <p>Counts, notifications, unread replies and quick access.</p>
            </div>
            <div className="ab-org-box">
              <Files size={22} />
              <h4>Clients</h4>
              <p>Organize multiple independent projects under each client.</p>
            </div>
            <div className="ab-org-box">
              <LockKeyhole size={22} />
              <h4>Project Statuses</h4>
              <ul className="ab-org-list">
                <li>Active</li>
                <li>Completed</li>
                <li>Archived (history kept)</li>
              </ul>
            </div>
            <div className="ab-org-box">
              <FileText size={22} />
              <h4>Inside Each Project</h4>
              <ul className="ab-org-list">
                <li>Client response tracking</li>
                <li>Version history &amp; comparison</li>
                <li>Activity history</li>
                <li>Project resources</li>
                <li>Deliverables checklist</li>
              </ul>
            </div>
          </div>
        </section>

        {/* 6. LANGUAGES & ADAPTIVE QUESTIONS */}
        <section id="ab-language" className="ab-sec">
          <div className="ab-sec-head">
            <span className="ab-eyebrow">Innovation · Multilingual</span>
            <h2>Speaks the client’s language</h2>
            <p>
              Paste or dictate in mixed languages. Switch questionnaire languages while keeping
              original evidence intact and answers preserved.
            </p>
          </div>
          <div className="ab-panel ab-split-2">
            <div>
              <div className="ab-lang-tabs" role="tablist" aria-label="Preview question language">
                {(Object.keys(MULTILANG) as LangKey[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className="ab-pill"
                    role="tab"
                    aria-selected={lang === k}
                    onClick={() => setLang(k)}
                  >
                    {MULTILANG[k].label}
                  </button>
                ))}
              </div>
              <div style={{ padding: 18, borderRadius: 14, background: "#fffaf5", border: "1px solid var(--line)" }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", color: "var(--rust)", fontWeight: 700, marginBottom: 8 }}>
                  <Languages size={18} /> Same canonical question ID · {MULTILANG[lang].label}
                </div>
                <strong style={{ fontSize: "1.15rem" }} dir="auto">
                  {MULTILANG[lang].q}
                </strong>
                <ul style={{ margin: "10px 0 0 20px" }}>
                  {MULTILANG[lang].opts.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
                <p style={{ marginTop: 12, fontSize: "0.9rem", color: "#5b382f" }}>
                  <Mic size={15} style={{ verticalAlign: "middle" }} /> Browser voice input supported.
                </p>
              </div>
            </div>

            <div>
              <span className="ab-example-tag">Adaptive branching example</span>
              <p style={{ marginTop: 0, fontWeight: 600 }}>
                Should customers place orders online?
              </p>
              <div className="ab-lang-tabs">
                {(
                  [
                    ["yes", "Yes"],
                    ["no", "No"],
                    ["other", "Other"],
                    ["unsure", "Not decided"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    className="ab-pill"
                    aria-pressed={branchChoice === k}
                    onClick={() => setBranchChoice(k)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div style={{ padding: 16, borderRadius: 12, background: "#fff5ec", borderLeft: "3px solid var(--rust)" }}>
                {branchChoice === "yes" && (
                  <>
                    <strong>Follow-up shown:</strong> How should customers pay and receive orders?
                  </>
                )}
                {branchChoice === "no" && (
                  <>
                    <strong>Follow-up suppressed:</strong> Checkout &amp; delivery questions stay hidden.
                  </>
                )}
                {branchChoice === "other" && (
                  <>
                    <strong>Custom answer box opens</strong> so the client can explain in their own words.
                  </>
                )}
                {branchChoice === "unsure" && (
                  <>
                    <strong>Marked open</strong> so the freelancer knows to revisit this decision before building.
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 7. PLAY MY PROJECT */}
        <section id="ab-play" className="ab-sec">
          <div className="ab-sec-head">
            <span className="ab-eyebrow">Innovation · Play My Project</span>
            <h2>Walk through the project before writing code</h2>
            <p>
              Confirmed steps are solid. Unresolved decisions pause playback. What-if paths
              are dashed and never change agreed scope.
            </p>
          </div>
          <div className="ab-play-box">
            <div className="ab-split-2" style={{ alignItems: "center" }}>
              <div style={{ textAlign: "center" }}>
                <img
                  src={clientArt}
                  alt="Customer walking through the project"
                  style={{ width: 170, margin: "0 auto", mixBlendMode: "multiply" }}
                />
                <div style={{ fontWeight: 700, marginTop: 6 }}>Customer (suggested role)</div>
              </div>
              <div>
                <div className="ab-route-line" aria-label="Sample project route">
                  <button
                    type="button"
                    className="ab-route-node"
                    data-state={playNode === "arrive" ? "active" : "confirmed"}
                    onClick={() => setPlayNode("arrive")}
                  >
                    1. Arrive
                  </button>
                  <span>→</span>
                  <button
                    type="button"
                    className="ab-route-node"
                    data-state={playNode === "browse" ? "active" : "confirmed"}
                    onClick={() => setPlayNode("browse")}
                  >
                    2. Browse products
                  </button>
                  <span>→</span>
                  <button
                    type="button"
                    className="ab-route-node"
                    data-state={playNode === "payment" ? "active" : "confirmed"}
                    onClick={() => setPlayNode("payment")}
                  >
                    3. Payment? (Paused)
                  </button>
                  <span className="ab-route-node" data-state="excluded" aria-disabled="true">
                    Online ordering (Not included)
                  </span>
                </div>

                <div style={{ padding: 20, borderRadius: 16, background: "#fff", border: "1px solid var(--line)" }}>
                  {playNode === "arrive" && (
                    <p style={{ margin: 0 }}>
                      <strong>Confirmed:</strong> Visitor opens the bakery website. Evidence: “bakery website”.
                    </p>
                  )}
                  {playNode === "browse" && (
                    <p style={{ margin: 0 }}>
                      <strong>Confirmed:</strong> Visitor views cakes and prices. Evidence: “see our products”.
                    </p>
                  )}
                  {playNode === "payment" && (
                    <>
                      <p style={{ margin: "0 0 12px" }}>
                        <strong>Paused — missing decision:</strong> Payment purpose is unclear because
                        online ordering is excluded. Try a <em>What-if (hypothetical)</em> branch:
                      </p>
                      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                        <button type="button" className="ab-route-node" data-state="whatif" onClick={() => setPlayNode("deposit")}>
                          What-if: Custom cake deposit
                        </button>
                        <button type="button" className="ab-route-node" data-state="whatif" onClick={() => setPlayNode("invoice")}>
                          What-if: Invoice link
                        </button>
                      </div>
                    </>
                  )}
                  {playNode === "deposit" && (
                    <>
                      <span className="ab-example-tag">What-if · Hypothetical — not agreed</span>
                      <p style={{ margin: "4px 0 12px" }}>
                        Customer sends an enquiry and pays a small deposit after confirmation. Scope stays unchanged.
                      </p>
                      <button type="button" className="ab-pill" onClick={() => setPlayNode("payment")}>
                        <RotateCcw size={15} /> Rewind to Payment?
                      </button>
                    </>
                  )}
                  {playNode === "invoice" && (
                    <>
                      <span className="ab-example-tag">What-if · Hypothetical — not agreed</span>
                      <p style={{ margin: "4px 0 12px" }}>
                        Bakery emails a manual invoice link for offline orders. Scope stays unchanged.
                      </p>
                      <button type="button" className="ab-pill" onClick={() => setPlayNode("payment")}>
                        <RotateCcw size={15} /> Rewind to Payment?
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 8. TWO-SIDED ALIGNMENT */}
        <section id="ab-align" className="ab-sec">
          <div className="ab-sec-head">
            <span className="ab-eyebrow">Innovation · Two-sided alignment</span>
            <h2>Agreement requires both sides</h2>
            <p>
              Example: account required vs. booking without registration. If the resolution
              changes, both approve again.
            </p>
          </div>
          <div className="ab-panel">
            <div className="ab-frames">
              {ALIGN_FRAMES.map((f, i) => (
                <button
                  key={f.t}
                  type="button"
                  className="ab-frame"
                  data-active={alignFrame === i}
                  style={{ textAlign: "left", cursor: "pointer" }}
                  onClick={() => setAlignFrame(i)}
                >
                  <strong style={{ display: "block", marginBottom: 6 }}>{f.t}</strong>
                  <span style={{ fontSize: "0.9375rem", color: "#4d2e26" }}>{f.d}</span>
                </button>
              ))}
            </div>
            <div style={{ borderTop: "1px solid var(--line)", paddingTop: 18 }}>
              <span className="ab-eyebrow">Traceability &amp; dependency chain</span>
              <div className="ab-chain">
                {["Message phrase", "Requirement", "Question", "Answer", "Approval", "Brief"].map((item, i, arr) => (
                  <span key={item} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <span className="ab-chain-step">{item}</span>
                    {i < arr.length - 1 && <span aria-hidden="true">→</span>}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 9. DESIGN ALIGNMENT STUDIO */}
        <section id="ab-design" className="ab-sec">
          <div className="ab-sec-head">
            <span className="ab-eyebrow">Design Alignment Studio</span>
            <h2>What to build + how it should look</h2>
            <p>
              Clients browse complete curated website references, mark likes/dislikes, add a
              reference link or choose “Not decided”, then both sides approve the visual direction.
            </p>
          </div>
          <div className="ab-mini-grid">
            {sampleDesignRefs.map((r) => (
              <div key={r.id} className="ab-mini-site">
                <ReferencePreview reference={r} size="card" />
                <div style={{ padding: "12px 16px" }}>
                  <strong>{r.name}</strong>
                  <span style={{ display: "block", fontSize: "0.9rem", color: "#5b382f" }}>
                    {r.tags[0]}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <p style={{ textAlign: "center", marginTop: 18, color: "#5b382f" }}>
            <Sparkles size={16} style={{ verticalAlign: "middle" }} />{" "}
            Independent live mixing (layout from A + colors from B + lettering from C):{" "}
            <strong>Coming soon</strong>.
          </p>
        </section>

        {/* 10. FINAL BRIEF */}
        <section id="ab-brief" className="ab-sec">
          <div className="ab-sec-head">
            <span className="ab-eyebrow">The final brief</span>
            <h2>One editable, copyable document</h2>
            <p>Pending decisions stay clearly marked until both parties agree.</p>
          </div>
          <div className="ab-panel ab-split-2">
            <ul className="ab-org-list">
              <li><strong>Objective</strong> &amp; confirmed requirements</li>
              <li><strong>Deliverables checklist</strong> &amp; project resources</li>
              <li><strong>Out of scope</strong> (e.g. online ordering excluded)</li>
              <li><strong>Pending decisions</strong> &amp; constraints</li>
            </ul>
            <ul className="ab-org-list">
              <li><strong>Client responses</strong> &amp; approved resolutions</li>
              <li><strong>Visual direction</strong> (when agreed)</li>
              <li><strong>Acceptance criteria</strong> — agreed vs. suggested kept separate</li>
              <li><strong>Agreement status</strong> &amp; version number</li>
            </ul>
          </div>
        </section>

        {/* 11. WHO CAN USE IT */}
        <section id="ab-access" className="ab-sec">
          <div className="ab-sec-head">
            <span className="ab-eyebrow">Who can use it</span>
            <h2>Three doors, clear permissions</h2>
            <p>Start without friction as a guest, organize saved work as a freelancer, or reply via a private link.</p>
          </div>
          <div className="ab-doors">
            <div className="ab-door">
              <h3>Guest</h3>
              <p><strong>Enter:</strong> Start directly</p>
              <p><strong>Account:</strong> None</p>
              <p><strong>Projects:</strong> Kept 72 hours</p>
            </div>
            <div className="ab-door">
              <h3>Freelancer</h3>
              <p><strong>Enter:</strong> Google or email (+ password recovery)</p>
              <p><strong>Account:</strong> Yes</p>
              <p><strong>Projects:</strong> Saved on dashboard</p>
            </div>
            <div className="ab-door">
              <h3>Client</h3>
              <p><strong>Enter:</strong> Secure link</p>
              <p><strong>Account:</strong> None</p>
              <p><strong>Projects:</strong> Only the shared questions &amp; approvals</p>
            </div>
          </div>

          <div className="ab-perm-wrap">
            <table className="ab-perm">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Guest</th>
                  <th>Freelancer</th>
                  <th>Client</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Analyze requests", true, true, false],
                  ["Edit questions & share links", true, true, false],
                  ["Answer shared questionnaire", false, false, true],
                  ["Approve decisions / visual direction", true, true, true],
                  ["Manage clients & dashboard", false, true, false],
                  ["View version & activity history", true, true, false],
                ].map(([label, g, f, c]) => (
                  <tr key={label as string}>
                    <td>{label}</td>
                    <td>{g ? <><Check size={16} aria-label="Yes" /> Yes</> : <><X size={16} aria-label="No" /> No</>}</td>
                    <td>{f ? <><Check size={16} aria-label="Yes" /> Yes</> : <><X size={16} aria-label="No" /> No</>}</td>
                    <td>{c ? <><Check size={16} aria-label="Yes" /> Yes</> : <><X size={16} aria-label="No" /> No</>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 12. HOW EASY IT IS */}
        <section className="ab-sec">
          <div className="ab-sec-head">
            <span className="ab-eyebrow">Simple flow</span>
            <h2>How easy it is</h2>
          </div>
          <div className="ab-compare-cols">
            <div className="ab-panel">
              <h3>Freelancer</h3>
              <p style={{ fontSize: "1.15rem", fontWeight: 600 }}>
                <FileText size={18} style={{ verticalAlign: "middle" }} /> Paste →{" "}
                <Compass size={18} style={{ verticalAlign: "middle" }} /> Analyze →{" "}
                <Send size={18} style={{ verticalAlign: "middle" }} /> Share
              </p>
            </div>
            <div className="ab-panel">
              <h3>Client</h3>
              <p style={{ fontSize: "1.15rem", fontWeight: 600 }}>
                Open link → Choose language → Answer → Send
              </p>
            </div>
          </div>
        </section>

        {/* 13. DIFFERENCE */}
        <section id="ab-diff" className="ab-sec">
          <div className="ab-sec-head">
            <span className="ab-eyebrow">Why BriefReady is different</span>
            <h2>Usual chat thread vs. With BriefReady</h2>
          </div>
          <div className="ab-compare-cols">
            <div className="ab-panel" style={{ background: "#f7f1ec" }}>
              <h3>Usual chat thread</h3>
              {[
                "Scattered messages",
                "Hidden guesses",
                "Claims without source",
                "Reading long documents",
                "One side’s reading",
                "One language only",
                "Lost changes",
              ].map((s) => (
                <div key={s} className="ab-cmp-row">{s}</div>
              ))}
            </div>
            <div className="ab-panel">
              <h3>With BriefReady</h3>
              {[
                "Structured brief",
                "Marked unknowns",
                "Linked evidence",
                "Playing the project",
                "Two-sided approval",
                "Client’s language",
                "Version history",
              ].map((s) => (
                <div key={s} className="ab-cmp-row"><strong>{s}</strong></div>
              ))}
            </div>
          </div>
        </section>

        {/* 14. BENEFITS & TRUST */}
        <section className="ab-sec">
          <div className="ab-benefits-grid">
            <div className="ab-panel">
              <img src={ownerArt} alt="" style={{ width: 92, mixBlendMode: "multiply" }} />
              <h3>For freelancers</h3>
              <ul className="ab-org-list">
                <li>Clearer scope</li>
                <li>Fewer assumptions</li>
                <li>Less rework risk</li>
                <li>Proof of what was agreed</li>
              </ul>
            </div>
            <div className="ab-center-knot">One shared understanding</div>
            <div className="ab-panel">
              <img src={clientArt} alt="" style={{ width: 92, mixBlendMode: "multiply" }} />
              <h3>For clients</h3>
              <ul className="ab-org-list">
                <li>No signup required</li>
                <li>Answer in your own language</li>
                <li>See before it’s built</li>
                <li>A say in every decision</li>
              </ul>
            </div>
          </div>
          <p style={{ textAlign: "center", marginTop: 24, fontWeight: 700, color: "var(--rust)" }}>
            “AI suggestions are never shown as your confirmed requirements.”
          </p>
        </section>

        {/* 15. CLOSE */}
        <section className="ab-sec" style={{ textAlign: "center", borderBottom: 0 }}>
          <span className="ab-eyebrow">Team BELIEVERS · MEETANDHACK</span>
          <h2 style={{ font: "600 clamp(32px,4vw,52px)/1.1 var(--serif)", margin: "0 0 14px" }}>
            Start with one real message.
          </h2>
          <p style={{ maxWidth: 620, margin: "0 auto 24px", color: "#5b382f" }}>
            Try it with fictional details first. Privacy note: mask personal contact info before
            analysing, and review machine translations before sharing.
          </p>
          <button type="button" className="primary" onClick={start}>
            Get Started <ArrowRight />
          </button>
        </section>
      </div>
    </div>
  );
}
