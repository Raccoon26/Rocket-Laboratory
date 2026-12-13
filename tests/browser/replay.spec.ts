import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { analysisText } from "@rocket-laboratory/i18n/analysis";
import { locales } from "@rocket-laboratory/i18n/locale";
import { projectText } from "@rocket-laboratory/i18n/project";
import { replayText } from "@rocket-laboratory/i18n/replay";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { vehicleHistoryText } from "@rocket-laboratory/i18n/vehicle-history";

test.use({ locale: "en-US" });
const text = replayText("en"), ui = uiText("en"), analysis = analysisText("en"), project = projectText("en");
const summary = (page: Page, name: string) => page.locator("summary").filter({ hasText: name });
const button = (root: Page | Locator, name: string) => root.getByRole("button", { name, exact: true });
const player = (page: Page) => page.locator(".replay-player");
const media = (page: Page) => player(page).locator(".replay-media");
const analysisPanel = (page: Page) => page.getByRole("region", { name: analysis("title"), exact: true });
const library = (page: Page) => page.locator("details.project-library");
const projectPanel = (page: Page) => page.locator("section[data-project-status]");

async function loadRun(page: Page, path = "/render-check.html") {
  await page.goto(path);
  await summary(page, analysis("title")).click();
  await button(page, ui("run")).click();
  await expect(button(page, ui("run"))).toBeEnabled();
  await expect(analysisPanel(page).locator("[data-analysis-sample]").last()).toHaveAttribute("data-analysis-sample", "75");
}
async function openReplay(page: Page) {
  await summary(page, text("replay")).click();
  await expect(player(page)).toBeVisible();
}
async function download(page: Page, trigger: Locator) {
  const pending = page.waitForEvent("download");
  await trigger.click();
  const file = await pending;
  return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
}

async function decodeVideo(page: Page, data: Buffer, mime: string) {
  return page.evaluate(async ({ content, mime }) => {
    const blob = new Blob([Uint8Array.from(atob(content), char => char.charCodeAt(0))], { type: mime });
    const url = URL.createObjectURL(blob);
    const video = document.createElement("video");
    video.muted = true;
    const stamps: number[] = [];
    let request = video.requestVideoFrameCallback(function sample(_now, frame) {
      stamps.push(frame.mediaTime); request = video.requestVideoFrameCallback(sample);
    });
    try {
      const ended = new Promise<void>((resolve, reject) => {
        video.onended = () => resolve();
        video.onerror = () => reject(new Error("Video decode error"));
      });
      video.src = url;
      await video.play();
      await ended;
      return { width: video.videoWidth, height: video.videoHeight, duration: Number.isFinite(video.duration) ? video.duration : null,
        end: video.currentTime, first: stamps[0], last: stamps.at(-1), shown: stamps.length, ended: video.ended };
    } finally {
      video.cancelVideoFrameCallback(request);
      video.pause();
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    }
  }, { content: data.toString("base64"), mime });
}

