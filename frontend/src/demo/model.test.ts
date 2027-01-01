import { it, expect } from "vitest";
import { localAnalysis, create, seed, scenarios, simulate } from "./scenarios";
import { review, metrics, submit, agreed, addScope } from "./model";
import { responses } from "@/features/questionnaire/Answers";
import { segments } from "@/features/evidence/Evidence";
it("keeps excluded orders separate from payments", () => {
  const a = localAnalysis("No online orders. Include payment functionality.");
  expect(a.requirements.slice(0, 3).map((x) => x.status)).toEqual([
    "Excluded",
    "Confirmed",
    "Missing",
  ]);
  expect(JSON.stringify(a)).not.toMatch(/cart|delivery or pickup/i);
});
it("anchors original evidence in all scenarios", () => {
  for (const [, source] of scenarios) {
    const a = localAnalysis(source);
    expect(a.questions?.length).toBeGreaterThan(0);
    for (const r of a.requirements) {
      if (r.status === "Missing") expect(r.evidence).toHaveLength(0);
      for (const e of r.evidence)
        expect(
          Array.from(source).slice(e.start_offset, e.end_offset).join(""),
        ).toBe(e.quote);
    }
    expect(
      segments(source, a.requirements)
        .map((x) => x.text)
        .join(""),
    ).toBe(source);
  }
});
it("isolates projects, rejects duplicates and snapshots once", () => {
  const { projects } = seed(),
    p = projects[0],
    other = JSON.stringify(projects[1]),
    before = metrics(p),
    v = JSON.stringify(p.versions[0]);
  const token = simulate(p);
  expect(submit(p, token, {})).toBe(false);
  review(p, token);
  review(p, token);
  expect(p.versions.length).toBe(2);
  expect(JSON.stringify(p.versions[0])).toEqual(v);
  expect(metrics(p).clarity).toBeGreaterThan(before.clarity);
  expect(metrics(p).overall).toBeLessThan(100);
  expect(JSON.stringify(projects[1])).toEqual(other);
});
it("keeps conflicting deadlines open until manually resolved", () => {
  const p = create("test", ...(scenarios[4] as [string, string]));
  review(p, simulate(p));
  expect(p.data.requirements.some((r) => r.status === "Contradictory")).toBe(
    true,
  );
});
it("drops inactive answers and validates other", () => {
  const [q, dep] = seed().projects[0].questions;
  expect(
    responses([q, dep], {
      [q.id]: { values: ["No"] },
      [dep.id]: { values: ["Phone"] },
    }),
  ).toEqual({ [q.id]: "No" });
  expect(responses([q], { [q.id]: { values: ["Other"] } })).toEqual({});
});
it("requires mutual agreement and recalculates after scope changes", () => {
  const p = seed().projects[0];
  Object.assign(p.agreement, { proposal: "CMS", left: true });
  expect(agreed(p)).toBe(false);
  p.agreement.right = true;
  expect(agreed(p)).toBe(true);
  addScope(p, "Newsletter");
  expect(metrics(p).alignment).toBe(0);
});

it("does not award resource credit for unrelated work", () => {
  const p = create("guest", "Menu", "Redesign the menu.");
  expect(p.resources).toEqual([]);
  const m = metrics(p);
  expect(m.readiness).toBe(0);
  expect(m.overall).toBe(
    Math.floor((m.clarity + m.progress + m.alignment) / 3),
  );
});
