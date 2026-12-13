import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { launchText } from "@rocket-laboratory/i18n/launch";
import { locales } from "@rocket-laboratory/i18n/locale";
import { uiText } from "@rocket-laboratory/i18n/ui";

test.use({ locale: "en-US" });

const words = launchText("en");
const scene = (page: Page) => page.locator(".launch-review");
const button = (page: Page, key: Parameters<typeof words>[0]) => scene(page).getByRole("button", { name: words(key), exact: true });
const events = (page: Page) => scene(page).locator("[data-launch-event]");
const phase = (page: Page) => scene(page).locator("[data-launch-phase]");
const picture = (page: Page) => scene(page).locator("canvas").evaluate((c: HTMLCanvasElement) => c.toDataURL());
const eventKeys = (page: Page) => events(page).evaluateAll(items => items.map(item => item.getAttribute("data-launch-event")));

async function start(page: Page) {
  await button(page, "prepare").click();
  await expect(phase(page)).toHaveAttribute("data-launch-phase", "ready");
  await button(page, "start").click();
  await expect(phase(page)).toHaveAttribute("data-launch-phase", "countdown");
}

for (const base of ["/", "/Rocket-Laboratory/"]) {
  test("shows the pad, ignition and scripted lift-off locally at " + base, async ({ page, context, baseURL }) => {
    await page.clock.install();
    const unwanted: string[] = [];
    context.on("request", request => {
      const url = new URL(request.url());
      if (url.origin !== baseURL || /\.wasm|\.worker|gpu|three\.|render-3d/i.test(url.pathname)) unwanted.push(url.href);
    });
    await page.goto(base + "launch-check.html");
    await expect(page.getByRole("heading", { name: uiText("en")("launchTitle") })).toBeVisible();
    await expect(scene(page).getByLabel("View from")).toBeEnabled();
    await scene(page).getByLabel(words("example")).selectOption("catalog");
    if (base === "/") {
      for (const view of ["front", "top", "side"]) await scene(page).getByLabel("View from").selectOption(view);
      await scene(page).locator("summary").getByText("Display settings", { exact: true }).click();
      await scene(page).getByLabel("Display quality").selectOption("low");
      await scene(page).getByRole("checkbox", { name: words("facilities") }).uncheck();
      expect(await scene(page).locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.width * canvas.height)).toBeLessThanOrEqual(921600);
    }
    await page.clock.runFor(80);
    const initial = await picture(page);
    expect(initial).not.toBe("data:,");
    await start(page);
    await expect(scene(page).locator("[data-countdown]")).toBeVisible();
    await page.clock.runFor(3100);
    await expect(phase(page)).toHaveAttribute("data-launch-phase", "ignition");
    expect(await picture(page)).not.toBe(initial);
    await page.clock.runFor(1000);
    await expect(phase(page)).toHaveAttribute("data-launch-phase", "departure");
    await page.clock.runFor(1800);
    await expect(phase(page)).toHaveAttribute("data-launch-phase", "ascending");
    await page.clock.runFor(2400);
    await expect(phase(page)).toHaveAttribute("data-launch-phase", "completed");
    expect(await eventKeys(page)).toEqual(["preparing", "ready", "countdown", "ignition", "departure", "ascending", "completed"]);
    expect(await events(page).evaluateAll(items => items.every(item => item.getAttribute("data-event-source") === "fictional-scene"))).toBe(true);
    expect(unwanted).toEqual([]);
  });
}

