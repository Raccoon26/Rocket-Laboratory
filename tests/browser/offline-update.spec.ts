import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { gzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { offlineText } from "@rocket-laboratory/i18n/offline";
import { projectText } from "@rocket-laboratory/i18n/project";
import { assemblyText } from "@rocket-laboratory/i18n/assembly";
import { componentText } from "@rocket-laboratory/i18n/components";

test.use({ serviceWorkers: "allow", locale: "en-US" });
const text = offlineText("en"), project = projectText("en"), assembly = assemblyText("en");
const root = new URL("../../dist/root/", import.meta.url);
const digest = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");
type File = { path: string; type: string; bytes: number; gzip: number; required: boolean; sha256: string };
type Release = { schema: number; projectSchema: number; version: string; base: string; files: File[] };
type Fault = "missing" | "mime" | "hash" | "manifest" | "schema" | "slow" | "quota" | null;

async function updateHost() {
  const release: Release = JSON.parse(await readFile(new URL("offline-release.json", root), "utf8"));
  const sw = await readFile(new URL("rl-sw.js", root), "utf8");
  const original = new Map(await Promise.all(release.files.map(async file =>
    [file.path, await readFile(new URL(file.path, root))] as const)));
  const target = release.files.find(file => file.path.startsWith("assets/engine-"))!.path;
  const editions = new Map(["a", "b", "c"].map(label => {
    const files = new Map(original);
    const version = digest(release.version + label);
    const stylesheet = "assets/test-edition-" + label + ".css";
    files.set(stylesheet, Buffer.from("body { --offline-edition: " + label + " }"));
    for (const file of release.files.filter(item => item.path.endsWith(".html"))) {
      files.set(file.path, Buffer.from(files.get(file.path)!.toString()
        .replace(release.version, version).replace("</head>", '<link rel="stylesheet" href="/' + stylesheet + '"></head>')));
    }
    const rows = [...release.files, { path: stylesheet, type: "text/css", required: true }].map(file => {
      const bytes = files.get(file.path)!;
      return { ...file, sha256: digest(bytes), bytes: bytes.length, gzip: gzipSync(bytes).length };
    });
    return [label, { files, stylesheet, manifest: { ...release, files: rows, version } }] as const;
  }));
  let edition = "a", fault: Fault = null;
  const requested: string[] = [];
  const server = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname.slice(1) || "index.html";
    requested.push(request.url ?? "/");
    const { files, manifest } = editions.get(edition)!;
    if (path === "rl-sw.js") {
      const inject = fault === "quota" ?
        'const openCache = caches.open.bind(caches); caches.open = name => name.includes("release-") ? Promise.reject(new DOMException("Test quota", "QuotaExceededError")) : openCache(name);\n' : "";
      response.writeHead(200, { "Content-Type": "text/javascript", "Cache-Control": "no-store" }).end(inject + sw);
      return;
    }
    if (path === "offline-release.json") {
      response.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" })
        .end(JSON.stringify(fault === "manifest" ? { ...manifest, base: "/another/" } :
          fault === "schema" ? { ...manifest, projectSchema: 3 } : manifest));
      return;
    }
    const file = manifest.files.find(item => item.path === path);
    if (!file || (path === target && fault === "missing")) { response.writeHead(404).end(); return; }
    const send = () => {
      if (response.destroyed) return;
      const bytes = files.get(file.path)!;
      const body = path === target && fault === "hash" ? Buffer.from(bytes) : bytes;
      if (body !== bytes) body[body.length - 1] = body[body.length - 1]! ^ 1;
      response.writeHead(200, { "Content-Type": path === target && fault === "mime" ? "text/plain" : file.type,
        "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }).end(body);
    };
    if (path === target && fault === "slow") {
      const wait = setTimeout(send, 2500);
      response.once("close", () => clearTimeout(wait));
    } else send();
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as { port: number };
  return { origin: "http://127.0.0.1:" + address.port, requested, target, editions,
    serve(label: string, issue: Fault = null) { edition = label; fault = issue; },
    disconnect() { server.closeAllConnections(); },
    close() { server.closeAllConnections(); return new Promise<void>(resolve => server.close(() => resolve())); } };
}

const settings = (page: Page) => page.locator(".site-tools summary");
const panel = (page: Page) => page.locator(".offline-tools");
const press = (page: Page, name: string) => panel(page).getByRole("button", { name, exact: true }).click();
const version = (page: Page) => page.locator('meta[name="rl-release"]').getAttribute("content");
async function ready(page: Page, origin: string) {
  await page.goto(origin);
  await settings(page).click();
  await press(page, text("offlinePrepare"));
  await expect(panel(page)).toHaveAttribute("data-offline-state", "ready");
}

test("stages updates and rolls back without replacing live tabs or user projects", async ({ page, context }) => {
  test.setTimeout(45_000);
  const host = await updateHost();
  try {
    await ready(page, host.origin);
    const before = await version(page);
    const work = await context.newPage();
    await work.goto(host.origin + "/vehicle-check.html");
    const shelf = work.locator(".project-library");
    await shelf.locator("summary").first().click();
    await shelf.getByLabel(project("name"), { exact: true }).fill("Keep this project");
    await shelf.getByRole("button", { name: project("saveWorkspace"), exact: true }).click();
    await expect(shelf.locator("[data-project-status]")).toHaveAttribute("data-project-status", "saved");
    const address = work.url();
    const localId = new URLSearchParams(new URL(address).hash.slice(1)).get("project");
    const legacy = await context.newPage();
    await legacy.goto(host.origin + "/vehicle-check.html?project=" + encodeURIComponent(localId!));
    await legacy.locator(".project-library summary").first().click();
    await expect(legacy.locator("[data-project-status]")).toHaveAttribute("data-project-status", "saved");
    expect(new URL(legacy.url()).search).toBe("");
    await legacy.close();
    await work.getByRole("button", { name: assembly("documentDetails"), exact: true }).click();
    const editor = work.locator(".metadata-form");
    await editor.getByLabel(assembly("designName"), { exact: true }).fill("Unsaved vehicle change");
    host.serve("b");
    const prepareStart = performance.now();
    await press(page, text("offlineCheck"));
    await expect(panel(page)).toHaveAttribute("data-offline-staged", host.editions.get("b")!.manifest.version);
    const prepareMs = performance.now() - prepareStart;
    await press(page, text("offlineUpdate"));
    await expect(panel(page).getByRole("alert")).toHaveText(text("offlineBusy"));
    await expect(panel(page)).toHaveAttribute("data-offline-active", before!);
    await editor.getByRole("button", { name: componentText("en")("cancel"), exact: true }).click();

    const activation = performance.now();
    await press(page, text("offlineUpdate"));
    await expect(panel(page)).toHaveAttribute("data-offline-active", host.editions.get("b")!.manifest.version);
    const activateMs = performance.now() - activation;
    await context.setOffline(true);
    const next = await context.newPage();
    await next.goto(address);
    expect(await version(next)).toBe(host.editions.get("b")!.manifest.version);
    await next.locator(".project-library summary").first().click();
    await expect(next.locator("[data-project-status]")).toHaveAttribute("data-project-status", "saved");
    expect(await version(work)).toBe(before);
    const stale = await work.evaluate(async () => {
      const response = await fetch("/assets/test-edition-a.css");
      return response.ok && (await response.text()).includes("--offline-edition: a");
    });
    expect(stale).toBe(true);
    const rollbackStart = performance.now();
    await press(page, text("offlineRollback"));
    await expect(panel(page)).toHaveAttribute("data-offline-active", before!);
    const rollbackMs = performance.now() - rollbackStart;
    await next.reload();
    expect(await version(next)).toBe(before);
    expect(host.requested.some(item => /[?&]project=/.test(item))).toBe(false);
    if (process.env.RL_DEV16_TIMING === "1") console.log("dev16-update", JSON.stringify({ prepareMs, activateMs, rollbackMs }));
  } finally { await host.close(); }
});

test("rejects incomplete, corrupt, wrong MIME and incompatible updates and recovers the current release", async ({ page, context }) => {
  test.setTimeout(45_000);
  const host = await updateHost();
  try {
    await ready(page, host.origin);
    const active = await version(page);
    for (const [fault, issue] of [["missing", "offlineMissing"], ["mime", "offlineMime"], ["hash", "offlineIntegrity"],
      ["manifest", "offlineManifest"], ["schema", "offlineManifest"]] as const) {
      host.serve("b", fault);
      await press(page, text("offlineCheck"));
      await expect(panel(page).getByRole("alert")).toHaveText(text(issue));
      await expect(panel(page)).toHaveAttribute("data-offline-active", active!);
      await expect(panel(page)).not.toHaveAttribute("data-offline-staged");
    }

    host.serve("b", "slow");
    await press(page, text("offlineCheck"));
    await expect(panel(page)).toHaveAttribute("data-offline-state", "preparing");
    await press(page, text("offlineCancel"));
    await expect(panel(page).getByText(text("offlineCancelled"))).toBeVisible();
    await expect(panel(page)).not.toHaveAttribute("data-offline-staged");
    host.serve("a");
    const target = host.target;
    await page.evaluate(async path => {
      const name = (await caches.keys()).find(item => item.includes(":release-"))!;
      await (await caches.open(name)).delete(new URL(path, location.href));
    }, target);
    await settings(page).click();
    await settings(page).click();
    await expect(panel(page)).toHaveAttribute("data-offline-state", "incomplete");
    await press(page, text("offlineRetry"));
    await expect(panel(page)).toHaveAttribute("data-offline-state", "ready");
    await context.setOffline(true);
    await page.reload();
    expect(await version(page)).toBe(active);
  } finally { await host.close(); }
});

test("reports a quota error and leaves an unrelated cache alone", async ({ page }) => {
  const host = await updateHost();
  try {
    host.serve("a", "quota");
    await page.goto(host.origin);
    await page.evaluate(async () => {
      const other = await caches.open("another-application");
      await other.put("/other", new Response("keep"));
    });
    await settings(page).click();
    await press(page, text("offlinePrepare"));
    await expect(panel(page).getByRole("alert")).toHaveText(text("offlineQuota"));
    await expect(panel(page)).not.toHaveAttribute("data-offline-active");
    expect(await page.evaluate(() => caches.has("another-application"))).toBe(true);
  } finally { await host.close(); }
});

test("does not activate an initial cache interrupted by loss of its connection", async ({ page, context }) => {
  test.setTimeout(25000);
  const host = await updateHost();
  try {
    host.serve("a", "slow");
    await page.goto(host.origin);
    await settings(page).click();
    await press(page, text("offlinePrepare"));
    await expect.poll(() => host.requested.includes("/" + host.target)).toBe(true);
    await context.setOffline(true);
    host.disconnect();
    await expect(panel(page).getByRole("alert")).toHaveText(text("offlineConnection"));
    await expect(panel(page)).not.toHaveAttribute("data-offline-active");
    await context.setOffline(false);
    host.serve("a");
    await press(page, text("offlineRetry"));
    await expect(panel(page)).toHaveAttribute("data-offline-state", "ready");
  } finally { await host.close(); }
});

test("offers the web page when Cache Storage is unavailable", async ({ page }) => {
  await page.addInitScript(() => { Reflect.deleteProperty(window, "caches"); Reflect.deleteProperty(Window.prototype, "caches"); });
  await page.goto("/");
  await settings(page).click();
  await expect(panel(page)).toHaveAttribute("data-offline-state", "unsupported");
  await expect(panel(page).getByText(text("offlineUnsupported"))).toBeVisible();
  await expect(page.locator("main h1")).toBeVisible();
});