test("replays an imported flight without fetching the engine and exports its unchanged samples", async ({ page, context, baseURL }) => {
  const traffic: string[] = [];
  await loadRun(page);
  await library(page).locator("summary").first().click();
  const original = await download(page, button(projectPanel(page), project("exportFlight")));
  const originalRun = JSON.parse(original.bytes.toString("utf8")).entries.run.value;
  const imported = await context.newPage();
  imported.on("request", request => {
    const url = new URL(request.url());
    if (url.origin !== baseURL || /cpu\.worker|engine-.*wasm|webgpu|render-3d/.test(url.pathname)) traffic.push(request.url());
  });
  await imported.goto("/Rocket-Laboratory/render-check.html");
  await library(imported).locator("summary").first().click();
  await projectPanel(imported).getByLabel(project("importFlight"), { exact: true })
    .setInputFiles({ name: original.name, mimeType: "application/octet-stream", buffer: original.bytes });
  await expect(projectPanel(imported).getByText(project("imported"))).toBeVisible();
  await summary(imported, analysis("title")).click();
  await openReplay(imported);
  const track = player(imported);
  await track.getByRole("slider").press("End");
  await expect(track.locator("[data-replay-observation]")).toHaveAttribute("data-replay-observation", "exact");
  await expect(track.locator("[data-replay-observation]")).toContainText("0.75 s");
  await button(track, text("previous")).click();
  await expect(track.locator("[data-replay-observation]")).toHaveAttribute("data-replay-observation", "exact");
  await track.getByRole("slider").press("ArrowRight");
  await expect(track.locator("[data-replay-observation]")).toHaveAttribute("data-replay-observation", /gap|held/);
  await button(track, text("rewind")).click();
  await track.getByLabel(text("rate")).selectOption("0.25");
  const timing = process.env.RL_DEV15_TIMING === "1";
  if (timing) await track.evaluate(element => {
    let last = performance.now();
    const gaps: number[] = [];
    const observer = new MutationObserver(() => { const now = performance.now(); gaps.push(now - last); last = now; });
    observer.observe(element, { attributes: true, attributeFilter: ["data-replay-at"] });
    Object.assign(element, { getReplayGaps: () => { observer.disconnect(); return gaps; } });
  });
  await button(track, text("play")).click();
  if (timing) await expect.poll(() => track.evaluate(element => {
    const count = Number(element.getAttribute("data-replay-at"));
    return count;
  })).toBeGreaterThan(Number(await track.getByRole("slider").getAttribute("min")));
  await button(track, text("pause")).click();
  await expect(track).toHaveAttribute("data-replay-state", "paused");
  await button(track, text("resume")).click();
  await expect(track).toHaveAttribute("data-replay-state", "playing");
  await button(track, text("stop")).click();
  await expect(track).toHaveAttribute("data-replay-state", "stopped");
  const jsonStart = performance.now();
  const json = await download(imported, button(imported, text("json")));
  const jsonMs = performance.now() - jsonStart;
  expect(JSON.parse(json.bytes.toString("utf8")).run).toEqual(originalRun);
  const csvStart = performance.now();
  const csv = await download(imported, button(imported, text("csv")));
  const csvMs = performance.now() - csvStart;
  expect(csv.bytes.toString("utf8")).toContain('75,0.75,0.75,"simulation"');
  expect(csv.bytes.toString("utf8").match(/,"position",/g)).toHaveLength(3 *
    (originalRun.samples.length + (originalRun.samples.at(-1).science.time.outputSeq === 75 ? 0 : 1)));
  expect(traffic).toEqual([]);
  if (timing) {
    const cadence = await track.evaluate(element => (element as Element & { getReplayGaps?: () => number[] }).getReplayGaps?.());
    console.log("dev15-data", JSON.stringify({ jsonMs, csvMs, jsonBytes: json.bytes.length, csvBytes: csv.bytes.length, cadence }));
  }
  await imported.close();
});

test("makes 480p and 720p VP8 WebM outputs, plays them to the last frame, and decodes a PNG", async ({ page, browser }) => {
  await loadRun(page);
  const t0 = performance.now();
  await openReplay(page);
  const view = player(page).locator("canvas");
  await expect(view).toBeVisible();
  const openedMs = performance.now() - t0;
  const next = media(page);
  const slider = player(page).getByRole("slider");
  const span = Number(await slider.getAttribute("max")) - Number(await slider.getAttribute("min"));
  const beginHeap = await page.evaluate(() => (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null);
  const sizes = [];
  for (const [index, width, height, fps] of [[0, 854, 480, 24], [1, 1280, 720, 30]] as const) {
    const frames = Math.max(1, Math.ceil(span * fps - 1e-9));
    await next.getByLabel(text("resolution")).selectOption(String(index));
    const begin = performance.now();
    await button(next, text("videoOffline") + " · WebM").click();
    await expect(next).toHaveAttribute("data-video-status", "complete", { timeout: 12_000 });
    const elapsedMs = performance.now() - begin;
    await expect(next).toHaveAttribute("data-video-frames", String(frames));
    const queue = Number(await next.getAttribute("data-video-queue"));
    expect(queue).toBeLessThanOrEqual(3);
    const file = await download(page, button(next, text("download")));
    expect(file.name).toMatch(/\.webm$/);
    expect(file.bytes.subarray(0, 4)).toEqual(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
    expect(file.bytes.includes("V_VP8")).toBe(true);
    const decoded = await decodeVideo(page, file.bytes, "video/webm");
    expect(decoded).toMatchObject({ width, height, ended: true });
    expect(decoded.first).toBeLessThan(0.09);
    expect(decoded.last).toBeGreaterThan(frames / fps - 0.12);
    expect(decoded.duration).toBeCloseTo(frames / fps, 2);
    sizes.push({ width, height, fps, frames, elapsedMs, queue, bytes: file.bytes.length, decoded });
  }
  const pngStart = performance.now();
  const png = await download(page, button(next, text("png")));
  const pngMs = performance.now() - pngStart;
  expect(png.bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const dimensions = await page.evaluate(async content => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(content), char => char.charCodeAt(0))], { type: "image/png" }));
    try { return [image.width, image.height]; } finally { image.close(); }
  }, png.bytes.toString("base64"));
  expect(dimensions).toEqual([1280, 720]);
  const endHeap = await page.evaluate(() => (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null);
  if (process.env.RL_DEV15_TIMING === "1") console.log("dev15-output", JSON.stringify({ browser: browser.version(), openedMs, sizes, pngMs,
    pngBytes: png.bytes.length, beginHeap, endHeap }));
});

