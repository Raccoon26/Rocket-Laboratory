import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, lstat, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { checkBrowser } from "./cloudflare-validation-browser.mjs";

const repository = await realpath(new URL("../", import.meta.url));
const temporary = join(repository, ".tmp");
assert.equal(await realpath(temporary), temporary);
const tools = join(temporary, "rl-dev17d-tools", "node_modules");
const require = createRequire(join(tools, "package.json"));
const { Miniflare } = require("miniflare");
const source = join(repository, "dist", "root");
const configuration = join(repository, "deploy", "cloudflare");
const metadata = ["_headers", "_redirects"];
const sha = (value) => createHash("sha256").update(value).digest("hex");
const json = async (path) => JSON.parse(await readFile(path, "utf8"));
const pin = (await json(join(temporary, "rl-dev17d-account.json"))).accountId;
assert(typeof pin === "string" && /^[a-f0-9]{32}$/.test(pin), "The local account pin is missing or malformed.");
assert(!process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID === pin,
  "The account environment variable conflicts with the local pin.");
process.env.CLOUDFLARE_ACCOUNT_ID = pin;
const { default: config } = await import("../deploy/cloudflare/cloudflare.config.ts");

async function filesIn(directory, prefix = "") {
  const entries = await readdir(directory, { withFileTypes: true });
  const lists = await Promise.all(entries.map(async (entry) => {
    const relative = prefix + entry.name;
    assert(entry.isFile() || entry.isDirectory(), "Unexpected file type: " + relative);
    return entry.isDirectory() ? filesIn(join(directory, entry.name), relative + "/") : [relative];
  }));
  return lists.flat().sort();
}

async function stage(directory) {
  const manifest = await json(join(source, "offline-release.json"));
  assert.equal(manifest.base, "/");
  assert.equal(manifest.schema, 1);
  assert.equal(manifest.projectSchema, 2);
  const paths = new Set();
  for (const row of manifest.files) {
    assert(/^(?:assets\/[\w.-]+\.(?:js|css|wasm)|[a-z-]+\.html|icon-(?:192|512)\.png|rocket\.webmanifest)$/.test(row.path)
      && !paths.has(row.path) && typeof row.required === "boolean", "Unexpected manifest asset: " + row.path);
    paths.add(row.path);
  }
  const supplemental = ["offline-release.json", "rl-sw.js"];
  const expected = [...paths, ...supplemental].sort();
  assert.deepEqual(await filesIn(source), expected);
  await mkdir(join(directory, "assets"), { recursive: true });
  for (const path of expected) await copyFile(join(source, path), join(directory, path));
  for (const path of metadata) await copyFile(join(configuration, path), join(directory, path));
  return manifest;
}

async function makeSecondRelease(directory, original, manifest) {
  await mkdir(join(directory, "assets"), { recursive: true });
  const next = globalThis.structuredClone(manifest);
  next.version = sha(manifest.version + ":local-cloudflare-validation-b");
  for (const file of next.files) {
    const input = join(original, file.path);
    const output = join(directory, file.path);
    if (file.path.endsWith(".html")) {
      const html = await readFile(input, "utf8");
      assert(html.includes(manifest.version));
      const body = Buffer.from(html.replace(manifest.version, next.version));
      await writeFile(output, body);
      Object.assign(file, { bytes: body.length, gzip: gzipSync(body).length, sha256: sha(body) });
    } else await copyFile(input, output);
  }
  for (const path of [...metadata, "rl-sw.js"]) await copyFile(join(original, path), join(directory, path));
  await writeFile(join(directory, "offline-release.json"), JSON.stringify(next) + "\n");
  return next;
}

async function checkCli(directory, assetDirectory) {
  await copyFile(join(configuration, "cloudflare.config.ts"), join(directory, "cloudflare.config.ts"));
  const command = join(tools, "cf", "bin", "cf");
  const result = spawnSync(process.execPath, [command, "deploy", assetDirectory, "--dry-run"], {
    cwd: directory, encoding: "utf8", env: { ...process.env, DO_NOT_TRACK: "1" }, timeout: 30_000,
  });
  if (result.error) throw result.error;
  const output = (result.stdout + result.stderr).replaceAll(pin, "[account pin]");
  assert(result.status === 0 && output.includes("--dry-run: exiting now."), output);
  const generated = join(directory, ".cloudflare", "output", "v1");
  const worker = join(generated, "workers", "default");
  assert((await json(join(generated, "config.json"))).settings.accountId === pin, "CLI did not use the pinned account.");
  assert.deepEqual(await json(join(worker, "worker.config.json")), config.worker);
  const sourceFiles = await filesIn(assetDirectory);
  assert.deepEqual(await filesIn(join(worker, "assets")), sourceFiles);
  for (const path of sourceFiles) assert.deepEqual(await readFile(join(worker, "assets", path)), await readFile(join(assetDirectory, path)), path);
  return output;
}

