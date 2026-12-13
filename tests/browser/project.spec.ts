import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { projectText } from "@rocket-laboratory/i18n/project";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { locales } from "@rocket-laboratory/i18n/locale";
import { cameraText } from "@rocket-laboratory/i18n/camera";
import { vehicleHistoryText } from "@rocket-laboratory/i18n/vehicle-history";

test.use({ locale: "en-US" });
const text = projectText("en"), ui = uiText("en");
const panel = (page: Page) => page.locator("section[data-project-status]").filter({ visible: true });
const button = (page: Page, key: Parameters<typeof text>[0]) => panel(page).getByRole("button", { name: text(key), exact: true });
const status = async (page: Page, value: string) => expect(panel(page)).toHaveAttribute("data-project-status", value);
const name = (page: Page) => panel(page).getByRole("textbox", { name: text("name"), exact: true });

async function open(page: Page) {
  const library = page.locator("details.project-library").filter({ visible: true });
  if (!(await library.evaluate((node: HTMLDetailsElement) => node.open))) await library.locator("summary").click();
  await expect(panel(page)).toBeVisible();
}
async function saveWorkspace(page: Page, title: string) {
  await open(page);
  await name(page).fill(title);
  await button(page, "saveWorkspace").click();
  await status(page, "saved");
}
async function download(page: Page, key: "backup" | "exportFlight") {
  const event = page.waitForEvent("download");
  await button(page, key).click();
  const saved = await event;
  return { name: saved.suggestedFilename(), bytes: await readFile(await saved.path()) };
}

test("saves confirmed vehicle changes, reopens them and guards project deletion", async ({ page, context, baseURL }) => {
  const sends: string[] = [];
  context.on("request", request => {
    const url = new URL(request.url());
    if ((url.protocol === "https:" || url.protocol === "http:") && (url.origin !== baseURL || request.method() !== "GET")) sends.push(request.url());
  });
  await page.goto("/vehicle-check.html");
  await saveWorkspace(page, "Workshop");
  const original = page.url();
  const prior = Number(await panel(page).getAttribute("data-project-revision"));
  await page.getByRole("button", { name: "Add stage", exact: true }).click();
  await expect.poll(async () => Number(await panel(page).getAttribute("data-project-revision"))).toBeGreaterThan(prior);
  await status(page, "saved");
  const backup = await download(page, "backup");
  const file = JSON.parse(backup.bytes.toString("utf8"));
  expect(file.entries.rockets.value[0].design.visualRevision).toBeGreaterThan(1);
  expect(file.entries.meta.value.name).toBe("Workshop");
  await page.reload();
  await open(page);
  await status(page, "saved");
  const reloaded = await download(page, "backup");
  expect(JSON.parse(reloaded.bytes.toString("utf8")).entries.rockets.value).toEqual(file.entries.rockets.value);
  await name(page).fill("Workshop copy");
  await button(page, "duplicate").click();
  await status(page, "saved");
  expect(page.url()).not.toBe(original);
  const target = panel(page).locator("[data-project-entry]").filter({ hasText: "Workshop copy" });
  await target.getByRole("button", { name: text("delete"), exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(target).toHaveCount(1);
  await target.getByRole("button", { name: text("delete"), exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: text("delete") }).click();
  await expect(target).toHaveCount(0);
  await expect(panel(page).locator("[data-project-entry]")).toHaveCount(1);
  expect(sends).toEqual([]);
});

async function damageCurrent(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const id = new URLSearchParams(location.hash.slice(1)).get("project")!;
    const open = indexedDB.open("rocket-laboratory-projects", 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction(["projects", "chunks"], "readwrite");
      tx.oncomplete = () => { open.result.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
      const req = tx.objectStore("projects").get(id);
      req.onsuccess = () => tx.objectStore("chunks").put(new Uint8Array([1, 2, 3]), req.result.current.id + "/0");
    };
  }));
}

