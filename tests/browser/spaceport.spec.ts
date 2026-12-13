import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { spaceportText } from "@rocket-laboratory/i18n/spaceport";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { locales } from "@rocket-laboratory/i18n/locale";

test.use({ locale: "en-US" });
const editor = (page: Page) => page.locator(".spaceport-review");
const mission = (page: Page) => page.locator(".launch-review");
const status = (page: Page) => mission(page).locator("[data-launch-phase]");
const site = (page: Page) => editor(page).locator("[data-spaceport-revision]");
const button = (page: Page, area: "editor" | "mission", name: string) =>
  (area === "editor" ? editor(page) : mission(page)).getByRole("button", { name, exact: true });
const events = (page: Page) => mission(page).locator("[data-launch-event]");

async function start(page: Page) {
  await button(page, "mission", "Prepare scene").click();
  await button(page, "mission", "Start launch scene").click();
  await expect(status(page)).toHaveAttribute("data-launch-phase", "countdown");
}

test("adds, drags, edits and restores visual facilities with keyboard alternatives", async ({ page }) => {
  await page.goto("/launch-check.html#spaceport");
  await expect(editor(page).getByLabel("View from")).toBeEnabled();
  page.once("dialog", dialog => dialog.accept());
  await button(page, "editor", "New spaceport").click();
  const viewport = editor(page).getByRole("region", { name: "Observation area", exact: true });
  await expect(site(page)).toHaveAttribute("data-spaceport-revision", "1");
  await button(page, "editor", "Add facility").focus();
  await page.keyboard.press("Enter");
  await expect(site(page)).toHaveAttribute("data-spaceport-revision", "2");
  await expect(editor(page).getByRole("checkbox", { name: /Launch platform/ })).toBeChecked();
  await button(page, "editor", "Move facilities in the view").click();
  await viewport.scrollIntoViewIfNeeded();
  const bounds = (await viewport.boundingBox())!;
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2 + 36, bounds.y + bounds.height / 2, { steps: 4 });
  await expect(site(page)).toHaveAttribute("data-spaceport-revision", "2");
  await page.mouse.up();
  await expect(site(page)).toHaveAttribute("data-spaceport-revision", "3");
  const position = editor(page).getByRole("textbox", { name: "X offset", exact: true });
  await expect(position).not.toHaveValue("0");
  await position.fill("25");
  await expect(position).toHaveAttribute("aria-invalid", "true");
  await editor(page).locator(".facility-form").last().getByRole("button", { name: "Apply changes", exact: true }).click();
  await expect(position).toBeFocused();
  await expect(site(page)).toHaveAttribute("data-spaceport-revision", "3");
  await position.fill("1.25");
  await editor(page).getByRole("textbox", { name: "Direction (degrees)", exact: true }).fill("45");
  await editor(page).locator(".facility-form").last().getByRole("button", { name: "Apply changes", exact: true }).click();
  await expect(site(page)).toHaveAttribute("data-spaceport-revision", "4");
  await editor(page).getByLabel("Facility type", { exact: true }).selectOption("camera");
  await button(page, "editor", "Add facility").dragTo(viewport, { targetPosition: { x: 150, y: 120 } });
  await expect(editor(page).locator("[data-facility=camera]")).toHaveCount(1);
  await button(page, "editor", "Duplicate").click();
  await expect(editor(page).locator("[data-facility=camera]")).toHaveCount(2);
  await button(page, "editor", "Remove").click();
  await expect(editor(page).locator("[data-facility=camera]")).toHaveCount(1);
  await button(page, "editor", "Undo").click();
  await expect(editor(page).locator("[data-facility=camera]")).toHaveCount(2);
  await button(page, "editor", "Redo").click();
  await expect(editor(page).locator("[data-facility=camera]")).toHaveCount(1);
});

