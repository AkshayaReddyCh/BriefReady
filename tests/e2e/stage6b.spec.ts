import {
  test,
  expect,
} from "../../frontend/node_modules/@playwright/test/index.js";

test.skip(
  !process.env.BR_LIVE_STAGE6B,
  "Opt in to a temporary guest project and live Gemini",
);
test("play a live version and explore alternatives without changing scope", async ({
  page,
}) => {
  test.setTimeout(240000);
  page.setDefaultTimeout(80000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.name));
  page.on("response", (r) => {
    if (r.url().includes("/api/v1/"))
      console.log(
        r
          .url()
          .split("?")[0]
          .split("/")
          .pop()
          ?.replace(/[0-9a-f-]{36}/, "project"),
        r.status(),
      );
  });
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await page.goto(process.env.BR_LIVE_STAGE6B!);
  await click("Get Started");
  await page
    .locator("#source")
    .fill(
      "మా bakery website కావాలి. Show cakes and prices. Maybe online ordering.",
    );
  await click("Analyse");
  await click("Play My Project");
  const response = page.waitForResponse(
    (r) => r.url().includes("/play?") && r.request().method() === "POST",
  );
  await click("Load interactive walkthrough");
  const graph = await (await response).json();
  const player = page.locator(".liveJourney");
  await expect(player).toBeVisible();
  const byId = (id: string) =>
    graph.nodes.find((n: { id: string }) => n.id === id);
  const outgoing = (id: string) =>
    graph.edges.filter((e: { source: string }) => e.source === id);
  let id = graph.entry;
  await expect(player.locator("h3")).toHaveText(byId(id).action);
  await expect(player.locator("blockquote").first()).toHaveText(
    byId(id).evidence[0].quote,
  );
  while (!byId(id).pause) {
    expect(outgoing(id)).toHaveLength(1);
    await click("Next step");
    id = outgoing(id)[0].target;
    await expect(player.locator("h3")).toHaveText(byId(id).action);
  }
  await expect(player.getByText("Next step")).toHaveCount(0);
  await click("Clarify this step");
  await expect(player).toContainText(byId(id).question_id);
  await click("Open in questionnaire");
  await expect(
    page.locator("dialog [data-question='" + byId(id).question_id + "']"),
  ).toBeFocused();
  const dialog = page.locator("dialog[open]");
  const selected = dialog
    .locator("input[type=radio],input[type=checkbox]")
    .first();
  await selected.check();
  for (const lang of ["te", "hi", "mr", "kn"]) {
    const translate = page.waitForResponse(
      (r) =>
        r.url().includes("/translate?language=" + lang) &&
        r.request().method() === "POST",
    );
    await dialog.getByLabel("Language", { exact: true }).selectOption(lang);
    const res = await translate;
    if (res.status() === 502 || res.status() === 504) {
      await expect(dialog).toContainText("Translation unavailable");
      await expect(dialog.getByLabel("Language", { exact: true })).toHaveValue(
        "en",
      );
      console.log(lang, "recovered in English");
    } else {
      const translated = await res.json();
      expect(translated.translation_status).toBe(
        "machine_translated_unverified",
      );
      await expect(dialog).toContainText("Machine translation");
      await expect(selected).toBeChecked();
      await dialog.getByLabel("Language", { exact: true }).selectOption("en");
      console.log(lang, "translated");
    }
    await expect(selected).toBeChecked();
  }
  await expect(selected).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  const choices = outgoing(id);
  expect(choices.length).toBeGreaterThan(1);
  for (const edge of choices.slice(0, 2)) {
    await player.getByRole("button", { name: edge.label, exact: true }).click();
    await expect(player.locator("h3")).toHaveText(byId(edge.target).action);
    await expect(player).toContainText("Hypothetical");
    await click("Next step");
    await expect(player.locator("h3")).toHaveText(
      byId(outgoing(edge.target)[0].target).action,
    );
    await click("Back one step");
    await click("Back one step");
  }
  await click("Restart");
  await expect(player.locator("h3")).toHaveText(byId(graph.entry).action);
  await click("Play");
  await click("Pause");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390);
  const exported = page.waitForResponse((r) => r.url().endsWith("/export"));
  await click("View requirement traceability");
  const data = await (await exported).json();
  expect(data.version).toBe(1);
  await expect(page.locator(".traceRows details")).toHaveCount(
    data.traceability.length,
  );
  console.log(
    "Nodes",
    graph.nodes.length,
    "Edges",
    graph.edges.length,
    "Trace rows",
    data.traceability.length,
  );
  expect(errors).toEqual([]);
});
