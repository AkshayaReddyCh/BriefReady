import type { Analysis, Question } from "@/services/analysis";
export type Finding = Analysis["requirements"][number];
export type Item = { label: string; done: boolean; requirement?: string };
export type Snapshot = {
  title: string;
  source: string;
  requirements: Finding[];
  items: Item[];
  brief: string;
};
export type Link = {
  token: string;
  questions: Question[];
  status:
    | "Pending"
    | "Expired"
    | "Revoked"
    | "Client Updated"
    | "Reviewed"
    | "Needs Clarification";
  answers?: Record<string, string>;
  changes?: string[];
  revision: number;
};
export type Project = {
  id: string;
  client: string;
  name: string;
  status: "Active" | "Completed" | "Archived";
  source: string;
  data: Analysis;
  items: Item[];
  questions: Question[];
  versions: Snapshot[];
  links: Link[];
  events: string[];
  updated: number;
  opened: number;
  resources: {
    name: string;
    owner: string;
    required: boolean;
    received: boolean;
  }[];
  agreement: {
    freelancer: string;
    client: string;
    proposal: string;
    left: boolean;
    right: boolean;
    changes: boolean;
  };
  reapprove: string[];
};
export type Account = { id: string; name: string; email: string };
export type Store = {
  accounts: Account[];
  clients: { id: string; name: string; owner: string }[];
  projects: Project[];
};
export type Update = (fn: (p: Project) => void, event?: string) => void;
export interface Repository {
  read: () => Store;
  subscribe: (cb: () => void) => () => void;
  write: (change: (s: Store) => void) => void;
  reset: () => void;
}
export const id = () => crypto.randomUUID();
export const settled = (r: Finding) =>
  ["Confirmed", "Excluded", "Client clarification"].includes(r.status);
export const unresolved = (p: Project) =>
  p.data.requirements.filter((r) => !settled(r));
export const percent = (a: number, b: number) =>
  b ? Math.round((a / b) * 100) : 0;
export function agreed(p: Project) {
  const a = p.agreement;
  return (
    !a.changes &&
    (a.proposal
      ? a.left && a.right
      : !!a.client &&
        a.client.trim().toLowerCase() === a.freelancer.trim().toLowerCase())
  );
}
export function metrics(p: Project) {
  const rs = p.data.requirements,
    open = unresolved(p),
    resources = p.resources.filter((x) => x.required);
  const clarity = percent(rs.length - open.length, rs.length),
    coverage = open.length
      ? percent(
          open.filter((r) => p.questions.some((q) => q.requirement === r.id))
            .length,
          open.length,
        )
      : 100;
  const alignment = agreed(p) && !p.reapprove.length ? 100 : 0;
  const readiness = resources.length
    ? percent(resources.filter((x) => x.received).length, resources.length)
    : 0;
  const progress = percent(
    p.items.filter((x) => x.done).length,
    p.items.length,
  );
  const blocked = rs.some((r) =>
    r.related.some((key) => !rs.some((dep) => dep.id === key && settled(dep))),
  );
  return {
    clarity,
    coverage,
    alignment,
    readiness,
    progress,
    overall: Math.min(
      blocked ? 90 : 100,
      Math.floor(
        (clarity + alignment + readiness + progress) /
          (resources.length ? 4 : 3),
      ),
    ),
  };
}
export function snapshot(p: Project, title: string) {
  p.versions.push(
    structuredClone({
      title,
      source: p.source,
      requirements: p.data.requirements,
      items: p.items,
      brief: p.data.brief,
    }),
  );
}
export function activity(p: Project, event: string) {
  p.updated = Date.now();
  p.events.unshift(new Date().toLocaleString() + " · " + event);
}
export const linkStatus = (p: Project) =>
  p.links.find((l) => l.status === "Client Updated")?.status ??
  p.links.find((l) => l.status === "Pending")?.status ??
  p.links.at(-1)?.status ??
  "Draft";

export function publish(p: Project, questions: Question[]) {
  const token = id();
  p.links.push({
    token,
    questions: structuredClone(questions),
    status: "Pending",
    revision: p.versions.length,
  });
  activity(p, "Questionnaire published");
  return token;
}
export function submit(
  p: Project,
  token: string,
  answers: Record<string, string>,
) {
  const l = p.links.find((x) => x.token === token);
  if (!l || l.status !== "Pending") return false;
  l.answers = answers;
  l.status = "Client Updated";
  activity(p, "Client updated · " + Object.keys(answers).length + " answers");
  return true;
}
export function review(p: Project, token: string) {
  const l = p.links.find((x) => x.token === token);
  if (!l?.answers || l.status !== "Client Updated") return;
  const changes: string[] = [];
  for (const q of l.questions) {
    const v = l.answers[q.id];
    if (!v) continue;
    const r = p.data.requirements.find((f) => f.id === q.requirement);
    const before = r?.status ?? "Note";
    if (r && v !== "Unsure") {
      const original = p.versions[l.revision - 1]?.requirements.find(
        (f) => f.id === r.id,
      );
      const conflict =
        (r.answer && r.answer !== v) ||
        original?.status !== r.status ||
        original?.interpretation !== r.interpretation ||
        r.status === "Excluded" ||
        r.status === "Contradictory" ||
        /\b(both|conflict|maybe|not decided)\b/i.test(v);
      r.status = conflict
        ? "Contradictory"
        : v === "No" && q.type === "radio"
          ? "Excluded"
          : "Confirmed";
      r.blocking = !!conflict;
      r.answer = v;
      if (!conflict) {
        r.explanation = "Resolved by the client response.";
        r.impact = "Use the reviewed answer when planning delivery.";
        r.interpretation = q.label + " — " + v;
        const label = r.title + " · " + v;
        const item = p.items.find((x) => x.requirement === r.id);
        if (r.status === "Excluded") {
          p.items = p.items.filter((x) => x !== item);
        } else if (item) {
          item.label = label;
          item.done = false;
        } else p.items.push({ label, done: false, requirement: r.id });
      }
    }
    changes.push(
      q.label + " — " + v + " (" + before + " → " + (r?.status ?? "Note") + ")",
    );
  }
  // Retire resolved published prompts without changing the original link snapshot.
  const answered = new Set<string>();
  p.questions = p.questions.filter((q) => {
    const resolved =
      q.requirement &&
      p.data.requirements.some((r) => r.id === q.requirement && settled(r));
    if (
      (resolved && l.answers?.[q.id] && l.answers[q.id] !== "Unsure") ||
      (q.when && answered.has(q.when.id))
    ) {
      answered.add(q.id);
      return false;
    }
    return true;
  });
  l.changes = changes;
  l.status = unresolved(p).length ? "Needs Clarification" : "Reviewed";
  p.data.brief += "\n\nClient response\n" + changes.join("\n");
  snapshot(p, "Client clarification");
  activity(p, "Reviewed client response");
}
export function addScope(p: Project, title: string) {
  const key = id();
  p.data.requirements.push({
    id: key,
    title,
    status: "Ambiguous",
    interpretation: title,
    priority: "High",
    blocking: true,
    explanation: "New scope needs approval.",
    impact: "Review the estimate and dependencies.",
    suggestion: "What should be included in " + title + "?",
    related: p.data.requirements.slice(0, 1).map((x) => x.id),
    evidence: [],
  });
  p.questions.push({
    id: id(),
    label: "What should be included in " + title + "?",
    type: "long",
    options: [],
    requirement: key,
    required: true,
  });
  p.items.push({ label: title, done: false, requirement: key });
  p.data.brief += "\nProposed · " + title;
  p.reapprove.push(key);
  snapshot(p, "Additional feature request");
}
