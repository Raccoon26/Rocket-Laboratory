import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { cameraText } from "@rocket-laboratory/i18n/camera";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { locales } from "@rocket-laboratory/i18n/locale";
import { vehicleHistoryText } from "@rocket-laboratory/i18n/vehicle-history";

test.use({ locale: "en-US" });
const words = cameraText("en");
const ui = uiText("en");
const pane = (page: Page, id: number) => page.locator(`[data-camera-id="${id}"]`);
const timeline = (page: Page) => page.locator("[data-launch-event]");
const mode = (page: Page) => page.getByRole("combobox", { name: words("presetMode"), exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const eventKey = (page: Page) => timeline(page).evaluateAll(rows => rows.map(row => [row.getAttribute("data-event-id"),
  row.getAttribute("data-event-source"), row.textContent]));
async function controls(page: Page) { await page.locator("summary").getByText(words("cameras"), { exact: true }).click(); }
async function viewCount(page: Page, count: number) {
  await page.getByRole("combobox", { name: words("count"), exact: true }).selectOption(String(count));
}
async function running(page: Page, scenario: string) {
  await page.getByLabel("Scene script", { exact: true }).selectOption(scenario);
  await button(page, "Prepare scene").click();
  await button(page, "Start launch scene").click();
}

test("shares one scene clock across four independent cameras and recovers one failed view", async ({ page, context, baseURL }) => {
  const network: string[] = [];
  context.on("request", request => {
    if (new URL(request.url()).origin !== baseURL || /\.worker|\.wasm|webgpu|three\./i.test(request.url())) network.push(request.url());
  });
  await page.clock.install();
  await page.goto("/Rocket-Laboratory/launch-check.html");
  await controls(page);
  for (const count of [2, 3, 4]) {
    await viewCount(page, count);
    await expect(page.locator(".camera-pane")).toHaveCount(count);
  }
  await button(page, words("pane", { number: "3" })).click();
  await mode(page).selectOption("top");
  await expect(pane(page, 3)).toHaveAttribute("data-camera-view", "top");
  await expect(pane(page, 1)).toHaveAttribute("data-camera-view", "side");
  await pane(page, 3).getByRole("region").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("+");
  await expect(pane(page, 3)).toHaveAttribute("data-camera-pan", "40,0");
  await expect(pane(page, 3)).toHaveAttribute("data-camera-zoom", "1.25");
  await expect(pane(page, 1)).toHaveAttribute("data-camera-zoom", "1");
  await running(page, "spaceflight");
  await page.clock.runFor(8400);
  await button(page, "Pause scene").click();
  const snapshot = await eventKey(page);
  const time = await pane(page, 1).getAttribute("data-camera-time");
  for (const id of [2, 3, 4]) await expect(pane(page, id)).toHaveAttribute("data-camera-time", time!);
  const lost = pane(page, 3).locator("canvas");
  await lost.evaluate(canvas => canvas.dispatchEvent(new Event("contextlost")));
  expect(await lost.evaluate((canvas: HTMLCanvasElement) => canvas.width * canvas.height)).toBe(0);
  await expect.poll(() => pane(page, 1).locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.width)).toBeGreaterThan(0);
  await pane(page, 3).getByRole("button", { name: words("retry") }).click();
  await expect.poll(() => lost.evaluate((canvas: HTMLCanvasElement) => canvas.width)).toBeGreaterThan(0);
  const removed = await pane(page, 4).locator("canvas").elementHandle();
  await viewCount(page, 2);
  await expect(page.locator(".camera-pane")).toHaveCount(2);
  await expect.poll(() => removed!.evaluate((canvas: HTMLCanvasElement) => canvas.width * canvas.height)).toBe(0);
  expect(await eventKey(page)).toEqual(snapshot);
  await button(page, "Stop scene").click();
  const historyWords = vehicleHistoryText("en");
  await button(page, historyWords("record")).click();
  await page.locator("summary").getByText(historyWords("history"), { exact: true }).click();
  const history = page.getByRole("region", { name: historyWords("history"), exact: true });
  const record = history.locator("[data-mission-id]");
  const identity = await record.evaluate(row => [row.getAttribute("data-mission-id"), row.getAttribute("data-mission-revision")]);
  const total = await history.locator("[data-history-total]").allTextContents();
  const stopped = await eventKey(page);
  await viewCount(page, 4);
  await button(page, words("pane", { number: "4" })).click();
  await mode(page).selectOption("stage");
  await viewCount(page, 1);
  await expect(record).toHaveCount(1);
  expect(await record.evaluate(row => [row.getAttribute("data-mission-id"), row.getAttribute("data-mission-revision")])).toEqual(identity);
  expect(await history.locator("[data-history-total]").allTextContents()).toEqual(total);
  expect(await eventKey(page)).toEqual(stopped);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  expect(await pane(page, 1).locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.width * canvas.height)).toBe(0);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await expect.poll(() => pane(page, 1).locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.width * canvas.height)).toBeGreaterThan(0);
  expect(await eventKey(page)).toEqual(stopped);
  expect(network).toEqual([]);
});

