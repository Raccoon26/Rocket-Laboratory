import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";
import { offlineText } from "@rocket-laboratory/i18n/offline";
import { libraryText } from "@rocket-laboratory/i18n/science-library";
import { locales } from "@rocket-laboratory/i18n/locale";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { analysisText } from "@rocket-laboratory/i18n/analysis";
import { replayText } from "@rocket-laboratory/i18n/replay";
import { projectText } from "@rocket-laboratory/i18n/project";
import { launchText } from "@rocket-laboratory/i18n/launch";
import { spaceportText } from "@rocket-laboratory/i18n/spaceport";
import { vehicleHistoryText } from "@rocket-laboratory/i18n/vehicle-history";
import { cameraText } from "@rocket-laboratory/i18n/camera";

test.use({ serviceWorkers: "allow", locale: "en-US" });
const text = offlineText("en"), ui = uiText("en"), replay = replayText("en"), project = projectText("en"),
  analysis = analysisText("en"), library = libraryText("en");
const settings = (page: Page) => page.locator(".site-tools summary");
const panel = (page: Page) => page.locator(".offline-tools");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function saveOffline(page: Page) {
  const started = performance.now();
  await settings(page).click();
  await button(page, text("offlinePrepare")).click();
  await expect(panel(page)).toHaveAttribute("data-offline-state", "ready", { timeout: 16000 });
  return performance.now() - started;
}

function observeOrigin(context: BrowserContext, origin: string) {
  const unexpected: string[] = [];
  context.on("request", request => {
    const url = new URL(request.url());
    if (/^(https?|wss?):$/.test(url.protocol) && (url.origin !== origin || url.searchParams.has("project") || request.method() !== "GET"))
      unexpected.push(request.url());
  });
  return unexpected;
}

for (const base of ["/", "/Rocket-Laboratory/"]) {
  test("opens CPU education and the science library in a new offline tab at " + base, async ({ page, context, baseURL }) => {
    test.setTimeout(40_000);
    const unexpected = observeOrigin(context, baseURL!);
    const coldStart = performance.now();
    await page.goto(base);
    const coldMs = performance.now() - coldStart;
    const prepareMs = await saveOffline(page);
    const workerScope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    expect(workerScope).toBe(baseURL + base);
    const installed = await page.evaluate(async () => {
      const manifestUrl = document.querySelector<HTMLLinkElement>("link[rel=manifest]")!.href;
      const manifest = await (await fetch(manifestUrl)).json();
      const release = await (await fetch(new URL("offline-release.json", manifestUrl))).json();
      const estimate = await navigator.storage.estimate();
      const version = release.version as string;
      const cache = await caches.open("rocket-laboratory.offline:v1:" + release.base + ":release-" + version);
      return { manifest, required: release.files.filter((n: { required: boolean }) => n.required),
        paths: (await cache.keys()).map(item => new URL(item.url).pathname), estimate };
    });
    expect(installed.manifest).toMatchObject({ start_url: base, scope: base, display: "standalone" });
    expect(installed.manifest.icons.map((icon: {sizes: string}) => icon.sizes)).toEqual(["192x192", "512x512"]);
    expect(installed.paths.length).toBe(installed.required.length);
    expect(installed.paths.some((path: string) => /gpu-check|webgpu|kernel-simd|\.worker.*3d/i.test(path))).toBe(false);
    expect(installed.required.reduce((sum: number, item: { gzip: number }) => sum + item.gzip, 0)).toBeLessThan(3 * 1024 ** 2);

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("h1")).toBeVisible();
    const other = await context.newPage();
    const opened = performance.now();
    await other.goto(base + "science-library.html");
    await expect(other.getByRole("heading", { name: text("library"), exact: true })).toBeVisible();
    const libraryMs = performance.now() - opened;
    await expect(other.locator("[data-science-status=UNVERIFIED]")).toHaveCount(26);
    await expect(other.locator("[data-science-status=LIMITED]")).toHaveCount(7);
    let workerCount = 0;
    other.on("worker", () => workerCount++);
    const search = other.getByRole("searchbox", { name: library("librarySearch") });
    const searchStart = performance.now();
    await search.fill("PM-01");
    const candidate = other.locator("[data-science-model=PM-01]");
    await candidate.locator("summary").press("Enter");
    await expect(candidate.getByText(library("libraryUnavailable"))).toBeVisible();
    await expect(candidate.getByRole("link")).toHaveCount(0);
    const searchMs = performance.now() - searchStart;
    await search.fill("education.particle");
    const model = other.locator('[data-science-model="education.particle"]');
    await model.locator("summary").click();
    await expect(model.getByText(library("libraryEvidence"))).toBeVisible();
    expect(workerCount).toBe(0);
    await model.getByRole("link", { name: /steady force/ }).click();
    const start = performance.now();
    await button(other, ui("run")).click();
    await expect(button(other, ui("run"))).toBeEnabled();
    const runMs = performance.now() - start;
    await other.locator("summary").getByText(analysis("title"), { exact: true }).click();
    await expect(other.locator("[data-analysis-sample]").last()).toHaveAttribute("data-analysis-sample", "75");
    await other.locator("summary").getByText(replay("replay"), { exact: true }).click();
    await other.getByRole("slider", { name: new RegExp(replay("seek")) }).press("End");
    await expect(other.locator("[data-replay-observation]")).toHaveAttribute("data-replay-observation", "exact");

    for (const [label, extension] of [[replay("json"), "json"], [replay("csv"), "csv"], [replay("png"), "png"]]) {
      const pending = other.waitForEvent("download");
      await button(other, label!).click();
      expect((await pending).suggestedFilename()).toMatch(new RegExp(extension + "$"));
    }
    await other.locator(".project-library summary").first().click();
    await other.locator(".project-library").getByLabel(project("name"), { exact: true }).fill("Offline student");
    const saving = performance.now();
    await button(other, project("saveWorkspace")).click();
    await expect(other.locator("[data-project-status]")).toHaveAttribute("data-project-status", "saved");
    const saveMs = performance.now() - saving;
    const address = new URL(other.url());
    expect(address.searchParams.has("project")).toBe(false);
    expect(new URLSearchParams(address.hash.slice(1)).has("project")).toBe(true);
    await other.reload();
    await other.locator(".project-library summary").first().click();
    await expect(other.locator("[data-project-status]")).toHaveAttribute("data-project-status", "saved");
    await expect(other.locator(".project-library").getByLabel(project("name"), { exact: true })).toHaveValue("Offline student");
    const backup = other.waitForEvent("download");
    await button(other, project("backup")).click();
    const downloaded = await backup;
    const restored = await context.newPage();
    await restored.goto(base + "render-check.html");
    await restored.locator(".project-library summary").first().click();
    await restored.locator(".project-library").getByLabel(project("import"), { exact: true }).setInputFiles({
      name: downloaded.suggestedFilename(), mimeType: "application/octet-stream", buffer: await readFile((await downloaded.path())!),
    });
    await expect(restored.locator("[data-project-status]")).toHaveAttribute("data-project-status", "saved");
    await expect(restored.locator(".project-library").getByLabel(project("name"), { exact: true })).toHaveValue("Offline student");
    expect(restored.url()).not.toBe(other.url());
    await restored.close();
    expect(unexpected).toEqual([]);
    if (process.env.RL_DEV16_TIMING === "1") console.log("dev16-offline", JSON.stringify({ base, coldMs, prepareMs, libraryMs,
      searchMs, runMs, saveMs, count: installed.paths.length, estimate: installed.estimate, bytes: installed.required
        .reduce((sum: number, item: { bytes: number }) => sum + item.bytes, 0) }));
  });
}

