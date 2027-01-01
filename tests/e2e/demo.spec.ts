import {
  test,
  expect,
  type Page,
} from "../../frontend/node_modules/@playwright/test/index.js";
test.use({
  reducedMotion: "reduce",
  permissions: ["clipboard-read", "clipboard-write"],
});
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first();
async function enter(p: Page) {
  await p.goto("/preview");
  await btn(p, "Local demo · Explore").click();
  await btn(p, "Explore as Freelancer").click();
  await expect(p.getByText("Welcome, Vaishnavi.")).toBeVisible();
}
async function fits(p: Page) {
  expect(
    await p.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        Array.from(document.querySelectorAll("dialog[open],.sheet")).every(
          (n) => n.scrollWidth <= n.clientWidth + 1,
        ),
    ),
  ).toBeTruthy();
}
for (const width of [1440, 768, 360])
  test("two-tab review " + width, async ({ page: p, context }) => {
    await p.setViewportSize({ width, height: 850 });
    await enter(p);
    await fits(p);
    await p.getByText("Bakery website", { exact: true }).click();
    await fits(p);
    await btn(p, "Clarify").click();
    await btn(p, "Generate Questionnaire for Client").click();
    await btn(p, "Share Link").click();
    const url = await p
      .getByRole("dialog")
      .getByText("Open client preview")
      .getAttribute("href");
    await fits(p);
    const tab = await context.newPage();
    await tab.setViewportSize({ width, height: 850 });
    await tab.goto(url!);
    await fits(tab);
    await btn(tab, "Review answers").click();
    await expect(tab.getByText(/Answer at least/)).toBeVisible();
    await tab.getByLabel("Yes", { exact: true }).check();
    await tab.getByLabel("Phone", { exact: true }).check();
    await tab.getByLabel("No", { exact: true }).check();
    await expect(tab.getByLabel("Phone", { exact: true })).toHaveCount(0);
    await tab.getByLabel(/How should staff/).selectOption("WordPress");
    await tab.getByLabel(/When will/).fill("2027-02-15");
    await tab.getByLabel(/When should/).fill("2027-03-20");
    await tab.getByLabel(/budget/).fill("15000");
    await btn(tab, "Review answers").click();
    await expect(tab.getByText("Phone")).toHaveCount(0);
    await btn(tab, "Submit responses").click();
    await expect(tab.getByText(/Thank you/)).toBeVisible();
    await tab.reload();
    await expect(tab.getByText("Already submitted")).toBeVisible();
    await p.keyboard.press("Escape");
    await expect(p.locator(".notice:visible")).toContainText("answered 5");
    await btn(p, "Review Updated Details").click();
    await expect(p.locator("#responses")).toContainText("WordPress");
    await btn(p, "Activity").click();
    await expect(p.locator("#history small")).toContainText("V2");
    await btn(p, "Overview").click();
    await expect(p.locator(".measures")).toContainText("100%Clarity");
    await p.reload();
    await btn(p, "Activity").click();
    await expect(p.locator("#history small")).toContainText("V2");
    await expect(p.locator("#history")).toContainText("Changed");
    await fits(p);
    await btn(p, "Play My Project").click();
    await p.locator(".playback").getByText("Customer journey", { exact: true }).click();
    await expect(p.locator(".react-flow__node.now")).toHaveCount(1);
    await btn(p, "Next").click();
    await p.locator(".playback").getByText("Customer journey", { exact: true }).click();
    await btn(p, "Who does what").click();
    await expect(p.locator(".react-flow__node.case").first()).toBeVisible();
    await fits(p);
  });