test("records only the selected app canvas, pauses, resumes, and releases the stream on cancellation", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.captureStream;
    HTMLCanvasElement.prototype.captureStream = function (fps?: number) {
      const stream = original.call(this, fps);
      const state = window as Window & { testTracks?: MediaStreamTrack[] };
      (state.testTracks ??= []).push(...stream.getTracks());
      return stream;
    };
  });
  await loadRun(page);
  await summary(page, text("live")).click();
  const tools = page.locator(".replay-live .replay-media");
  const t0 = performance.now();
  await button(tools, text("videoLive")).click();
  await expect(tools).toHaveAttribute("data-video-status", "recording", { timeout: 11000 });
  const startMs = performance.now() - t0;
  await button(tools, text("pauseVideo")).click();
  await expect(tools).toHaveAttribute("data-video-status", "recordPaused");
  await button(tools, text("resumeVideo")).click();
  await expect(tools).toHaveAttribute("data-video-status", "recording");
  await expect.poll(async () => Number(await tools.getAttribute("data-video-bytes")), { timeout: 2400 }).toBeGreaterThan(0);
  await button(tools, text("stopVideo")).click();
  await expect(tools).toHaveAttribute("data-video-status", "complete");
  const file = await download(page, button(tools, text("download")));
  const decoded = await decodeVideo(page, file.bytes, "video/webm");
  expect(decoded).toMatchObject({ width: 854, height: 480, ended: true });
  expect(decoded.last).toBeGreaterThan(decoded.first!);
  await button(tools, text("videoLive")).click();
  await expect(tools).toHaveAttribute("data-video-status", "recording");
  const tCancel = performance.now();
  await button(tools, text("cancel")).click();
  await expect(tools).toHaveAttribute("data-video-status", "cancelled");
  const cancelMs = performance.now() - tCancel;
  await expect(button(tools, text("download"))).toHaveCount(0);
  expect(await page.evaluate(() => (window as Window & { testTracks?: MediaStreamTrack[] }).testTracks?.map(item => [item.kind, item.readyState])))
    .toEqual([["video", "ended"], ["video", "ended"], ["video", "ended"]]);
  if (process.env.RL_DEV15_TIMING === "1") console.log("dev15-live", JSON.stringify({ startMs, cancelMs, bytes: file.bytes.length, decoded }));
});

test("handles a missing codec, storage failure and a subsequent retry with graceful fallback", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "VideoEncoder", { configurable: true, value: undefined });
  });
  await loadRun(page);
  await openReplay(page);
  const tools = media(page);
  await button(tools, text("videoOffline") + " · WebM").click();
  await expect(tools.getByRole("alert")).toHaveText(text("unsupported"));
  await expect(button(tools, text("videoOffline") + " · WebM")).toBeDisabled();
  await expect(button(tools, text("png"))).toBeEnabled();
  await expect(button(tools, text("download"))).toHaveCount(0);
  await page.evaluate(() => {
    const create = URL.createObjectURL.bind(URL);
    let failure = true;
    URL.createObjectURL = blob => {
      if (failure && (blob as Blob).type === "image/png") {
        failure = false;
        document.body.dataset.replayQuota = "injected";
        throw new DOMException("Simulated file budget", "QuotaExceededError");
      }
      return create(blob);
    };
  });
  await button(tools, text("png")).click();
  await expect(page.locator("body")).toHaveAttribute("data-replay-quota", "injected");
  await expect(tools.getByRole("alert")).toHaveText(text("storage"));
  const png = await download(page, button(tools, text("png")));
  expect(png.bytes.readUInt32BE(0)).toBe(0x89504e47);
  await expect(analysisPanel(page).locator("[data-analysis-sample]").last()).toHaveAttribute("data-analysis-sample", "75");
});

