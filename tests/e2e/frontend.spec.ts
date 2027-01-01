import {
  test,
  expect,
} from "../../frontend/node_modules/@playwright/test/index.js";
test.use({
  permissions: ["clipboard-read", "clipboard-write"],
  reducedMotion: "reduce",
});
for (const width of [1920, 1440, 1366, 1024, 768, 390, 360]) {
  test("workspace " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1366 ? 768 : 850 });
    await page.goto("/preview");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true }).first();
    const fits = async () =>
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator(".sky")).toHaveCSS("animation-name", "none");
    await fits();
    await expect(button("Get Started")).toBeInViewport();
    expect(
      await page.evaluate(() => {
        const [a, b] = Array.from(document.querySelectorAll("figure"), (n) =>
          n.getBoundingClientRect(),
        );
        const title = document.querySelector("h1")!.getBoundingClientRect();
        return (
          a.right <= b.left &&
          (title.bottom <= a.top ||
            (title.left >= a.right && title.right <= b.left))
        );
      }),
    ).toBe(true);
    await button("Get Started").click();
    const input = page.locator("#source");
    await expect(input).toBeFocused();
    await expect(button("Analyse")).toBeDisabled();
    await page.evaluate(() => navigator.clipboard.writeText("తెలుగు"));
    await button("Paste").click();
    await expect(input).toHaveValue("తెలుగు");
    await button("Clear").click();
    await expect(input).toHaveValue("");
    await button("Use sample request").click();
    await button("Analyse").click();
    await expect(page.locator(".sections [aria-current]")).toHaveText(
      "Overview",
    );
    await expect(page.locator("#detail")).toHaveCount(0);
    await button("Requirements").click();
    await page
      .getByRole("button", { name: /Launch date Contradictory/ })
      .click();
    await expect(page.locator("blockquote [aria-pressed=true]")).toHaveCount(2);
    await button("Maybe deposits?").click();
    await expect(page.locator("#detail")).toContainText("Require deposits?");
    await fits();
    const open = button("Generate Questionnaire for Client");
    await button("Clarify").click();
    await open.click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText("Yes", { exact: true }).click();
    await expect(dialog.getByLabel("Deposit amount")).toBeVisible();
    await dialog.getByLabel("Anything else?").scrollIntoViewIfNeeded();
    expect(
      await dialog.locator("form").evaluate((n) => n.scrollTop),
    ).toBeGreaterThan(0);
    await dialog.getByText("Copy Questions").click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
      "Require deposits?",
    );
    await button("Edit questions").click();
    await button("+ Add question").click();
    await dialog.getByLabel("Question text").last().fill("Extra notes");
    await dialog.getByLabel("Move up").last().click();
    await expect(dialog.getByLabel("Question text").nth(5)).toHaveValue(
      "Extra notes",
    );
    await dialog.getByLabel("Remove question").nth(5).click();
    await button("Preview").click();
    await expect(dialog.getByLabel("Extra notes")).toHaveCount(0);
    const download = page.waitForEvent("download");
    await dialog.getByText("Export", { exact: true }).click();
    expect((await download).suggestedFilename()).toBe("questions.txt");
    expect(await dialog.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(
      true,
    );
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(open).toBeFocused();
    await button("Brief").click();
    await button("Copy Brief").click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
      "Build a booking site",
    );
    await button("Home").click();
    await page.getByRole("link", { name: "About", exact: true }).click();
    await expect(page.locator("#about")).toBeInViewport();
  });
}
test("offline retains text", async ({ page }) => {
  await page.route("**/api/v1/analysis*", (r) => r.abort());
  await page.goto("/");
  await page
    .getByRole("button", { name: "Get Started" })
    .first()
    .press("Enter");
  await page.locator("#source").fill("test");
  await page.getByText("Analyse", { exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Cannot reach");
  await expect(page.locator("#source")).toHaveValue("test");
});

test("brief and playback survive keyboard navigation", async ({ page }) => {
  await page.goto("/preview");
  const press = (name: string) =>
    page.getByRole("button", { name, exact: true }).first().press("Enter");
  await press("Get Started");
  await page.getByLabel("Load scenario").selectOption({ index: 1 });
  await press("Analyse");
  await press("Brief");
  await page.locator("#brief").fill("Edited scope");
  await press("Play My Project");
  await press("Next");
  await press("Overview");
  await press("Play My Project");
  await expect(page.locator(".scene")).toContainText("2 of");
  await press("Brief");
  await expect(page.locator("#brief")).toHaveValue("Edited scope");
});