test("cancels, stops and replays both authored failure branches with distinct session IDs", async ({ page }) => {
  await page.clock.install();
  await page.goto("/launch-check.html");
  await button(page, "prepare").focus();
  await page.keyboard.press("Enter");
  await expect(button(page, "start")).toBeFocused();
  await page.keyboard.press("Enter");
  await button(page, "cancel").focus();
  await page.keyboard.press("Enter");
  await expect(phase(page)).toHaveText(words("canceled"));
  const first = await events(page).first().getAttribute("data-event-id");
  await button(page, "restart").click();
  await expect(button(page, "stop")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(phase(page)).toHaveText(words("stopped"));
  expect(await events(page).first().getAttribute("data-event-id")).not.toBe(first);
  for (const branch of ["ignition-failed", "departure-failed"]) {
    await scene(page).getByLabel(words("scenario")).selectOption(branch);
    await button(page, "restart").click();
    await expect(phase(page)).toHaveAttribute("data-launch-phase", "countdown");
    await page.clock.runFor(5800);
    await expect(phase(page)).toHaveText(words("failed"));
    await expect(scene(page).getByText(words(branch === "ignition-failed" ? "ignitionReason" : "departureReason"))).toBeVisible();
    expect((await eventKeys(page)).includes("departure")).toBe(branch === "departure-failed");
    expect((await eventKeys(page)).includes("ascending")).toBe(false);
  }
});

test("keeps approved science and the previous assembly capture when leaving and re-entering the editor preview", async ({ page, context }) => {
  await page.clock.install();
  const runtime: string[] = [];
  context.on("request", request => { if (/\.worker|\.wasm/i.test(request.url())) runtime.push(request.url()); });
  await page.goto("/vehicle-check.html");
  await page.getByRole("button", { name: "Edit shape", exact: true }).click();
  await page.getByRole("textbox", { name: "Color value" }).fill("#B35134");
  await page.getByRole("button", { name: "Apply changes", exact: true }).click();
  await page.getByRole("button", { name: "Physics experiments", exact: true }).click();
  await page.getByRole("button", { name: "Check input values", exact: true }).click();
  await page.getByRole("button", { name: "Link experiment", exact: true }).click();
  await page.getByRole("button", { name: "Start experiment", exact: true }).click();
  await expect(page.locator("[data-linked-record]")).toHaveCount(1);
  const experiment = await page.locator("[data-linked-record]").textContent();
  const link = await page.locator("[data-science-link]").textContent();
  const assembly = page.locator(".vehicle-review pre code");
  const original = await assembly.textContent();
  const before = [...runtime];
  await page.getByRole("button", { name: words("open"), exact: true }).click();
  await start(page);
  const ref = scene(page).locator("[data-launch-design]");
  const revision = await ref.getAttribute("data-launch-revision");
  await expect.poll(() => scene(page).locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
    const pixels = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index] === 179 && pixels[index + 1] === 81 && pixels[index + 2] === 52) return true;
    }
    return false;
  })).toBe(true);
  await page.clock.runFor(4600);
  await button(page, "back").click();
  await expect(page.getByRole("button", { name: words("open"), exact: true })).toBeFocused();
  expect(await assembly.textContent()).toBe(original);
  expect(await page.locator("[data-linked-record]").textContent()).toBe(experiment);
  expect(await page.locator("[data-science-link]").textContent()).toBe(link);
  await page.getByRole("button", { name: "Add stage", exact: true }).click();
  await page.getByRole("button", { name: words("open"), exact: true }).click();
  await expect(ref).toHaveAttribute("data-launch-revision", revision!);
  await expect(phase(page)).toHaveText(words("stopped"));
  await button(page, "prepare").click();
  await expect(ref).toHaveAttribute("data-launch-revision", String(Number(revision) + 1));
  expect(runtime).toEqual(before);
});

test("reads the same scene in five languages without Canvas on a 360px screen", async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => { Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null }); });
  await page.goto("/launch-check.html");
  await expect(scene(page).getByText(words("unavailable"))).toBeVisible();
  await scene(page).locator("summary").getByText("Display settings", { exact: true }).click();
  await expect(scene(page).getByLabel(words("effects"))).toHaveValue("reduced");
  await start(page);
  const id = await events(page).first().getAttribute("data-event-id");
  let previous = "en" as (typeof locales)[number];
  for (const locale of locales) {
    await scene(page).getByLabel(uiText(previous)("language")).selectOption(locale);
    previous = locale;
    await expect(scene(page).getByRole("heading", { name: uiText(locale)("launchTitle") })).toBeVisible();
    await expect(scene(page).getByRole("heading", { name: launchText(locale)("timeline") })).toBeVisible();
    await scene(page).getByRole("combobox", { name: uiText(locale)("theme") }).selectOption("light");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    await scene(page).getByRole("combobox", { name: uiText(locale)("theme") }).selectOption("dark");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    expect(await events(page).first().getAttribute("data-event-id")).toBe(id);
  }
  await page.clock.runFor(8000);
  await expect(phase(page)).toHaveText(launchText(previous)("completed"));
});

test("releases the canvas on display loss and suspends scene time on pagehide", async ({ page }) => {
  await page.clock.install();
  await page.goto("/launch-check.html");
  await expect(scene(page).getByLabel("View from")).toBeEnabled();
  await start(page);
  await page.clock.runFor(3200);
  await expect(phase(page)).toHaveAttribute("data-launch-phase", "ignition");
  await scene(page).locator("canvas").dispatchEvent("contextlost");
  await expect(phase(page)).toHaveText(words("displayError"));
  expect(await scene(page).locator("canvas").evaluate((c: HTMLCanvasElement) => c.width * c.height)).toBe(0);
  const frozen = await eventKeys(page);
  await page.clock.runFor(6000);
  expect(await eventKeys(page)).toEqual(frozen);
  await button(page, "restart").click();
  await expect(phase(page)).toHaveAttribute("data-launch-phase", "countdown");
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  await page.clock.runFor(8200);
  await expect(phase(page)).toHaveAttribute("data-launch-phase", "countdown");
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await page.clock.runFor(8300);
  await expect(phase(page)).toHaveAttribute("data-launch-phase", "completed");
});