test("preserves the replay controls across languages, handles Canvas failure, and produces a print-ready report", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.addInitScript(() => { window.print = () => { document.body.dataset.reportRequested = "yes"; }; });
  await loadRun(page);
  await openReplay(page);
  const replay = player(page);
  const sourceCanvas = await replay.locator("canvas").elementHandle();
  const slider = replay.getByRole("slider");
  await slider.press("End");
  const final = await replay.getAttribute("data-replay-at");
  await replay.locator("summary").getByText(text("camera")).click();
  await button(replay, text("mark")).click();
  let previous: (typeof locales)[number] = "en";
  for (const locale of locales) {
    await page.getByLabel(uiText(previous)("language")).selectOption(locale);
    await expect(replay).toHaveAttribute("data-replay-at", final!);
    await expect(replay.getByRole("checkbox", { name: replayText(locale)("track") })).toBeChecked();
    await page.getByRole("combobox", { name: uiText(locale)("theme") }).selectOption("light");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    previous = locale;
  }
  const mark = performance.now();
  await button(page, replayText(previous)("print")).click();
  await expect(page.locator("body")).toHaveAttribute("data-report-requested", "yes");
  const reportMs = performance.now() - mark;
  await page.emulateMedia({ media: "print" });
  const report = page.locator(".replay-print");
  await expect(report).toBeVisible();
  await expect(report.getByRole("heading", { level: 1 })).toHaveText(replayText(previous)("report"));
  await expect(report.locator("img")).toBeVisible();
  expect(await report.locator("tbody tr").count()).toBeGreaterThan(1);
  const pdf = await page.pdf({ format: "A4" });
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length).toBeGreaterThan(1);
  await page.emulateMedia({ media: "screen" });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await replay.locator("canvas").evaluate(canvas => canvas.dispatchEvent(new Event("contextlost", { cancelable: true })));
  await expect(replay.getByText(replayText(previous)("canvas"), { exact: true })).toBeVisible();
  await expect(button(page, replayText(previous)("csv"))).toBeEnabled();
  await summary(page, replayText(previous)("replay")).click();
  await expect.poll(() => sourceCanvas!.evaluate(element => (element as HTMLCanvasElement).width * (element as HTMLCanvasElement).height)).toBe(0);
  if (process.env.RL_DEV15_TIMING === "1") console.log("dev15-print", JSON.stringify({ reportMs, bytes: pdf.length }));
});

test("replays a canceled fictional mission from its recorded cues without changing mission totals", async ({ page }) => {
  const history = vehicleHistoryText("en");
  await page.goto("/launch-check.html");
  await button(page, "Prepare scene").click();
  await button(page, "Cancel scene").click();
  await button(page, history("record")).click();
  await summary(page, history("history")).first().click();
  const mission = page.locator("[data-mission-id]").first();
  await mission.locator(".history-details-button").click();
  const counts = await page.locator("[data-history-total]").allTextContents();
  const revision = await mission.getAttribute("data-mission-revision");
  await mission.locator("summary").getByText(text("replay"), { exact: true }).click();
  const view = mission.locator(".replay-player");
  await expect(view.getByRole("img")).toBeVisible();
  await expect(view.locator("[data-replay-observation]")).toHaveAttribute("data-replay-observation", "canceled");
  await expect(view.locator("[data-replay-observation]")).toContainText("0 ms");
  await expect(view.getByRole("slider")).toBeDisabled();
  await expect(view.getByText(/weight|velocity| m\/s/i)).toHaveCount(0);
  expect(await page.locator("[data-history-total]").allTextContents()).toEqual(counts);
  expect(await mission.getAttribute("data-mission-revision")).toBe(revision);
});

test("compares two recorded experiments and prints localized scientific reports", async ({ page }) => {
  await page.addInitScript(() => { window.print = () => {}; });
  await loadRun(page);
  const panel = analysisPanel(page);
  const first = await panel.getByRole("combobox", { name: analysis("run"), exact: true }).inputValue();
  await page.getByLabel(ui("examples")).selectOption("free-rotor");
  await button(page, ui("run")).click();
  await expect(button(page, ui("run"))).toBeEnabled();
  await expect(panel.getByRole("combobox", { name: analysis("run"), exact: true })).not.toHaveValue(first);
  await panel.getByRole("combobox", { name: analysis("other"), exact: true }).selectOption(first);
  await openReplay(page);
  await player(page).getByRole("checkbox", { name: text("compare") }).check();
  await expect(player(page).getByRole("img")).toHaveCount(2);
  const captions = await player(page).locator("figcaption").allTextContents();
  expect(captions[0]).toContain("education.free-rotor");
  expect(captions[1]).toContain("education.particle");
  await expect(player(page).getByText(text("compareHelp"))).toBeVisible();
  let previous: (typeof locales)[number] = "en";
  for (const locale of locales) {
    await page.getByLabel(uiText(previous)("language")).selectOption(locale);
    await button(page, replayText(locale)("print")).click();
    await page.emulateMedia({ media: "print" });
    const report = page.locator(".replay-print");
    await expect(report).toHaveAttribute("lang", locale);
    await expect(report.getByRole("heading", { level: 1 })).toHaveText(replayText(locale)("report"));
    await expect(report.getByText(analysisText(locale)("differentModel"))).toBeVisible();
    const pdf = await page.pdf();
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(15000);
    await page.emulateMedia({ media: "screen" });
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    previous = locale;
  }
});
