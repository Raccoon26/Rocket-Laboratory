import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { launchText } from "@rocket-laboratory/i18n/launch";
import { locales } from "@rocket-laboratory/i18n/locale";
import { uiText } from "@rocket-laboratory/i18n/ui";

test.use({ locale: "en-US" });

const words = launchText("en");
const mission = (page: Page) => page.locator(".launch-review");
const state = (page: Page) => mission(page).locator("[data-launch-phase]");
const event = (page: Page, kind: string) => mission(page).locator(`[data-launch-event="${kind}"]`);
const button = (page: Page, name: string) => mission(page).getByRole("button", { name, exact: true });
const canvas = (page: Page) => mission(page).locator("canvas");
const image = (page: Page) => canvas(page).evaluate((element: HTMLCanvasElement) => element.toDataURL());

async function start(page: Page, scenario = "spaceflight") {
  await mission(page).getByLabel(words("scenario")).selectOption(scenario);
  await button(page, words("prepare")).focus();
  await page.keyboard.press("Enter");
  await expect(button(page, words("start"))).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-launch-phase", "countdown");
}

test("shows the atmosphere and space, the captured assembly, and all seven flight cues", async ({ page, context, baseURL }) => {
  await page.clock.install();
  const unwanted: string[] = [];
  context.on("request", request => {
    const url = new URL(request.url());
    if (url.origin !== baseURL || /\.wasm|\.worker|gpu|three\.|render-3d/i.test(url.pathname)) unwanted.push(url.pathname);
  });
  await page.goto("/Rocket-Laboratory/launch-check.html");
  await expect(mission(page).getByLabel("View from")).toBeEnabled();
  await mission(page).getByLabel(words("example")).selectOption("stack");
  await start(page);
  const layout = mission(page).locator("[data-launch-site]");
  const revision = await layout.getAttribute("data-launch-site-revision");
  const source = mission(page).locator("[data-launch-design]");
  const confirmed = await source.getAttribute("data-launch-revision");
  await page.clock.runFor(6400);
  await expect(mission(page).locator("[data-flight-region]")).toHaveText(words("atmosphere"));
  const atmosphere = await image(page);
  await page.clock.runFor(3500);
  await expect(mission(page).locator("[data-flight-region]")).toHaveText(words("space"));
  expect(await image(page)).not.toBe(atmosphere);
  await page.clock.runFor(2200);
  await expect(event(page, "payload-visible")).toBeVisible();
  const before = await image(page);
  await page.clock.runFor(3000);
  await expect(event(page, "panels-deployed")).toBeVisible();
  await expect(state(page)).toHaveAttribute("data-launch-phase", "completed");
  expect(await image(page)).not.toBe(before);
  const events = mission(page).locator("[data-launch-event]");
  expect(await events.evaluateAll(rows => rows.slice(6).map(row => row.getAttribute("data-launch-event"))))
    .toEqual(["atmosphere", "booster-separated", "stage-separated", "space", "fairing-separated", "payload-visible",
      "panels-deployed", "completed"]);
  expect(await events.evaluateAll(rows => rows.every(row => row.getAttribute("data-event-source") === "fictional-scene"))).toBe(true);
  await expect(layout).toHaveAttribute("data-launch-site-revision", revision!);
  await expect(source).toHaveAttribute("data-launch-revision", confirmed!);
  expect(unwanted).toEqual([]);
});

test("cancels, freezes an in-flight stop, reports the scripted failure, and recovers in a fresh session", async ({ page }) => {
  await page.clock.install();
  await page.goto("/launch-check.html");
  await start(page, "deployment-failed");
  await button(page, words("cancel")).click();
  await expect(state(page)).toHaveText(words("canceled"));
  const id = await event(page, "preparing").getAttribute("data-event-id");
  await button(page, words("restart")).click();
  await page.clock.runFor(9800);
  await button(page, words("stop")).click();
  await expect(state(page)).toHaveText(words("stopped"));
  await page.clock.runFor(10000);
  await expect(event(page, "payload-visible")).toHaveCount(0);
  await expect(event(page, "preparing")).not.toHaveAttribute("data-event-id", id!);
  await button(page, words("restart")).click();
  await page.clock.runFor(13100);
  await expect(state(page)).toHaveText(words("failed"));
  await expect(mission(page).getByText(words("deploymentReason"))).toBeVisible();
  await expect(event(page, "payload-visible")).toBeVisible();
  await expect(event(page, "panels-deployed")).toHaveCount(0);
  await mission(page).getByLabel(words("scenario")).selectOption("spaceflight");
  await button(page, words("restart")).click();
  await page.clock.runFor(15100);
  await expect(state(page)).toHaveText(words("completed"));
  await expect(event(page, "panels-deployed")).toBeVisible();
});

test("keeps all flight events accessible at 360px in five languages without Canvas", async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => { Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null }); });
  await page.goto("/launch-check.html");
  await expect(mission(page).getByText(words("unavailable"))).toBeVisible();
  await mission(page).getByText("Display settings", { exact: true }).click();
  await expect(mission(page).getByLabel(words("effects"))).toHaveValue("reduced");
  await start(page);
  await page.clock.runFor(15100);
  const id = await event(page, "panels-deployed").getAttribute("data-event-id");
  let previous: (typeof locales)[number] = locales[0];
  for (const locale of locales) {
    await mission(page).getByLabel(uiText(previous)("language")).selectOption(locale);
    await expect(mission(page).locator("[data-flight-region]")).toHaveText(launchText(locale)("space"));
    await expect(event(page, "panels-deployed")).toContainText(launchText(locale)("panels-deployed"));
    await expect(event(page, "panels-deployed")).toHaveAttribute("data-event-id", id!);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    previous = locale;
  }
});