test("preserves offline startup and language through a real browser-profile restart", async ({ browserName, playwright, baseURL }, testInfo) => {
  test.skip(browserName !== "chromium", "Persistent profile test uses Chromium");
  test.setTimeout(45000);
  const directory = testInfo.outputPath("offline-profile");
  const channel = process.env.RL_BROWSER_CHANNEL;
  const open = (offline: boolean) => playwright.chromium.launchPersistentContext(directory, {
    ...(channel ? { channel } : {}), serviceWorkers: "allow", offline, locale: "en-US", args: ["--disable-gpu"],
  });
  const first = await open(false);
  try {
    const page = first.pages()[0]!;
    await page.goto(baseURL + "/Rocket-Laboratory/");
    await saveOffline(page);
    await page.getByLabel(ui("language")).selectOption("ja");
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  } finally { await first.close(); }
  const begin = performance.now();
  const second = await open(true);
  try {
    const page = second.pages()[0]!;
    await page.goto(baseURL + "/Rocket-Laboratory/science-library.html");
    await expect(page.getByRole("heading", { name: offlineText("ja")("library") })).toBeVisible();
    const restartMs = performance.now() - begin;
    let locale: typeof locales[number] = "ja";
    await page.setViewportSize({ width: 360, height: 780 });
    for (const language of locales) {
      await page.getByLabel(uiText(locale)("language")).selectOption(language);
      await expect(page.locator("html")).toHaveAttribute("lang", language);
      await expect(page.getByRole("heading", { name: offlineText(language)("library"), exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
      locale = language;
    }
    await page.keyboard.press("Tab");
    await page.locator(".site-skip").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("main")).toBeFocused();
    await settings(page).click();
    await expect(panel(page)).toHaveAttribute("data-offline-state", "ready");
    if (process.env.RL_DEV16_TIMING === "1") console.log("dev16-restart", JSON.stringify({ restartMs }));
  } finally { await second.close(); }
});

test("keeps root and Pages Service Workers independent in the same browser profile", async ({ page, context, baseURL }) => {
  test.setTimeout(35_000);
  await page.goto("/");
  await saveOffline(page);
  const pages = await context.newPage();
  await pages.goto("/Rocket-Laboratory/");
  await saveOffline(pages);
  const controller = (tab: Page) => tab.evaluate(() => navigator.serviceWorker.controller?.scriptURL);
  await expect.poll(() => controller(pages)).toBe(baseURL + "/Rocket-Laboratory/rl-sw.js");
  expect(await controller(page)).toBe(baseURL + "/rl-sw.js");
  const caches = await page.evaluate(async () => (await window.caches.keys()).filter(name => name.includes(":release-")));
  expect(caches.filter(name => name.startsWith("rocket-laboratory.offline:v1:/:"))).toHaveLength(1);
  expect(caches.filter(name => name.startsWith("rocket-laboratory.offline:v1:/Rocket-Laboratory/:"))).toHaveLength(1);
  await context.setOffline(true);
  await pages.goto("/Rocket-Laboratory/science-library.html");
  await page.goto("/science-library.html");
  await expect(pages.getByRole("heading", { name: text("library") })).toBeVisible();
  await expect(page.getByRole("heading", { name: text("library") })).toBeVisible();
});

test("can export an offline WebM after verified cache preparation", async ({ page, context }) => {
  test.setTimeout(35_000);
  await page.addInitScript(() => { window.print = () => { document.body.dataset.offlinePrint = "opened"; }; });
  await page.goto("/render-check.html");
  await saveOffline(page);
  await context.setOffline(true);
  await page.reload();
  await button(page, ui("run")).click();
  await expect(button(page, ui("run"))).toBeEnabled();
  await page.locator("summary").getByText(analysis("title"), { exact: true }).click();
  await expect(page.locator("[data-analysis-sample]").last()).toHaveAttribute("data-analysis-sample", "75");
  await page.locator("summary").getByText(replay("replay"), { exact: true }).click();
  await button(page, replay("videoOffline") + " · WebM").click();
  await expect(page.locator(".replay-media")).toHaveAttribute("data-video-status", "complete", { timeout: 10000 });
  const pending = page.waitForEvent("download");
  await button(page, replay("download")).click();
  const item = await pending;
  const bytes = await readFile((await item.path())!);
  expect(bytes.readUInt32BE(0)).toBe(0x1a45dfa3);
  expect(bytes.includes("V_VP8")).toBe(true);
  await button(page, replay("print")).click();
  await expect(page.locator("body")).toHaveAttribute("data-offline-print", "opened");
});

test("uses cached assembly controls, facilities, fictional flight and recovery", async ({ page, context, baseURL }) => {
  test.setTimeout(40000);
  const requests = observeOrigin(context, baseURL!);
  const mission = launchText("en"), port = spaceportText("en"), history = vehicleHistoryText("en");
  await page.goto("/Rocket-Laboratory/");
  await saveOffline(page);
  await context.setOffline(true);
  await page.goto("/Rocket-Laboratory/vehicle-check.html");
  await button(page, "Add stage").click();
  await expect(button(page, "Undo")).toBeEnabled();
  await button(page, "Undo").click();

  await page.clock.install();
  await page.goto("/Rocket-Laboratory/launch-check.html#spaceport");
  const designer = page.locator(".spaceport-review");
  await expect(designer).toBeVisible();
  await designer.getByLabel(port("type"), { exact: true }).selectOption("recoveryShip");
  await designer.getByRole("button", { name: port("add"), exact: true }).click();
  await designer.getByRole("button", { name: port("controlRoom"), exact: true }).click();
  const control = page.locator(".launch-review");
  await control.getByLabel(mission("example")).selectOption("stack");
  await control.getByLabel(mission("scenario")).selectOption("spaceflight");
  await button(page, mission("prepare")).click();
  await button(page, mission("start")).click();
  await page.clock.runFor(15100);
  await expect(control.locator("[data-launch-event=panels-deployed]")).toBeVisible();
  await expect(control.locator("[data-launch-phase]")).toHaveAttribute("data-launch-phase", "completed");
  await button(page, history("record")).click();
  await page.locator("summary").getByText(history("history"), { exact: true }).click();
  await expect(page.locator("[data-history-total=missions]")).toHaveText("1");
  await control.locator("summary").getByText(cameraText("en")("cameras"), { exact: true }).click();
  await control.getByRole("combobox", { name: cameraText("en")("count"), exact: true }).selectOption("4");
  await expect(control.locator(".camera-pane")).toHaveCount(4);

  await control.getByLabel(mission("scenario")).selectOption("transport");
  await control.getByLabel(mission("example")).selectOption("catalog");
  await button(page, mission("prepare")).click();
  await button(page, mission("recoveryStart")).click();
  await page.clock.runFor(4100);
  await expect(control.locator("[data-launch-event=recovery-secured]")).toBeVisible();
  expect(requests).toEqual([]);
});