test("retains the previous committed revision after quota failure, corruption and a second interruption", async ({ page }) => {
  await page.goto("/render-check.html");
  await saveWorkspace(page, "Known good");
  await name(page).fill("Newest version");
  await button(page, "rename").click();
  await status(page, "saved");
  const initialURL = page.url();
  await page.evaluate(() => { Object.defineProperty(navigator.storage, "estimate", { value: async () => ({ usage: 2, quota: 2 }) }); });
  await name(page).fill("Quota attempt");
  await button(page, "rename").click();
  await status(page, "quota");
  await damageCurrent(page);
  // The open workspace has a refused write, so visit its saved address in a clean tab.
  const spare = await page.context().newPage();
  await spare.goto(initialURL);
  await open(spare);
  await status(spare, "recovered");
  await expect(panel(spare).locator("[data-project-message]")).toContainText("Known good");
  await spare.reload();
  await open(spare);
  await status(spare, "recovered");
  await button(spare, "save").click();
  await status(spare, "saved");
  await spare.reload();
  await open(spare);
  await status(spare, "saved");
  await expect(panel(spare).locator("[data-project-message]")).toContainText("Known good");
});

test("uses the IndexedDB revision check when notification and Web Locks are missing", async ({ page, context }) => {
  await page.goto("/render-check.html");
  await saveWorkspace(page, "Original");
  const other = await context.newPage();
  await other.addInitScript(() => {
    Object.defineProperty(window, "BroadcastChannel", { value: undefined });
    Object.defineProperty(navigator, "locks", { value: undefined });
  });
  await other.goto(page.url());
  await open(other);
  await status(other, "saved");
  await name(page).fill("First writer");
  await button(page, "rename").click();
  await status(page, "saved");
  await name(other).fill("Stale writer");
  await button(other, "rename").click();
  await status(other, "conflict");
  const saved = await download(page, "backup");
  expect(JSON.parse(saved.bytes.toString("utf8")).entries.meta.value.name).toBe("First writer");
  await button(other, "duplicate").click();
  await status(other, "saved");
  expect(other.url()).not.toBe(page.url());
});

test("round trips an authoritative .rlflight and .rlproject without rerunning the experiment", async ({ page, context }) => {
  await page.goto("/render-check.html");
  await saveWorkspace(page, "Experiments");
  await page.getByRole("button", { name: ui("run"), exact: true }).click();
  await expect(page.getByRole("button", { name: ui("run"), exact: true })).toBeEnabled();
  const flight = await download(page, "exportFlight");
  const file = JSON.parse(flight.bytes.toString("utf8"));
  const record = file.entries.run.value;
  expect(record.samples.length).toBeGreaterThan(1);
  expect(record.last.science.time.outputSeq).toBe(75);
  await status(page, "saved");
  const project = await download(page, "backup");
  expect(JSON.parse(project.bytes.toString("utf8")).entries.analysis.value[0]).toEqual(record);
  const workerRequests: string[] = [];
  const imported = await context.newPage();
  imported.on("request", request => { if (/cpu\.worker|engine-.*wasm/u.test(request.url())) workerRequests.push(request.url()); });
  await imported.goto("/render-check.html");
  await open(imported);
  await panel(imported).getByLabel(text("import"), { exact: true }).setInputFiles({ name: project.name, mimeType: "application/octet-stream", buffer: project.bytes });
  await status(imported, "saved");
  expect(imported.url()).not.toBe(page.url());
  const restored = await download(imported, "exportFlight");
  expect(JSON.parse(restored.bytes.toString("utf8")).entries.run.value).toEqual(record);
  const standalone = await context.newPage();
  standalone.on("request", request => { if (/cpu\.worker|engine-.*wasm/u.test(request.url())) workerRequests.push(request.url()); });
  await standalone.goto("/render-check.html");
  await open(standalone);
  await panel(standalone).getByLabel(text("importFlight"), { exact: true }).setInputFiles({ name: flight.name, mimeType: "application/octet-stream", buffer: flight.bytes });
  await expect(panel(standalone).getByText(text("imported"))).toBeVisible();
  expect(JSON.parse((await download(standalone, "exportFlight")).bytes.toString("utf8")).entries.run.value).toEqual(record);
  expect(workerRequests).toEqual([]);
});

