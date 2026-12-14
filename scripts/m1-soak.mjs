import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "@playwright/test";

const minutes = Number(process.env.RL_M1_SOAK_MINUTES ?? "120");
const port = Number(process.env.RL_SMOKE_PORT ?? "4184");
if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) throw new Error("Use a duration of 1 to 120 minutes.");
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Invalid local preview port.");

const root = await realpath(new URL("../", import.meta.url));
const temporary = join(root, ".tmp");
await mkdir(temporary, { recursive: true });
if (await realpath(temporary) !== temporary) throw new Error("Invalid test directory");
const profile = await mkdtemp(join(temporary, "rl-m1-soak-"));
const origin = "http://127.0.0.1:" + port;
const server = spawn(process.execPath, ["scripts/serve-static.mjs"], {
  cwd: root, env: { ...process.env, RL_SMOKE_PORT: String(port) }, stdio: ["ignore", "pipe", "inherit"],
});

const started = performance.now();
const plannedMs = minutes * 60_000;
const totals = { cycles: 0, runs: 0, saves: 0, reopened: 0, edits: 0, replays: 0, videos: 0, offlineRestarts: 0,
  workers: 0, workersClosed: 0, releasedCanvases: 0, preferenceSwitches: 0, unexpectedRequests: 0, pageErrors: 0 };
const memory = { first: null, last: null, maximum: 0 };
let stopping = false;
let context;
process.once("SIGINT", () => { stopping = true; });

const button = (page, name) => page.getByRole("button", { name, exact: true });
const open = (page, name) => page.locator("summary").getByText(name, { exact: true }).click();

async function removeProfile() {
  if (await realpath(profile) !== profile) throw new Error("Unexpected test profile path");
  await rm(profile, { recursive: true, force: true });
}

function monitorPage(page) {
  page.setDefaultTimeout(12_000);
  page.on("worker", worker => {
    totals.workers++;
    worker.once("close", () => { totals.workersClosed++; });
  });
  page.on("pageerror", error => {
    totals.pageErrors++;
    console.error("Page error", error.message);
  });
}

async function start(offline) {
  const active = await chromium.launchPersistentContext(profile, {
    channel: process.env.RL_BROWSER_CHANNEL ?? "msedge", headless: true, locale: "en-US",
    args: ["--disable-gpu", "--disable-webgl", "--enable-precise-memory-info"], serviceWorkers: "allow", offline,
  });
  active.on("request", request => {
    const url = new URL(request.url());
    if (/^https?:$/.test(url.protocol) &&
      (url.origin !== origin || request.method() !== "GET" || /webgpu|three\.js|render-3d|gpu-check/.test(url.pathname)))
      totals.unexpectedRequests++;
  });
  active.on("page", monitorPage);
  for (const page of active.pages()) monitorPage(page);
  return active;
}

async function cycle(page, index) {
  await page.goto(origin + "/vehicle-check.html");
  await button(page, "Add stage").click();
  await button(page, "Undo").click();
  await button(page, "Redo").click();
  totals.edits++;

  await page.goto(origin + "/render-check.html");
  await open(page, "Analyze experiments");
  await button(page, "Start experiment").click();
  await page.locator('[data-analysis-sample="75"]').waitFor({ state: "attached" });
  totals.runs++;

  await open(page, "Analyze experiments");
  await open(page, "Cameras");
  const cameras = page.getByRole("combobox", { name: "Number of views", exact: true });
  await cameras.selectOption("4");
  await page.locator(".camera-pane").nth(3).waitFor();
  const removed = (await page.locator(".camera-pane canvas").elementHandles()).slice(1);
  if (removed.length !== 3) throw new Error("Four camera buffers were not mounted");
  try {
    await cameras.selectOption("1");
    await Promise.all(removed.map(canvas => page.waitForFunction(element =>
      !element.isConnected && element.width === 0 && element.height === 0, canvas)));
    totals.releasedCanvases += removed.length;
  } finally {
    await Promise.all(removed.map(canvas => canvas.dispose()));
  }

  await open(page, "Analyze experiments");
  await page.locator(".replay-section summary").click();
  await page.getByRole("slider", { name: /Go to time/ }).press("End");
  await page.locator('[data-replay-observation="exact"]').waitFor();
  await button(page, "Play from range start").click();
  totals.replays++;
  if (index % 4 === 0) {
    await button(page, "Make video from selected range · WebM").click();
    await page.locator('[data-video-status="complete"]').waitFor();
    totals.videos++;
  }

  const title = "M1 soak workspace " + index;
  const projects = page.locator(".project-library summary").first();
  const name = page.getByRole("textbox", { name: "Project name", exact: true });
  const saved = page.locator('[data-project-status="saved"]');
  await projects.click();
  await name.fill(title);
  await button(page, "Save this workspace as a project").click();
  await saved.waitFor();
  totals.saves++;
  await page.reload();
  await projects.click();
  await saved.waitFor();
  if (await name.inputValue() !== title) throw new Error("Project identity changed");
  totals.reopened++;

  const entry = page.locator("[data-project-entry]").filter({ hasText: title });
  await button(entry, "Delete project").click();
  await button(page.getByRole("dialog"), "Delete project").click();
  await entry.waitFor({ state: "detached" });
}

