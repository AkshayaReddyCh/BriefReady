import { fixture, sample } from "@/features/analysis/fixture";
import type { Analysis, Question } from "@/services/analysis";
import {
  id,
  snapshot,
  addScope,
  activity,
  settled,
  publish,
  submit,
  review,
  type Project,
  type Finding,
} from "./model";
export const scenarios = [
  [
    "Bakery website",
    "Build a bakery website. Maybe take cake requests. We need a menu. We will send photographs.",
  ],
  [
    "E-commerce application",
    "Build an online shop. Include card payments. Maybe offer vouchers.",
  ],
  ["Mixed-language bookings", sample],
  [
    "Mobile application",
    "Create a loyalty app. Optional reward reminders. Maybe include QR scanning.",
  ],
  [
    "Portfolio website",
    "Show our interior projects. Launch Friday. Launch Monday.",
  ],
  [
    "Menu redesign",
    "Redesign the menu. Supply a two-page PDF. Use our brand colours. Deliver by Friday.",
  ],
  [
    "Customer enquiry system",
    "No online orders. Include payment functionality.",
  ],
  ["Fitness application", "Track workouts. Maybe include weekly summaries."],
  [
    "Analytics dashboard",
    "Build a reporting dashboard. We supply content. You supply content.",
  ],
  ["Resource planning", "Build a campaign site. Logo pending. Photos pending."],
];
export const resources = [
  "Logo",
  "Brand guidelines",
  "Product photographs",
  "Website content",
  "Hosting access",
  "Domain information",
];
export function question(r: Finding): Question {
  return {
    id: id(),
    requirement: r.id,
    label: r.suggestion,
    category: r.title,
    priority: r.priority,
    required: !!r.blocking,
    type: "text",
    options: [],
  };
}
export function localAnalysis(source: string): Analysis {
  if (source === sample) {
    const data = structuredClone(fixture);
    data.requirements.forEach((r) => {
      r.blocking = !settled(r);
      r.priority = r.blocking ? "High" : "Normal";
    });
    data.questions?.forEach((q, i) => {
      q.requirement = [
        "payment",
        undefined,
        undefined,
        undefined,
        "date",
        undefined,
      ][i];
      q.required = i < 2;
      q.te = [
        "డిపాజిట్ అవసరమా?",
        "డిపాజిట్ మొత్తం",
        "బుకింగ్ మార్గాలు",
        "రిమైండర్",
        "ప్రారంభ తేదీ",
        "ఇంకేమైనా?",
      ][i];
    });
    return data;
  }
  const rs: Finding[] = [];
  const bakery = source === scenarios[0][1];
  function add(
    title: string,
    status: Finding["status"],
    ask: string,
    quote = "",
    offset = 0,
  ) {
    const start_offset = Array.from(source.slice(0, offset)).length;
    const blocking = ["Missing", "Ambiguous", "Contradictory"].includes(status);
    const f: Finding = {
      id: id(),
      title,
      status,
      blocking,
      priority: blocking ? "High" : "Normal",
      interpretation: quote || "Not specified in this request.",
      suggestion: ask,
      explanation:
        status === "Excluded"
          ? "The client explicitly ruled this out."
          : status === "Optional"
            ? "Optional scope is not committed."
            : blocking
              ? "A decision is needed before estimating this item."
              : "Explicit statement in the request.",
      impact: blocking
        ? "May affect the estimate or release."
        : "Defines the agreed scope.",
      related: [],
      evidence: quote
        ? [
            {
              quote,
              start_offset,
              end_offset: start_offset + Array.from(quote).length,
            },
          ]
        : [],
    };
    rs.push(f);
    return f;
  }
  for (const m of source.matchAll(/[^.!?;\n]+[.!?]?/gu)) {
    const text = m[0].trim();
    if (!text) continue;
    const deadline = /^launch\b/i.test(text),
      owner = /supply content/i.test(text);
    const title = deadline
      ? "Launch date"
      : owner
        ? "Content owner"
        : text.replace(/[.!?]$/, "").slice(0, 66);
    const status = /^(no\b|exclude|without|do not|don't)/i.test(text)
      ? "Excluded"
      : /optional/i.test(text)
        ? "Optional"
        : /maybe|pending|possibly|\?/i.test(text)
          ? "Ambiguous"
          : "Confirmed";
    const prior = rs.find((r) => r.title === title);
    const f = add(
      title,
      status,
      "Please clarify: " + title + "?",
      text,
      m.index + m[0].indexOf(text),
    );
    if ((deadline || owner) && prior && prior.interpretation !== text) {
      rs.pop();
      prior.evidence.push(...f.evidence);
      prior.status = "Contradictory";
      prior.blocking = true;
      prior.priority = "High";
      prior.interpretation += " / " + text;
      prior.explanation = "The request gives two different instructions.";
      prior.impact = "Scheduling and ownership are uncertain.";
      prior.suggestion = deadline
        ? "Which launch date is final?"
        : "Who supplies content?";
    }
  }
  if (/no online orders/i.test(source) && /include payment/i.test(source)) {
    const purpose = add("Payment purpose", "Missing", "What are payments for?");
    const payment = rs.find((x) => /include payment/i.test(x.title));
    if (payment) payment.related = [purpose.id];
  }
  if (bakery) {
    add("Menu editing", "Missing", "How should staff edit the menu?");
    add("Photo delivery", "Missing", "When will photographs arrive?");
    add("Launch date", "Missing", "When should the site launch?");
    add("Budget", "Missing", "What is the budget in INR?");
  } else if (!/launch|by friday|deadline|due /i.test(source))
    add("Deadline", "Missing", "What is the project deadline?");
  if (!rs.some((r) => !settled(r)))
    add("Final approval", "Missing", "Who signs off?");
  if (bakery) {
    rs[2].related = [rs[4].id];
    rs[3].related = [rs[5].id];
  }
  const questions = rs.filter((r) => !settled(r)).map(question);
  for (const q of questions) {
    const finding = rs.find((x) => x.id === q.requirement)!;
    if (finding.status === "Optional" || /^maybe/i.test(finding.title)) {
      q.type = "radio";
      q.options = ["Yes", "No"];
      q.label =
        "Include " +
        finding.title.replace(/^(maybe |optional |include )+/i, "") +
        "?";
    }
    if (finding.title === "Payment purpose") {
      q.type = "select";
      q.options = ["Invoice settlement", "Membership fee", "Donation"];
    }
    if (finding.title === "Content owner") {
      q.type = "radio";
      q.options = ["Client", "Freelancer", "Shared"];
    }
  }
  if (bakery) {
    const choices = ["Yes", "No"];
    questions.forEach((q, i) =>
      Object.assign(q, {
        type: ["radio", "select", "date", "date", "number"][i],
        options:
          [choices, ["WordPress", "Custom dashboard", "No editing"]][i] ?? [],
        te: [
          "కేక్ అభ్యర్థనలు తీసుకోవాలా?",
          "మెనూ ఎలా మార్చాలి?",
          "ఫోటోలు ఎప్పుడు అందుతాయి?",
          "వెబ్‌సైట్ ప్రారంభ తేదీ?",
          "బడ్జెట్ ఎంత?",
        ][i],
      }),
    );
    questions[0].label = "Accept custom cake requests?";
    questions.splice(1, 0, {
      id: id(),
      type: "checkbox",
      options: ["Phone", "Email"],
      label: "Preferred contact channels",
      te: "సంప్రదింపు మార్గాలు",
      when: { id: questions[0].id, value: "Yes" },
    });
  }
  for (const q of questions)
    if (/\bdate\b|deadline/i.test(q.label)) q.type = "date";
  return {
    requirements: rs,
    questions,
    brief: source,
    interpretation:
      scenarios.find((s) => s[1] === source)?.[0] ?? "Local sentence review",
    deliverables: rs
      .filter(
        (r) =>
          r.status === "Confirmed" &&
          !/will send|launch|supply content/i.test(r.title),
      )
      .map((r) => r.title),
    clarity: 0,
  };
}
export function create(client: string, name: string, source: string): Project {
  const data = localAnalysis(source);
  const p: Project = {
    id: id(),
    name,
    client,
    status: "Active",
    data,
    source,
    items: data.deliverables.map((label) => ({
      label,
      done: false,
      requirement: data.requirements.find((x) => x.title === label)?.id,
    })),
    questions: data.questions ?? [],
    versions: [],
    events: [],
    links: [],
    opened: 0,
    updated: 0,
    resources: resources
      .filter(
        (_, i) =>
          source === scenarios[0][1] ||
          (source === scenarios[9][1] && [0, 2].includes(i)),
      )
      .map((name) => ({
        name,
        owner: "Client",
        received: false,
        required: true,
      })),
    agreement: {
      client: "",
      freelancer: "",
      proposal: "",
      left: false,
      right: false,
      changes: false,
    },
    reapprove: [],
  };
  snapshot(p, "Original request");
  activity(p, "Project created");
  return p;
}
export function simulate(p: Project) {
  const token =
    p.links.find((l) => l.status === "Pending")?.token ??
    publish(p, p.questions);
  const l = p.links.find((x) => x.token === token)!;
  const answers: Record<string, string> = {};
  for (const q of l.questions) {
    if (q.when && answers[q.when.id] !== q.when.value) continue;
    answers[q.id] =
      q.options[0] ??
      (q.type === "date"
        ? "2027-02-12"
        : q.type === "number"
          ? "24000"
          : /weekly/i.test(q.label)
            ? "Email summary every Sunday"
            : "Unsure");
  }
  submit(p, token, answers);
  return token;
}
export function seed() {
  const clients = ["Saffron Bakery", "Urban Interiors", "Nova Fitness"].map(
    (name) => ({ name, id: id(), owner: "demo" }),
  );
  const projects = [0, 5, 3, 4, 6, 7, 8].map((index, i) => {
    const [name, source] = scenarios[index];
    const p = create(clients[i < 3 ? 0 : i < 5 ? 1 : 2].id, name, source);
    if (i === 0) {
      p.agreement.freelancer = "Custom administration dashboard";
      p.agreement.client = "WordPress content editing";
    }
    if (i === 1) {
      const r = p.data.requirements.at(-1)!;
      r.status = "Confirmed";
      r.blocking = false;
      r.interpretation = "Bakery owner signs off.";
      p.items.forEach((x) => (x.done = true));
      p.status = "Completed";
      p.agreement.client = p.agreement.freelancer = "Owner approval";
      snapshot(p, "Menu approved");
    }
    if (i === 3) publish(p, p.questions);
    if (i === 5) {
      review(p, simulate(p));
      addScope(p, "Training calendar");
      const r = p.data.requirements.at(-1)!;
      r.status = "Confirmed";
      r.blocking = false;
      r.interpretation = "Show one week of training sessions.";
      p.reapprove = [];
      snapshot(p, "Reviewed project scope");
    }
    if (i === 6) simulate(p);
    return p;
  });
  return {
    clients,
    projects,
    accounts: [{ id: "demo", name: "Vaishnavi", email: "studio@example.test" }],
  };
}