function emulator(directory, scratch) {
  return new Miniflare({
    host: "127.0.0.1", port: 0, cf: false, telemetry: { enabled: false }, resourceTmpPath: scratch,
    workers: [{
      config: {
        name: config.worker.name, compatibilityDate: config.worker.compatibilityDate,
        assets: { directory, hasUserWorker: false, ...config.worker.assets },
      },
      // Miniflare's runtime requires an entrypoint stub even in asset-only mode.
      // It must never serve a response. The CLI build omits it entirely.
      legacy: { serviceWorkerScript: "addEventListener('fetch', event => event.respondWith(new Response(null, {status: 500})))" },
    }],
  });
}

async function checkHttp(host, directory, manifest) {
  const origin = (await host.ready).origin;
  const get = (path) => globalThis.fetch(origin + path, { redirect: "manual" });
  const headers = (response) => {
    const policy = response.headers.get("content-security-policy");
    assert(policy?.includes("script-src 'self' 'wasm-unsafe-eval'") && policy.includes("frame-ancestors 'none'"));
    for (const [name, value] of Object.entries({
      "referrer-policy": "no-referrer", "x-content-type-options": "nosniff", "x-frame-options": "DENY",
      "permissions-policy": "camera=(), geolocation=(), microphone=()", "x-robots-tag": "noindex, nofollow",
    })) assert.equal(response.headers.get(name), value, name);
  };
  const declared = new Map(manifest.files.map(row => [row.path, row]));
  const inventory = [];
  for (const path of (await filesIn(directory)).filter(path => !metadata.includes(path))) {
    const response = await get("/" + path);
    assert(response.status === 200 && !response.headers.has("location") && !response.redirected, path);
    headers(response);
    const mime = response.headers.get("content-type");
    const entry = declared.get(path);
    assert.equal(mime?.split(";")[0], entry?.type ?? (path === "rl-sw.js" ? "text/javascript" : "application/json"), path);
    const body = Buffer.from(await response.arrayBuffer());
    const file = await readFile(join(directory, path));
    assert.deepEqual(file, body, path);
    if (entry) assert(body.length === entry.bytes && sha(body) === entry.sha256, path);
    const cache = response.headers.get("cache-control");
    if (path.startsWith("assets/")) assert.equal(cache, "public, max-age=31536000, immutable");
    else if (path === "rl-sw.js" || path === "offline-release.json") assert.equal(cache, "no-cache");
    else assert.equal(cache, "public, max-age=0, must-revalidate");
    inventory.push({ path, mime, bytes: body.length, sha256: sha(body), required: entry?.required ?? false, status: response.status, redirect: false });
  }
  const root = await get("/");
  assert(root.status === 200 && !root.headers.has("location"));
  headers(root);
  assert.deepEqual(Buffer.from(await root.arrayBuffer()), await readFile(join(directory, "index.html")));
  const absent = ["missing", "missing.html", "assets/missing.js", "assets/missing.css", "assets/missing.wasm",
    "assets/missing.worker.js", "vehicle-check", "index", ...metadata, "cloudflare.config.ts", ".git/config", "docs/DEPLOYMENT.md"];
  for (const path of absent) {
    const response = await get("/" + path);
    assert(response.status === 404 && !response.headers.has("location") && !response.headers.get("content-type")?.includes("text/html"), path);
  }
  return { inventory, checkedMissing: absent.length, cache: root.headers.get("cache-control"),
    sha256: sha(JSON.stringify(inventory.map(({ path, bytes, sha256 }) => [path, bytes, sha256]))),
    bytes: inventory.reduce((sum, row) => sum + row.bytes, 0),
    requiredGzip: manifest.files.reduce((sum, row) => sum + (row.required ? row.gzip : 0), 0) };
}

async function usage(directory) {
  const paths = await filesIn(directory);
  const sizes = await Promise.all(paths.map(path => lstat(join(directory, path))));
  return { files: paths.length, bytes: sizes.reduce((sum, stat) => sum + stat.size, 0) };
}

const scratch = await mkdtemp(join(temporary, "rl-dev17d-check-"));
const first = join(scratch, "a"), second = join(scratch, "b");
const emulators = [];
let evidence;
try {
  assert.equal(await realpath(source), source);
  const a = await stage(first);
  const b = await makeSecondRelease(second, first, a);
  process.stderr.write(await checkCli(scratch, first));
  for (const path of [first, second]) emulators.push(emulator(path, scratch));
  const http = await checkHttp(emulators[0], first, a);
  const next = await checkHttp(emulators[1], second, b);
  assert.equal(http.inventory.length, next.inventory.length);
  const browser = await checkBrowser(emulators, [a, b], join(scratch, "profile"));
  evidence = { ...http, version: a.version, nextVersion: b.version, nextSha256: next.sha256, browser };
} finally {
  await Promise.all(emulators.map(host => host.dispose()));
  assert.equal(dirname(await realpath(scratch)), temporary);
  assert(basename(scratch).startsWith("rl-dev17d-check-"));
  const before = await usage(scratch);
  await rm(scratch, { recursive: true, force: true });
  await assert.rejects(lstat(scratch), { code: "ENOENT" });
  const after = { files: 0, bytes: 0 };
  if (evidence) console.log(JSON.stringify({ ...evidence, cleanup: { before, after } }, null, 2));
}