test("uses the project library at 360px in all languages with Canvas unavailable", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => { Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null }); });
  await page.goto("/Rocket-Laboratory/vehicle-check.html");
  await open(page);
  await name(page).focus();
  await page.keyboard.type("Local project");
  await button(page, "saveWorkspace").focus();
  await page.keyboard.press("Enter");
  await status(page, "saved");
  let previous: (typeof locales)[number] = "en";
  for (const locale of locales) {
    await page.getByLabel(uiText(previous)("language")).selectOption(locale);
    await page.getByRole("combobox", { name: uiText(locale)("theme") }).selectOption("light");
    await expect(panel(page).locator("[data-project-entry]")).toContainText("Local project");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    previous = locale;
  }
});

function localRaster(page: Page, seed: number, mime = "image/png") {
  return page.evaluate(({ seed, mime }) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    const frame = ctx.createImageData(256, 256);
    let state = seed;
    for (let i = 0; i < frame.data.length; i++) {
      state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
      frame.data[i] = i % 4 === 3 ? 255 : state & 255;
    }
    ctx.putImageData(frame, 0, 0);
    const wire = canvas.toDataURL(mime).split(",")[1]!;
    canvas.width = canvas.height = 0;
    return wire;
  }, { seed, mime });
}

test("stores large logo archives in real OPFS and falls back to IndexedDB when OPFS is denied", async ({ page, browser }) => {
  test.setTimeout(55_000);
  await page.goto("/vehicle-check.html");
  await saveWorkspace(page, "Local logos");
  const logos = panel(page).getByLabel(text("image"), { exact: true });
  await logos.setInputFiles({ name: "invalid.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' />") });
  await expect(panel(page).getByRole("alert")).toHaveText(text("imageError"));
  await logos.setInputFiles({ name: "big.png", mimeType: "image/png", buffer: Buffer.alloc(2 * 1024 * 1024 + 1) });
  await expect(panel(page).getByRole("alert")).toHaveText(text("imageError"));
  for (let i = 1; i <= 5; i++) {
    const mimeType = i === 1 ? "image/jpeg" : "image/png";
    await logos.setInputFiles({ name: i === 1 ? "badge.jpg" : "badge.png", mimeType,
      buffer: Buffer.from(await localRaster(page, i * 10037, mimeType), "base64") });
    await expect(panel(page).getByText(text("imageReady"), { exact: true })).toBeVisible();
    await status(page, "saved");
  }
  await expect(panel(page).locator("[data-project-entry]")).toContainText("OPFS");
  const file = await download(page, "backup");
  const decoded = JSON.parse(file.bytes.toString("utf8"));
  expect(decoded.entries.assets.value).toHaveLength(5);
  expect(decoded.entries.assets.value[0].id).toMatch(/^local-[0-9a-f]+$/);
  const pending = await page.evaluate(async () => {
    const id = crypto.randomUUID();
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle("rl-project-chunks-v1");
    const unfinished = await root.getDirectoryHandle(id, { create: true });
    const chunk = await unfinished.getFileHandle("chunk-0", { create: true });
    const stream = await chunk.createWritable();
    await stream.write(new Uint8Array([4, 3, 2]));
    await stream.close();
    await root.getDirectoryHandle("untracked-note", { create: true });
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("rocket-laboratory-projects", 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const tx = request.result.transaction("pending", "readwrite");
        tx.objectStore("pending").put(true, id);
        tx.oncomplete = () => { request.result.close(); resolve(); };
        tx.onabort = () => reject(tx.error);
      };
    });
    return id;
  });
  await page.reload();
  await open(page);
  await status(page, "saved");
  expect(await page.evaluate(async id => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle("rl-project-chunks-v1");
    const orphan = await root.getDirectoryHandle(id).then(() => true, () => false);
    const untracked = await root.getDirectoryHandle("untracked-note").then(() => true, () => false);
    return { orphan, untracked };
  }, pending)).toEqual({ orphan: false, untracked: true });
  expect(JSON.parse((await download(page, "backup")).bytes.toString("utf8")).entries.assets.value).toEqual(decoded.entries.assets.value);
  const fallback = await browser.newContext({ locale: "en-US" });
  try {
    await fallback.addInitScript(() => {
      Object.defineProperty(navigator.storage, "getDirectory", { value: async () => { throw new DOMException("denied", "SecurityError"); } });
    });
    const tab = await fallback.newPage();
    await tab.goto(page.url().split("?")[0]!);
    await open(tab);
    await panel(tab).getByLabel(text("import"), { exact: true }).setInputFiles({ name: file.name, mimeType: "application/octet-stream", buffer: file.bytes });
    await status(tab, "saved");
    await expect(panel(tab).locator("[data-project-entry]")).toContainText("IndexedDB");
    await tab.reload();
    await open(tab);
    await status(tab, "saved");
    expect(JSON.parse((await download(tab, "backup")).bytes.toString("utf8")).entries.assets.value).toEqual(decoded.entries.assets.value);
  } finally { await fallback.close(); }
});

