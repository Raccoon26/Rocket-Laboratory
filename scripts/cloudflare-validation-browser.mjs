import assert from "node:assert/strict";
import { createHash, X509Certificate } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createServer as createSecureServer } from "node:https";
import { chromium, expect } from "@playwright/test";

const settings = (page) => page.locator(".site-tools summary");
const offlinePanel = (page) => page.locator(".offline-tools");
const shelf = (page) => page.locator(".project-library");
const button = (parent, name) => parent.getByRole("button", { name, exact: true });
const active = (page, version) => expect(offlinePanel(page)).toHaveAttribute("data-offline-active", version, { timeout: 20_000 });
const documentVersion = (page, version) => expect(page.locator('meta[name="rl-release"]')).toHaveAttribute("content", version);

async function download(page, parent, name) {
  const pending = page.waitForEvent("download");
  await button(parent, name).click();
  const item = await pending;
  return { bytes: await readFile(await item.path()), name: item.suggestedFilename() };
}

async function projectRecord(page) {
  await expect(shelf(page).locator("[data-project-status]")).toHaveAttribute("data-project-status", "saved");
  const file = await download(page, shelf(page), "Download experiment record");
  assert(file.name.endsWith(".rlflight"));
  return JSON.parse(file.bytes.toString("utf8")).entries.run.value;
}

async function checkExports(page) {
  await page.getByText("Analyze experiments", { exact: true }).click();
  await expect(page.locator("[data-analysis-sample]").last()).toHaveAttribute("data-analysis-sample", "75");
  await page.getByText("Replay and export", { exact: true }).click();
  await page.getByRole("slider", { name: /Go to|Seek|replay time|Record time/i }).first().press("End");
  await expect(page.locator("[data-replay-observation]")).toHaveAttribute("data-replay-observation", "exact");
  const png = await download(page, page, "Save PNG image");
  assert.equal(png.bytes.readUInt32BE(0), 0x89504e47);
  const csv = await download(page, page, "Download CSV");
  assert(csv.name.endsWith(".csv") && csv.bytes.toString("utf8").split("\n").length > 10);
  await button(page, "Make video from selected range · WebM").click();
  await expect(page.locator(".replay-media")).toHaveAttribute("data-video-status", "complete", { timeout: 15_000 });
  const video = await download(page, page, "Download video");
  assert(video.bytes.readUInt32BE(0) === 0x1a45dfa3 && video.bytes.includes("V_VP8"));
  await button(page, "Print / save as PDF").click();
  await expect(page.locator("body")).toHaveAttribute("data-local-print", "invoked");
  return { pngBytes: png.bytes.length, csvBytes: csv.bytes.length, webmBytes: video.bytes.length, printHandler: true };
}