test("updates saved camera views and allows manual override of scripted camera cuts", async ({ page }) => {
  await page.clock.install();
  await page.goto("/launch-check.html");
  await controls(page);
  await mode(page).selectOption("cinematic");
  await page.getByLabel("Choose a rocket").selectOption("catalog");
  await running(page, "spaceflight");
  await expect(pane(page, 1)).toHaveAttribute("data-camera-effective", "pad");
  await page.clock.runFor(7600);
  await expect(pane(page, 1)).toHaveAttribute("data-camera-effective", "detached");
  await expect(pane(page, 1)).toHaveAttribute("data-camera-target", "booster");
  await button(page, ui("zoomIn")).click();
  await expect(pane(page, 1)).toHaveAttribute("data-camera-effective", "free");
  await expect(page.getByText(words("autoPaused"))).toBeVisible();
  await button(page, words("resume")).click();
  await expect(pane(page, 1)).toHaveAttribute("data-camera-effective", "detached");
  await button(page, "Pause scene").click();
  await mode(page).selectOption("front");
  await page.locator("summary").getByText(words("personal"), { exact: true }).click();
  await page.getByLabel(words("name")).fill("Survey");
  await button(page, words("save")).click();
  const select = page.getByRole("combobox", { name: words("personal"), exact: true });
  const saved = await select.inputValue();
  await mode(page).selectOption("top");
  await pane(page, 1).getByRole("region").focus();
  await page.keyboard.press("ArrowUp");
  await expect(select).toHaveValue(saved);
  await page.getByLabel(words("name")).fill("Survey above");
  await button(page, words("update")).click();
  await select.selectOption("");
  await mode(page).selectOption("front");
  await select.selectOption(saved);
  await expect(pane(page, 1)).toHaveAttribute("data-camera-view", "top");
  await expect(pane(page, 1)).toHaveAttribute("data-camera-pan", "0,-40");
  await button(page, words("remove")).click();
  await expect(select.locator("option")).toHaveCount(1);
});

test("preserves canonical science input and results across camera count and an orbital preset", async ({ page }) => {
  await page.addInitScript(() => {
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message: { body?: { kind?: string; config?: unknown } }, ...args: unknown[]) {
      if (message.body?.kind === "run") {
        document.body.dataset.cameraRunCount = String(Number(document.body.dataset.cameraRunCount ?? 0) + 1);
        document.body.dataset.cameraInput = JSON.stringify(message.body.config);
        this.addEventListener("message", event => {
          if (event.data.body?.kind === "report") document.body.dataset.cameraResult = JSON.stringify(event.data.body.result,
            (key, value: unknown) => ["runId", "workMs"].includes(key) ? undefined : value);
        });
      }
      Reflect.apply(send, this, [message, ...args]);
    };
  });
  await page.goto("/render-check.html");
  await controls(page);
  await mode(page).selectOption("orbit");
  await expect(page.getByText(words("orbitMissing"))).toBeVisible();
  await page.getByLabel(ui("examples")).selectOption("elliptic-orbit");
  await button(page, ui("run")).click();
  await expect(page.locator("body")).toHaveAttribute("data-camera-result", /COMPLETED/);
  await expect(pane(page, 1)).toHaveAttribute("data-camera-effective", "orbit");
  const before = await page.locator("body").getAttribute("data-camera-result");
  const input = await page.locator("body").getAttribute("data-camera-input");
  await viewCount(page, 4);
  await button(page, words("pane", { number: "4" })).click();
  await mode(page).selectOption("body-system");
  await expect(pane(page, 4)).toHaveAttribute("data-camera-effective", "body-system");
  await expect(page.locator("body")).toHaveAttribute("data-camera-run-count", "1");
  await page.evaluate(() => { delete document.body.dataset.cameraResult; });
  await button(page, ui("run")).click();
  await expect(page.locator("body")).toHaveAttribute("data-camera-result", before!);
  await expect(page.locator("body")).toHaveAttribute("data-camera-input", input!);
  await expect(page.locator("body")).toHaveAttribute("data-camera-run-count", "2");
});

test("keeps camera settings and text access at 360px across five languages with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => { Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null }); });
  await page.goto("/launch-check.html");
  await controls(page);
  await viewCount(page, 4);
  await button(page, words("pane", { number: "4" })).click();
  await mode(page).selectOption("cinematic");
  await expect(page.getByText(words("motionLimited"))).toBeVisible();
  await expect(page.locator(".camera-pane")).toHaveCount(1);
  const launch = page.locator(".launch-review");
  let previous: (typeof locales)[number] = "en";
  for (const locale of locales) {
    await launch.getByLabel(uiText(previous)("language")).selectOption(locale);
    await launch.getByRole("combobox", { name: uiText(locale)("theme") }).selectOption("light");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    await launch.getByRole("combobox", { name: uiText(locale)("theme") }).selectOption("dark");
    await expect(pane(page, 4)).toHaveAttribute("data-camera-mode", "cinematic");
    await expect(page.getByText(cameraText(locale)("single"))).toBeVisible();
    previous = locale;
  }
});