test("restores a saved project across a real browser-profile restart", async ({ playwright, baseURL }, info) => {
  test.setTimeout(40_000);
  const directory = info.outputPath("project-profile");
  const channel = process.env.RL_BROWSER_CHANNEL;
  const options = { headless: true, ...(channel && { channel }), args: ["--disable-gpu"], locale: "en-US" };
  const first = await playwright.chromium.launchPersistentContext(directory, options);
  let url: string;
  try {
    const page = first.pages()[0] ?? await first.newPage();
    await page.goto(baseURL + "/render-check.html");
    await saveWorkspace(page, "Saved between launches");
    url = page.url();
  } finally { await first.close(); }
  const second = await playwright.chromium.launchPersistentContext(directory, options);
  try {
    const page = second.pages()[0] ?? await second.newPage();
    await page.goto(url);
    await open(page);
    await status(page, "saved");
    await expect(panel(page).locator("[data-project-message]")).toContainText("Saved between launches");
  } finally { await second.close(); }
});

test("restores camera presets, a prepared facility and mission history without counting the mission twice", async ({ page }) => {
  await page.goto("/launch-check.html");
  await saveWorkspace(page, "Control record");
  await page.locator("summary").getByText("Cameras", { exact: true }).click();
  await page.getByRole("combobox", { name: "Camera preset", exact: true }).selectOption("front");
  const camera = cameraText("en");
  await page.locator("summary").getByText(camera("personal"), { exact: true }).click();
  await page.getByLabel(camera("name")).fill("Front inspection");
  await page.getByRole("button", { name: camera("save"), exact: true }).click();
  await page.getByRole("button", { name: "Prepare scene", exact: true }).click();
  await page.getByRole("button", { name: "Cancel scene", exact: true }).click();
  await page.getByRole("button", { name: vehicleHistoryText("en")("record"), exact: true }).click();
  await status(page, "saved");
  const recorded = JSON.parse((await download(page, "backup")).bytes.toString("utf8")).entries;
  expect(recorded.history.value.vehicles[0].missions).toHaveLength(1);
  expect(recorded.history.value.facilities).toHaveLength(1);
  expect(recorded.cameras.value.launch.presets[0].name).toBe("Front inspection");
  await page.reload();
  await open(page);
  await status(page, "saved");
  await page.locator("summary").getByText("Cameras", { exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Camera preset", exact: true })).toHaveValue("front");
  const restored = JSON.parse((await download(page, "backup")).bytes.toString("utf8")).entries;
  expect(restored.history.value).toEqual(recorded.history.value);
  expect(restored.port.value).toEqual(recorded.port.value);
});

test("rolls back a transaction abort before publication", async ({ page }) => {
  await page.goto("/render-check.html");
  await saveWorkspace(page, "Committed");
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value: { meta?: { name?: string } }, key?: IDBValidKey) {
      const request = Reflect.apply(original, this, key === undefined ? [value] : [value, key]) as IDBRequest;
      if (this.name === "projects" && value?.meta?.name === "Aborted") this.transaction.abort();
      return request;
    };
  });
  await name(page).fill("Aborted");
  await button(page, "rename").click();
  await status(page, "cancelled");
  const spare = await page.context().newPage();
  await spare.goto(page.url());
  await open(spare);
  await status(spare, "saved");
  await expect(panel(spare).locator("[data-project-message]")).toContainText("Committed");
});

