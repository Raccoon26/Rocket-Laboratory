import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { performance } from "node:perf_hooks";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "@playwright/test";

const minutes = Number(process.env.RL_M1_TAB_MINUTES ?? "30");
const port = Number(process.env.RL_SMOKE_PORT ?? "4313");
if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) throw new Error("Use a duration of 1 to 120 minutes.");
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Invalid local preview port.");
const origin = "http://127.0.0.1:" + port;
const server = spawn(process.execPath, ["scripts/serve-static.mjs"], {
  env: { ...process.env, RL_SMOKE_PORT: String(port) }, stdio: ["ignore", "pipe", "inherit"],
});
const totals = { cycles: 0, experiments: 0, videos: 0, workersStarted: 0, workersClosed: 0, unexpectedRequests: 0, pageErrors: 0 };
let browser;

async function memory(browserDevtools) {
  const { processInfo } = await browserDevtools.send("SystemInfo.getProcessInfo");
  if (process.platform !== "win32") return { processes: processInfo.length };
  const ids = [...new Set(processInfo.map(item => item.id))].filter(Number.isInteger);
  if (!ids.length) throw new Error("Browser process inventory is empty");
  const filter = ids.map(id => "IDProcess=" + id).join(" OR ");
  return JSON.parse(execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
    '$p = @(Get-CimInstance Win32_PerfRawData_PerfProc_Process -Filter "' + filter + '"); ' +
    '[ordered]@{processes=$p.Count;workingSet=[long](($p | Measure-Object WorkingSet -Sum).Sum);' +
    'privateWorkingSet=[long](($p | Measure-Object WorkingSetPrivate -Sum).Sum);' +
    'privateBytes=[long](($p | Measure-Object PrivateBytes -Sum).Sum)} | ConvertTo-Json -Compress',
  ], { encoding: "utf8" }));
}

try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(([code]) => { throw new Error("Static preview exited with code " + code); }),
  ]);
  browser = await chromium.launch({ channel: process.env.RL_BROWSER_CHANNEL ?? "msedge",
    args: ["--disable-gpu", "--disable-webgl", "--enable-precise-memory-info"] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "en-US" });
  const page = await context.newPage();
  const browserDevtools = await browser.newBrowserCDPSession();
  const pageDevtools = await context.newCDPSession(page);
  const empty = await memory(browserDevtools);
  await page.addInitScript(() => {
    const urls = new Map();
    globalThis.rlSoakUrls = urls;
    const create = globalThis.URL.createObjectURL;
    const revoke = globalThis.URL.revokeObjectURL;
    globalThis.URL.createObjectURL = value => {
      const id = create(value);
      urls.set(id, value.size);
      return id;
    };
    globalThis.URL.revokeObjectURL = id => { urls.delete(id); revoke(id); };
  });
  page.on("pageerror", error => { totals.pageErrors++; console.error(error.message); });
  page.on("worker", worker => { totals.workersStarted++; worker.once("close", () => totals.workersClosed++); });
  context.on("request", request => {
    const url = new URL(request.url());
    if (/^https?:$/.test(url.protocol) && (url.origin !== origin || request.method() !== "GET" ||
      /webgpu|three\.js|render-3d|gpu-check/.test(url.pathname))) totals.unexpectedRequests++;
  });
  await page.goto(origin + "/render-check.html#screen=experiment");
  await page.locator(".site-tools summary").click();
  await page.getByRole("button", { name: "Make available offline", exact: true }).click();
  await page.locator('[data-offline-state="ready"]').waitFor();
  const cache = await page.evaluate(async () => {
    const names = await globalThis.caches.keys();
    return Promise.all(names.map(async name => ({ name, entries: (await (await globalThis.caches.open(name)).keys()).length })));
  });
  const documentStart = await page.evaluate(() => globalThis.performance.timeOrigin);
  const route = async screen => {
    await page.evaluate(value => { globalThis.location.hash = "screen=" + value; }, screen);
    await page.locator("html[data-product-screen=" + screen + "]").waitFor();
  };
  const sample = async () => ({
    ...await memory(browserDevtools),
    ...await pageDevtools.send("Memory.getDOMCounters"),
    ...await page.evaluate(() => ({
      heap: globalThis.performance.memory?.usedJSHeapSize ?? null,
      canvases: [...globalThis.document.querySelectorAll("canvas")].map(canvas => canvas.width * canvas.height * 4),
      urls: globalThis.rlSoakUrls.size,
      urlBytes: [...globalThis.rlSoakUrls.values()].reduce((sum, size) => sum + size, 0),
      timeOrigin: globalThis.performance.timeOrigin,
    })),
    liveWorkers: page.workers().length,
  });
  const started = performance.now();
  const deadline = started + minutes * 60_000;
  console.log(JSON.stringify({ browser: browser.version(), plannedMs: minutes * 60_000, empty, cache, opening: await sample() }));
  do {
    await route("experiment");
    await page.getByRole("button", { name: "Start experiment", exact: true }).click();
    await page.locator(".experiment-panel [role=status]").filter({ hasText: /complete/i }).waitFor();
    totals.experiments++;
    await route("replay");
    await page.locator(".replay-player .replay-view canvas:visible").first().waitFor();
    const slider = page.locator(".replay-timeline input");
    await slider.press("End");
    if (totals.cycles % 4 === 0) {
      await route("export");
      await page.locator('[data-export-format="webm"]').click();
      await page.locator(".replay-desktop-action button").click();
      await page.locator('[data-video-status="complete"]').waitFor({ state: "attached" });
      totals.videos++;
    }
    await route("analysis");
    await page.locator("[data-analysis-sample]").first().waitFor({ state: "attached" });
    await route("experiment");
    await page.locator(".experiment-panel [role=status]").filter({ hasText: /complete/i }).waitFor();
    totals.cycles++;
    const state = await sample();
    if (state.timeOrigin !== documentStart || context.pages().length !== 1 || totals.pageErrors || totals.unexpectedRequests) {
      throw new Error("Single document or request invariant failed");
    }
    console.log(JSON.stringify({ elapsedMs: performance.now() - started, ...state, totals }));
    await wait(Math.max(0, Math.min(30_000, deadline - performance.now())));
  } while (performance.now() < deadline);
  console.log(JSON.stringify({ elapsedMs: performance.now() - started, totals, closing: await sample() }));
} finally {
  await browser?.close();
  server.kill();
}