test("client CRUD, independent project and persistence", async ({
  page: p,
}) => {
  await enter(p);
  await btn(p, "+ New client").click();
  await p.getByLabel("Client name").fill("Lake");
  await btn(p, "Save client").click();
  await p.getByPlaceholder("Search clients or projects").fill("Lake");
  await btn(p, "Edit client").click();
  await p.getByLabel("Client name").fill("Lake Studio");
  await btn(p, "Save client").click();
  await p.getByPlaceholder("Search clients or projects").fill("Lake");
  await btn(p, "+ Project").click();
  await p.getByLabel("Project name").fill("Lake site");
  await p
    .locator("#source")
    .fill("No online orders. Include payment functionality.");
  await btn(p, "Analyse").click();
  await btn(p, "Requirements").click();
  await btn(p, "Excluded 1").click();
  await expect(p.locator("#detail")).toContainText("No online orders");
  await p.getByText("Project actions").click();
  await btn(p, "Mark completed").click();
  await p.reload();
  await p.getByText("Project actions").click();
  await btn(p, "Reopen").click();
  await btn(p, "← All projects").click();
  await p.getByText("Bakery website", { exact: true }).click();
  await btn(p, "Brief").click();
  await expect(p.locator("#brief")).not.toHaveValue(/online orders/);
  await btn(p, "← All projects").click();
  await p.getByPlaceholder("Search clients or projects").fill("Lake");
  p.once("dialog", (d) => d.accept());
  await btn(p, "Delete client").click();
  await expect(p.getByText("Lake site")).toHaveCount(0);
});
test("agreement, resource, delivery, scope, playback and copy", async ({
  page: p,
}) => {
  await enter(p);
  await p.getByText("Bakery website", { exact: true }).click();
  await btn(p, "Play My Project").click();
  await btn(p, "Next").click();
  await expect(p.getByText(/Paused ·/)).toBeVisible();
  await btn(p, "Restart").click();
  await p.keyboard.press("Escape");
  await btn(p, "Activity").click();
  await expect(p.locator("#alignment")).toContainText("Mismatch");
  await p.getByLabel("Resolution", { exact: true }).fill("Use WordPress");
  await btn(p, "Propose resolution").click();
  await btn(p, "Freelancer · Accept proposal").click();
  await expect(p.locator("#alignment")).not.toContainText("Mutual agreement");
  await btn(p, "Client · Accept proposal").click();
  await expect(p.locator("#alignment")).toContainText("Mutual agreement");
  await btn(p, "Brief").click();
  await p.getByLabel("Received Logo").check();
  await p.getByLabel(/^Complete Build/).check();
  await btn(p, "Copy deliverables").click();
  expect(await p.evaluate(() => navigator.clipboard.readText())).toContain("✓");
  await btn(p, "Activity").click();
  await p.getByLabel("Additional feature").fill("Cooking classes");
  await btn(p, "Add scope").click();
  await expect(p.locator("#history")).toContainText("Added · Cooking classes");
  await p.getByLabel("Compare from").selectOption("1");
  await btn(p, "Simulate client approval · Cooking classes").click();
  await expect(p.locator("#history")).toContainText("0 awaiting");
  await btn(p, "Vaishnavi ▾").click();
  await btn(p, "Sign out").click();
  await btn(p, "Local demo · Explore").click();
  p.once("dialog", (d) => d.accept());
  await btn(p, "Reset demonstration data").click();
  await expect(btn(p, "Get Started")).toBeVisible();
});
test("sign in and invalid portal", async ({ page: p }) => {
  await p.goto("/preview");
  await btn(p, "Get Started").click();
  await btn(p, "Sign In").click();
  await btn(p, "Demo freelancer login").click();
  await expect(p.getByText("Welcome, Vaishnavi.")).toBeVisible();
  await p.goto("/respond/invalid");
  await expect(p.getByText("Invalid questionnaire")).toBeVisible();
});