test("measures bounded project save, backup and reopen on IndexedDB and OPFS", async ({ page, context, browser }) => {
  test.skip(process.env.RL_DEV14_TIMING !== "1", "Opt-in storage timing");
  test.setTimeout(95_000);
  await page.goto("/vehicle-check.html");
  const cdp = await context.newCDPSession(page);
  const heap = async () => {
    await cdp.send("HeapProfiler.collectGarbage");
    return (await cdp.send("Runtime.getHeapUsage")).usedSize;
  };
  const heapBefore = await heap();
  const startOpen = performance.now();
  await open(page);
  const libraryMs = performance.now() - startOpen;
  const startSave = performance.now();
  await saveWorkspace(page, "Timing project");
  const initialMs = performance.now() - startSave;
  const measurements = [];
  let uploaded = 0;
  const stats = (values: readonly number[]) => {
    const sorted = values.toSorted((a, b) => a - b);
    const n = sorted.length;
    return { n, mean: values.reduce((total, value) => total + value, 0) / n,
      median: (sorted[Math.floor((n - 1) / 2)]! + sorted[Math.floor(n / 2)]!) / 2,
      p95: sorted[Math.ceil(n * 0.95) - 1], max: sorted.at(-1) };
  };
  for (const count of [0, 2, 8]) {
    while (uploaded < count) {
      const image = Buffer.from(await localRaster(page, (++uploaded) * 8017), "base64");
      await panel(page).getByLabel(text("image"), { exact: true }).setInputFiles({ name: "timing.png", mimeType: "image/png", buffer: image });
      await expect(panel(page).getByText(text("imageReady"), { exact: true })).toBeVisible();
      await status(page, "saved");
    }
    const updates = [];
    const reads = [];
    let heading = "";
    for (let i = 0; i < 3; i++) {
      heading = "Timing " + count + " " + i;
      await name(page).fill(heading);
      const publish = performance.now();
      await button(page, "rename").click();
      await status(page, "saved");
      updates.push(performance.now() - publish);
      const begin = performance.now();
      await page.reload();
      await open(page);
      await status(page, "saved");
      reads.push(performance.now() - begin);
    }
    const startSearch = performance.now();
    await panel(page).getByRole("searchbox", { name: text("search") }).fill(heading);
    await expect(panel(page).locator("[data-project-entry]")).toContainText(heading);
    const searchMs = performance.now() - startSearch;
    await panel(page).getByRole("searchbox", { name: text("search") }).fill("");
    const exportAt = performance.now();
    const file = await download(page, "backup");
    const exportMs = performance.now() - exportAt;
    const importAt = performance.now();
    const previous = page.url();
    await panel(page).getByLabel(text("import"), { exact: true }).setInputFiles({
      name: file.name, mimeType: "application/octet-stream", buffer: file.bytes,
    });
    await expect.poll(() => page.url()).not.toBe(previous);
    await status(page, "saved");
    const importMs = performance.now() - importAt;
    const backend = count < 8 ? "IndexedDB" : "OPFS";
    await expect(panel(page).locator("[data-project-entry]").filter({ hasText: heading }).last()).toContainText(backend);
    measurements.push({ count, bytes: file.bytes.length, backend, write: stats(updates), open: stats(reads), exportMs, importMs, searchMs });
  }
  const heapAfter = await heap();
  await cdp.detach();
  console.log("dev14-project", JSON.stringify({ browser: browser.version(), libraryMs, initialMs, heapBefore, heapAfter, measurements }));
});