export async function checkBrowser(hosts, [a, b], profile, options) {
  const localOrigins = await Promise.all(hosts.map(async host => (await host.ready).origin));
  let edition = 0;
  const fetchEdition = (path, method = "GET") => options
    ? hosts[edition].dispatchFetch(options.origin + path, { method, redirect: "manual" })
    : globalThis.fetch(localOrigins[edition] + path, { method, redirect: "manual" });
  let missingPath;
  const seen = [];
  const handle = async (input, output) => {
    try {
      const path = new URL(input.url, "http://127.0.0.1");
      seen.push({ path: path.pathname, projectQuery: path.searchParams.has("project"), referrer: Boolean(input.headers.referer) });
      if (path.pathname === missingPath) {
        output.writeHead(404, { "cache-control": "no-store" }).end();
        return;
      }
      const response = await fetchEdition(path.pathname + path.search, input.method);
      for (const [key, value] of response.headers) {
        if (key !== "content-encoding" && key !== "content-length") output.setHeader(key, value);
      }
      output.writeHead(response.status).end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      output.writeHead(502).end();
      console.error(error.message);
    }
  };
  const server = options ? createSecureServer(options.tls, handle) : createServer(handle);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const origin = (options ? "https://" : "http://") + "127.0.0.1:" + server.address().port;
  const issues = [];
  const browserArgs = ["--disable-gpu"];
  if (options) {
    const key = new X509Certificate(options.tls.cert).publicKey.export({ type: "spki", format: "der" });
    browserArgs.push("--ignore-certificate-errors-spki-list=" + createHash("sha256").update(key).digest("base64"));
  }
  const open = async (offline) => {
    const context = await chromium.launchPersistentContext(profile, {
      channel: process.env.RL_BROWSER_CHANNEL ?? "chromium", offline,
      serviceWorkers: "allow", locale: "en-US", args: browserArgs, acceptDownloads: true,
    });
    await context.addInitScript(`
      addEventListener("securitypolicyviolation", event => console.warn("RL CSP " + event.violatedDirective));
      window.print = () => { document.body.dataset.localPrint = "invoked"; };
    `);
    context.on("console", (message) => {
      if (/RL CSP|violat.*Content Security Policy/i.test(message.text())) issues.push(message.text());
    });
    context.on("weberror", error => issues.push(error.error().message));
    context.on("request", request => {
      const url = new URL(request.url());
      if (/^(https?|wss?):$/.test(url.protocol) && (url.origin !== origin || request.method() !== "GET")) {
        issues.push("Unexpected application request to " + url.origin);
      }
    });
    return context;
  };
  let context;
  try {
    context = await open(false);
    const home = context.pages()[0];
    await home.goto(origin);
    await documentVersion(home, a.version);
    const initialVisitRequests = seen.length;
    const work = await context.newPage();
    await work.goto(origin + "/render-check.html");
    await shelf(work).locator("summary").first().click();
    await shelf(work).getByLabel("Project name", { exact: true }).fill("DEV-17D synthetic experiment");
    await button(shelf(work), "Save this workspace as a project").click();
    await expect(shelf(work).locator("[data-project-status]")).toHaveAttribute("data-project-status", "saved");
    await button(work, "Start experiment").click();
    await expect(button(work, "Start experiment")).toBeEnabled();
    const original = await projectRecord(work);
    assert.equal(original.last.science.time.outputSeq, 75);
    const address = new URL(work.url());
    assert.equal(address.search, "");
    const legacy = await context.newPage();
    await legacy.goto(origin + address.pathname + "?" + address.hash.slice(1));
    await expect(legacy).toHaveURL(address.href);
    await legacy.goto(address.href);
    const previousVisitCount = seen.length;
    await legacy.reload();
    const repeatVisitRequests = seen.length - previousVisitCount;
    assert.equal(seen.filter(item => item.projectQuery).length, 1);
    assert(!seen.some(item => item.referrer), "A Referer reached the localhost host.");
    await legacy.close();

    await settings(home).click();
    const previousPrepareCount = seen.length;
    await button(offlinePanel(home), "Make available offline").click();
    await active(home, a.version);
    const offlinePrepareRequests = seen.length - previousPrepareCount;
    assert.equal(await home.evaluate(async () => (await globalThis.navigator.serviceWorker.ready).scope), origin + "/");
    const count = await home.evaluate(async (version) => {
      const cache = await globalThis.caches.open("rocket-laboratory.offline:v1:/:release-" + version);
      return (await cache.keys()).length;
    }, a.version);
    assert.equal(count, a.files.filter(file => file.required).length);

    edition = 1;
    missingPath = "/index.html";
    await button(offlinePanel(home), "Check for updates").click();
    await expect(offlinePanel(home).getByRole("alert")).toContainText("Some required app files are missing", { timeout: 20_000 });
    await active(home, a.version);
    await expect(offlinePanel(home)).not.toHaveAttribute("data-offline-staged");
    missingPath = undefined;
    await button(offlinePanel(home), "Check for updates").click();
    await expect(offlinePanel(home)).toHaveAttribute("data-offline-staged", b.version, { timeout: 20_000 });
    await button(offlinePanel(home), "Use new version in new pages").click();
    await active(home, b.version);
    await documentVersion(work, a.version);
    await context.close();
    context = undefined;

    context = await open(true);
    const restored = context.pages()[0];
    await restored.goto(address.href);
    await documentVersion(restored, b.version);
    const library = await context.newPage();
    await library.goto(origin + "/science-library.html");
    await expect(library.locator("main h1")).toBeVisible();
    await documentVersion(library, b.version);
    await library.close();
    await shelf(restored).locator("summary").first().click();
    assert.deepEqual(await projectRecord(restored), original);
    const exports = await checkExports(restored);
    edition = 0;
    await settings(restored).click();
    await button(offlinePanel(restored), "Use previous version in new pages").click();
    await active(restored, a.version);
    await restored.reload();
    await documentVersion(restored, a.version);
    await shelf(restored).locator("summary").first().click();
    assert.deepEqual(await projectRecord(restored), original);
    await context.setOffline(false);
    const restoredHost = await fetchEdition("/offline-release.json");
    assert.equal((await restoredHost.json()).version, a.version);
    assert(seen.some(item => /cpu\.worker-.*\.js$/.test(item.path)) && seen.some(item => /engine-.*\.wasm$/.test(item.path)));
    assert.deepEqual(issues, []);
    return { chromium: context.browser()?.version() ?? await restored.evaluate(() => globalThis.navigator.userAgent),
      requiredCacheEntries: count, legacyQueryRequests: 1, referrerRequests: 0, sequence: original.last.science.time.outputSeq,
      transport: options ? "loopback HTTPS" : "loopback HTTP", initialVisitRequests, repeatVisitRequests, offlinePrepareRequests,
      cspViolations: 0, externalRequests: 0, ...exports };
  } finally {
    try { await context?.close(); } finally {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  }
}