async function switchPreferences(page, index) {
  await page.goto(origin + "/index.html#screen=settings");
  const language = page.locator(".product-header-language select");
  const theme = page.locator(".product-theme-toggle");
  const initial = await page.locator("html").getAttribute("data-product-theme");
  const selected = ["ja", "ko", "zh-Hans", "zh-Hant"][Math.floor(index / 6) % 4];
  await language.selectOption(selected);
  await page.waitForFunction(value => globalThis.document.documentElement.lang.toLowerCase() === value.toLowerCase(), selected);
  await theme.click();
  await page.waitForFunction(value => globalThis.document.documentElement.dataset.productTheme !== value, initial);
  await page.reload();
  await page.waitForFunction(({ lang, before }) => globalThis.document.documentElement.lang.toLowerCase() === lang.toLowerCase() &&
    globalThis.document.documentElement.dataset.productTheme !== before, { lang: selected, before: initial });
  await language.selectOption("en");
  await page.waitForFunction(() => globalThis.document.documentElement.lang === "en");
  await theme.click();
  await page.waitForFunction(value => globalThis.document.documentElement.dataset.productTheme === value, initial);
  totals.preferenceSwitches++;
}

try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(([code]) => { throw new Error("Static preview exited with code " + code); }),
  ]);
  context = await start(false);
  let page = context.pages()[0];
  await page.goto(origin);
  await page.locator(".site-tools summary").click();
  await button(page, "Make available offline").click();
  await page.locator('[data-offline-state="ready"]').waitFor();
  const deadline = started + plannedMs;
  for (let index = 0; !stopping && performance.now() < deadline; ++index) {
    await cycle(page, index);
    if (index % 6 === 0) {
      await switchPreferences(page, index);
      await context.close();
      context = await start(true);
      page = context.pages()[0];
      await page.goto(origin + "/science-library.html");
      await page.locator("[data-science-status]").nth(32).waitFor({ state: "attached" });
      if (await page.locator("[data-science-status]").count() !== 33) throw new Error("Offline science library incomplete");
      totals.offlineRestarts++;
      await context.setOffline(false);
    }
    totals.cycles++;
    if (totals.unexpectedRequests || totals.pageErrors) throw new Error("Unexpected request or exception");
    const heap = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? null);
    if (heap !== null) {
      memory.first ??= heap;
      memory.last = heap;
      memory.maximum = Math.max(memory.maximum, heap);
    }
    console.log(JSON.stringify({ elapsedMs: performance.now() - started, heap, totals }));
    for (let idle = Math.min(45_000, deadline - performance.now()); !stopping && idle > 0; idle -= 1000) {
      await wait(Math.min(1000, idle));
    }
  }
} finally {
  try {
    await context?.close();
  } finally {
    server.kill();
    await removeProfile();
    console.log(JSON.stringify({ elapsedMs: performance.now() - started, plannedMs, stopped: stopping, memory, totals }));
  }
}