test("revoke and expire snapshots across tabs", async ({
  page: p,
  context,
}) => {
  await enter(p);
  await p.getByText("Portfolio website", { exact: true }).click();
  const tab = await context.newPage();
  await btn(p, "Clarify").click();
  for (const action of ["Revoke", "Expire"]) {
    if (action === "Expire") {
      await btn(p, "Clarify").click();
      await btn(p, "Generate Questionnaire for Client").click();
      await btn(p, "Share Link").click();
      await p.keyboard.press("Escape");
    }
    const url = await p.locator("#responses a").first().getAttribute("href");
    await tab.goto(new URL(url!, p.url()).href);
    await expect(btn(tab, "Review answers")).toBeVisible();
    await btn(p, action).click();
    await expect(tab.getByText(action + "d questionnaire")).toBeVisible();
  }
});
test("fictional account settings and manual correction", async ({
  page: p,
}) => {
  await p.goto("/preview");
  await btn(p, "Get Started").click();
  await btn(p, "Sign In").click();
  await btn(p, "Sign up").click();
  await p.getByLabel("Display name").fill("Alex");
  await p.getByLabel("Email", { exact: true }).fill("alex@example.test");
  await p.locator("dialog button.primary").click();
  await expect(p.getByText("Welcome, Alex.")).toBeVisible();
  await btn(p, "Alex ▾").click();
  await btn(p, "Account settings").click();
  await p.getByLabel("Display name").fill("River");
  await btn(p, "Save settings").click();
  await p.reload();
  await expect(p.getByText("Welcome, River.")).toBeVisible();
  await btn(p, "New analysis").click();
  await p
    .locator("#source")
    .fill("Logo pending. mail@example.test +919999999999");
  await p.getByLabel(/Preview email/).check();
  await btn(p, "Apply masking").click();
  await expect(p.locator("#source")).toHaveValue(/\[email\].*\[phone\]/);
  await btn(p, "Analyse").click();
  await btn(p, "Requirements").click();
  await btn(p, "Correct requirement").click();
  await p.getByLabel("Classification").selectOption("Confirmed");
  await btn(p, "Save correction").click();
  await btn(p, "Activity").click();
  await expect(p.locator("#history small")).toContainText("V2");
});
test("printable documents isolate client data and Telugu", async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    if (window.self !== window.top)
      window.print = () => {
        window.parent.document.body.dataset.printed = document.body.innerText;
      };
  });
  await p.goto("/preview");
  await btn(p, "Get Started").click();
  await btn(p, "Use sample request").click();
  await btn(p, "Analyse").click();
  await btn(p, "Clarify").click();
  await btn(p, "Generate Questionnaire for Client").click();
  await p.getByLabel("Language").selectOption("te");
  await btn(p, "Export PDF").click();
  await expect(p.locator("body")).toHaveAttribute("data-printed", /డిపాజిట్/);
  await p.keyboard.press("Escape");
  await btn(p, "Brief").click();
  await btn(p, "Print / Save PDF").click();
  await expect(p.locator("body")).toHaveAttribute(
    "data-printed",
    /Build a booking site/,
  );
  expect(await p.locator("body").getAttribute("data-printed")).not.toMatch(
    /respond\/|Saffron|WordPress/,
  );
});

test("dashboard alert reviews the correct submission once", async ({
  page: p,
  context,
}) => {
  await enter(p);
  await p.getByText("Bakery website", { exact: true }).click();
  await btn(p, "Clarify").click();
  await btn(p, "Generate Questionnaire for Client").click();
  await btn(p, "Share Link").click();
  const url = await p
    .getByRole("dialog")
    .getByText("Open client preview")
    .getAttribute("href");
  await p.keyboard.press("Escape");
  await btn(p, "← All projects").click();
  const tab = await context.newPage();
  await tab.goto(url!);
  await tab.getByLabel("Yes", { exact: true }).check();
  await tab.getByLabel("Phone", { exact: true }).check();
  await tab.getByLabel(/How should staff/).selectOption("WordPress");
  await tab.getByLabel(/When will/).fill("2027-02-15");
  await tab.getByLabel(/When should/).fill("2027-03-20");
  await tab.getByLabel(/budget/).fill("15000");
  await btn(tab, "Review answers").click();
  await btn(tab, "Submit responses").click();
  const alert = p.locator(".notice").filter({ hasText: "Bakery website" });
  await expect(alert).toContainText("6 answers");
  await alert.getByText("Review Updated Details").click();
  await btn(p, "Activity").click();
  await expect(p.locator("#history small")).toContainText("V2");
  await btn(p, "Brief").click();
  await expect(p.locator("#brief")).toHaveValue(/Phone/);
  await btn(p, "Requirements").click();
  await btn(p, "Client clarification 5").click();
  await expect(p.locator("#detail")).toContainText("Client evidence");
  await p.reload();
  await btn(p, "Activity").click();
  await expect(p.locator("#history small")).toContainText("V2");
});
