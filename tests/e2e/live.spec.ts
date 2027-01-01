import {
  test,
  expect,
  type Page,
} from "../../frontend/node_modules/@playwright/test/index.js";
import { readFileSync } from "node:fs";
const example = JSON.parse(readFileSync("../docs/stage3b/0.json", "utf8"));
const api = "**/api/v1/analysis?mode=gemini";
test.use({ reducedMotion: "reduce" });
const click = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first().click();
async function enter(p: Page, source = example.source) {
  await p.goto("/");
  await click(p, "Get Started");
  await p.locator("#source").fill(source);
  await click(p, "Analyse");
}
for (const [status, message] of [
  [429, "limit"],
  [502, "verified"],
  [503, "unavailable"],
  [504, "timed out"],
  [200, "Invalid analysis"],
] as const) {
  test("live errors " + status, async ({ page: p }) => {
    await p.route(api, (r) =>
      r.fulfill({ status, json: { ...example, mode: "rules" } }),
    );
    await enter(p);
    await expect(p.getByRole("alert")).toContainText(message);
    await expect(p.locator("#source")).toHaveValue(example.source);
    await expect(p.locator(".overview")).toHaveCount(0);
    await p.route(api, (r) => r.fulfill({ json: example }));
    await click(p, "Retry");
    await expect(p.locator("#overviewTitle")).toBeFocused();
  });
}
test("cancel prevents stale result and duplicate requests", async ({
  page: p,
}) => {
  let count = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await p.route(api, async (r) => {
    count++;
    if (count === 1) await gate;
    await r.fulfill({
      json: {
        ...example,
        source: r.request().postDataJSON().source,
        interpretation: r.request().postDataJSON().source,
      },
    });
  });
  await enter(p);
  await expect.poll(() => count).toBe(1);
  await expect(p.locator("button.primary:visible")).toBeDisabled();
  await click(p, "Cancel");
  await expect(p.locator("#source")).toHaveValue(example.source);
  await p.locator("#source").fill("New request");
  await click(p, "Analyse");
  await expect(p.locator(".overview")).toContainText("New request");
  release();
  await click(p, "Requirements");
  await expect(p.locator("#evidence")).toHaveText("New request");
  expect(count).toBe(2);
});
test("mixed Unicode contradiction, questionnaire dependencies and metrics", async ({
  page: p,
}) => {
  const first = "ऑर्डर चाहिए",
    last = "ఆర్డర్లు వద్దు",
    prefix = "🍰 Request ",
    source = prefix + first + " / " + last;
  const evidence = [first, last].map((quote) => {
    const start_offset = Array.from(
      source.slice(0, source.indexOf(quote)),
    ).length;
    return {
      quote,
      start_offset,
      end_offset: start_offset + Array.from(quote).length,
    };
  });
  const json = {
    ...example,
    source,
    requirements: [
      {
        ...example.requirements[0],
        status: "Contradictory",
        classification: "Contradictory",
        evidence,
      },
      { ...example.requirements[1], status: "Missing", evidence },
    ],
  };
  await p.route(api, (r) => r.fulfill({ json }));
  await enter(p, source);
  await p.getByText("Analysis metrics", { exact: true }).click();
  await expect(p.locator(".overview")).toContainText(
    "Scope confidence · " + example.metrics.scope_confidence + "%",
  );
  await click(p, "Generate Questionnaire for Client");
  const q = p.locator("dialog");
  const child = q.getByText(/How should customers pay/);
  await expect(child).toHaveCount(0);
  await q.locator("input[name=q_ordering]").first().check();
  await expect(child).toBeVisible();
  await q.locator("input[name=q_ordering]").nth(1).check();
  await expect(child).toHaveCount(0);
  await p.keyboard.press("Escape");
  await click(p, "Requirements");
  await expect(p.locator("#evidence [aria-pressed=true]")).toHaveText([
    first,
    last,
  ]);
  await click(p, "Missing 1");
  await expect(p.locator("#evidence [aria-pressed=true]")).toHaveCount(0);
  await click(p, "Play My Project");
  await expect(p.locator(".scene")).toContainText(
    json.requirements[0].interpretation,
  );
  await click(p, "Brief");
  await expect(p.locator("#brief")).toHaveValue(example.brief);
  await expect(p.getByLabel("Deliverable", { exact: true })).toHaveCount(
    example.deliverables.length,
  );
});
test("client timeout retains draft", async ({ page: p }) => {
  await p.addInitScript(() => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms) => timeout(ms === 65000 ? 100 : ms);
  });
  await p.route(api, async (r) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await r.abort();
  });
  await enter(p);
  await expect(p.getByRole("alert")).toContainText("timed out");
  await expect(p.locator("#source")).toHaveValue(example.source);
});