test("captures the displayed revision and keeps a manual hold across page visibility changes", async ({ page, context, baseURL }) => {
  const unwanted: string[] = [];
  context.on("request", request => {
    if (new URL(request.url()).origin !== baseURL || /\.worker|\.wasm|webgpu|render-3d|three\./i.test(request.url())) unwanted.push(request.url());
  });
  await page.clock.install();
  await page.goto("/Rocket-Laboratory/launch-check.html");
  await start(page);
  const capture = mission(page).locator("[data-launch-site-revision]");
  await expect(capture).toHaveAttribute("data-launch-site-revision", "1");
  await page.clock.runFor(1300);
  await button(page, "mission", "Pause scene").click();
  await expect(status(page)).toHaveText("Scene paused");
  const time = await mission(page).getByRole("progressbar").getAttribute("value");
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  });
  await page.clock.runFor(8000);
  expect(await mission(page).getByRole("progressbar").getAttribute("value")).toBe(time);
  await button(page, "mission", "Design a spaceport").click();
  await editor(page).getByLabel("Setting", { exact: true }).selectOption("coast");
  await editor(page).getByLabel("Time of day", { exact: true }).selectOption("night");
  await editor(page).getByLabel("Sky and weather", { exact: true }).selectOption("rain");
  await expect(site(page)).toHaveAttribute("data-spaceport-revision", "4");
  await button(page, "editor", "Mission Control").click();
  await expect(capture).toHaveAttribute("data-launch-site-revision", "1");
  await expect(status(page)).toHaveText("Scene paused");
  const resume = button(page, "mission", "Continue scene");
  await resume.focus();
  await page.clock.runFor(32);
  await expect(resume).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(status(page)).not.toHaveText("Scene paused");
  await page.clock.runFor(1300);
  expect(Number(await mission(page).getByRole("progressbar").getAttribute("value"))).toBeGreaterThan(Number(time));
  await button(page, "mission", "Pause scene").click();
  await button(page, "mission", "Stop scene").click();
  await expect(status(page)).toHaveText("Scene stopped");
  expect(await events(page).evaluateAll(items => items.map(item => item.getAttribute("data-launch-event")))).toEqual([
    "preparing", "ready", "countdown", "held", "resumed", "held", "stopped",
  ]);
  await button(page, "mission", "Restart scene").click();
  await expect(capture).toHaveAttribute("data-launch-site-revision", "4");
  await expect(mission(page).getByText("Coast · Night · Rain", { exact: true })).toBeVisible();
  await button(page, "mission", "Cancel scene").click();
  await button(page, "mission", "Reset scene").click();
  await expect(events(page)).toHaveCount(0);
  const archive = mission(page).locator("[data-archived-scene]");
  await expect(archive).toHaveCount(2);
  await expect(archive.nth(1)).toContainText("Scene stopped");
  await expect(archive.nth(0)).toContainText("Scene canceled");
  expect(unwanted).toEqual([]);
});

test("keeps editing and the control room usable in five languages without Canvas on a narrow screen", async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null }); });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/launch-check.html#spaceport");
  await expect(editor(page).getByText(/2D view is unavailable/)).toBeVisible();
  await editor(page).getByLabel("Facility type", { exact: true }).selectOption("recoveryShip");
  await button(page, "editor", "Add facility").click();
  const langKeys = locales;
  let previous = "en" as (typeof locales)[number];
  for (const locale of langKeys) {
    await editor(page).getByLabel(uiText(previous)("language")).selectOption(locale);
    previous = locale;
    const words = spaceportText(locale);
    await expect(editor(page).getByRole("heading", { name: words("designer"), exact: true })).toBeVisible();
    await expect(editor(page).getByLabel(words("type"), { exact: true })).toHaveValue("recoveryShip");
    await editor(page).getByRole("combobox", { name: uiText(locale)("theme") }).selectOption("light");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    await editor(page).getByRole("button", { name: words("controlRoom"), exact: true }).click();
    await expect(mission(page).getByRole("heading", { name: words("controlRoom"), exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    await mission(page).getByRole("button", { name: words("designer"), exact: true }).click();
  }
  await editor(page).getByLabel(uiText(previous)("language")).selectOption("en");
  await editor(page).getByRole("checkbox", { name: /Launch platform/ }).check();
  await button(page, "editor", "Hide selected").click();
  await button(page, "editor", "Mission Control").click();
  await button(page, "mission", "Prepare scene").click();
  await expect(mission(page).getByRole("alert")).toHaveText("Show or add a launch platform to prepare the scene.");
  await expect(events(page)).toHaveCount(0);
});

test("shows independently approved science and keeps its record while editing and controlling the fictional scene", async ({ page }) => {
  await page.clock.install();
  await page.goto("/vehicle-check.html");
  await page.getByRole("button", { name: "Physics experiments", exact: true }).click();
  await page.getByRole("button", { name: "Check input values", exact: true }).click();
  await page.getByRole("button", { name: "Link experiment", exact: true }).click();
  await page.getByRole("button", { name: "Start experiment", exact: true }).click();
  await expect(page.locator("[data-linked-record]")).toHaveCount(1);
  const record = await page.locator("[data-linked-record]").textContent();
  const inputs = await page.locator("[data-science-link]").textContent();
  await page.getByRole("button", { name: "Design a spaceport", exact: true }).click();
  await expect(editor(page).getByRole("heading", { name: "Design a spaceport", exact: true })).toBeVisible();
  await editor(page).getByLabel("Facility layout sample").selectOption("desert");
  await button(page, "editor", "Load layout sample").click();
  await button(page, "editor", "Mission Control").click();
  await mission(page).getByText("Scene readiness", { exact: true }).click();
  await expect(mission(page).getByText(/Linked approved input · .*LIMITED/)).toBeVisible();
  await expect(mission(page).getByText("Planned for a later stage")).toBeVisible();
  await start(page);
  await button(page, "mission", "Pause scene").click();
  await button(page, "mission", "Continue scene").click();
  await button(page, "mission", "Stop scene").click();
  await button(page, "mission", "Return to assembly").click();
  expect(await page.locator("[data-linked-record]").textContent()).toBe(record);
  expect(await page.locator("[data-science-link]").textContent()).toBe(inputs);
});
