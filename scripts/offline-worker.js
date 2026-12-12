/* global self, caches, Request, Response, Headers, TextDecoder, URL, fetch, crypto, AbortController, MessageChannel, setTimeout, clearTimeout */
"use strict";

const scope = new URL(self.registration.scope);
const key = path => new URL(path, scope).href;
const prefix = "rocket-laboratory.offline:v1:" + scope.pathname + ":";
const metadata = prefix + "metadata";
const indexKey = key(".rl-offline-index");
const assetCache = version => prefix + "release-" + version;
const schema = 1;
const projectSchema = 2;
const limit = { asset: 2 * 1024 ** 2, total: 6 * 1024 ** 2, manifest: 128 * 1024, files: 256, versions: 3, pins: 64 };
const entries = new Set(["index.html", "input-check.html", "render-check.html", "vehicle-check.html", "launch-check.html",
  "cpu-check.html", "gpu-check.html", "science-library.html"]);
const essential = [...entries].filter(path => path !== "gpu-check.html").concat("rocket.webmanifest", "icon-192.png", "icon-512.png");
const types = { html: "text/html", js: "text/javascript", css: "text/css", wasm: "application/wasm",
  json: "application/json", webmanifest: "application/manifest+json", png: "image/png" };
const hex = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const missing = () => new Response(null, { status: 503, statusText: "Offline asset unavailable" });
const problem = code => new Error(code);
let queued = Promise.resolve();
let preparing = null;

function exclusive(task) {
  const next = queued.then(task);
  queued = next.catch(() => {});
  return next;
}

function assetPath(path) {
  return typeof path === "string" && /^(?:assets\/)?[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,149}$/.test(path) &&
    !path.includes("..") && Object.hasOwn(types, path.split(".").at(-1));
}

function manifest(value) {
  if (!value || value.schema !== schema || value.projectSchema !== projectSchema || value.base !== scope.pathname ||
    !hex(value.version) || !Array.isArray(value.files) || value.files.length > limit.files) throw problem("manifest");
  const seen = new Set();
  let total = 0;
  for (const file of value.files) {
    if (!file || !assetPath(file.path) || seen.has(file.path) || !hex(file.sha256) ||
      file.type !== types[file.path.split(".").at(-1)] || typeof file.required !== "boolean" ||
      !Number.isSafeInteger(file.bytes) || file.bytes < 1 || file.bytes > limit.asset ||
      !Number.isSafeInteger(file.gzip) || file.gzip < 1 || file.gzip > limit.asset) throw problem("manifest");
    seen.add(file.path);
    if (file.required) total += file.bytes;
  }
  if (total > limit.total || !essential.every(path => value.files.some(file => file.required && file.path === path)) ||
    !["engine-", "cpu.worker-", "canvas-"].every(part => value.files.some(file => file.required && file.path.startsWith("assets/" + part))))
    throw problem("manifest");
  return value;
}

async function readIndex() {
  let entry;
  try { entry = await (await caches.open(metadata)).match(indexKey); }
  catch (error) { throw problem(error?.name === "QuotaExceededError" ? "quota" : "storage"); }
  if (!entry) return { active: null, previous: null, staged: null, releases: {}, pins: {} };
  const state = await entry.json();
  if (!state || !state.releases || !state.pins || Object.keys(state.releases).length > limit.versions ||
    Object.keys(state.pins).length > limit.pins) throw problem("storage");
  for (const [version, release] of Object.entries(state.releases)) {
    if (manifest(release).version !== version) throw problem("storage");
  }
  return state;
}

async function writeIndex(state) {
  const cache = await caches.open(metadata);
  await cache.put(indexKey, new Response(JSON.stringify(state), { headers: { "Content-Type": "application/json" } }));
}

async function appClients() {
  return (await self.clients.matchAll({ type: "window" })).filter(client => {
    const url = new URL(client.url);
    return url.origin === scope.origin && url.pathname.startsWith(scope.pathname) &&
      entries.has(url.pathname.slice(scope.pathname.length) || "index.html");
  });
}

async function prune(state) {
  const live = new Set((await appClients()).map(client => client.id));
  for (const id of Object.keys(state.pins)) if (!live.has(id)) delete state.pins[id];
  const retained = new Set([state.active, state.previous, state.staged, ...Object.values(state.pins)]);
  const obsolete = Object.keys(state.releases).filter(version => !retained.has(version));
  for (const version of obsolete) delete state.releases[version];
  // Commit the retained index before deleting orphaned caches. Interrupted work is discarded on the next prepare.
  await writeIndex(state);
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix + "release-") && !retained.has(name.slice((prefix + "release-").length))) await caches.delete(name);
  }
}

async function boundedBytes(response, maximum) {
  if (!response.body) throw problem("integrity");
  const stream = response.body.getReader();
  const buffer = new Uint8Array(maximum);
  let length = 0;
  try {
    while (true) {
      const read = await stream.read();
      if (read.done) return buffer.subarray(0, length);
      if (length + read.value.length > maximum) throw problem("integrity");
      buffer.set(read.value, length);
      length += read.value.length;
    }
  } finally {
    await stream.cancel().catch(() => {});
    stream.releaseLock();
  }
}

async function checked(response, file) {
  if (!response?.ok || response.redirected) throw problem("missing");
  const actual = response.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase();
  if (actual !== file.type && !(file.type === "text/javascript" && actual === "application/javascript") &&
    !(file.type === "application/manifest+json" && actual === "application/json")) throw problem("mime");
  const bytes = await boundedBytes(response, file.bytes);
  if (bytes.length !== file.bytes) throw problem("integrity");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  if (Array.from(digest, item => item.toString(16).padStart(2, "0")).join("") !== file.sha256) throw problem("integrity");
  const headers = new Headers(response.headers);
  headers.delete("Content-Encoding");
  headers.set("Content-Length", String(file.bytes));
  headers.set("Referrer-Policy", "no-referrer");
  return new Response(bytes, { status: 200, headers });
}

function download(path, signal) {
  return fetch(new Request(key(path), { cache: "no-store", credentials: "omit", redirect: "error",
    referrerPolicy: "no-referrer", signal }));
}

async function verify(release, verifyHash) {
  try {
    const cache = await caches.open(assetCache(release.version));
    for (const file of release.files) {
      if (!file.required) continue;
      const saved = await cache.match(key(file.path));
      if (!saved) return false;
      if (verifyHash) await checked(saved, file);
    }
    return true;
  } catch { return false; }
}

function publicIndex(state) {
  const info = version => version ? { version, bytes: state.releases[version].files.reduce((sum, file) =>
    sum + (file.required ? file.bytes : 0), 0) } : null;
  return { active: info(state.active), previous: info(state.previous), staged: info(state.staged) };
}

async function prepare(signal, report) {
  const state = await readIndex();
  const response = await download("offline-release.json", signal);
  if (!response.ok || !/^application\/json(?:;|$)/i.test(response.headers.get("Content-Type") ?? "")) throw problem("manifest");
  let release;
  try {
    const bytes = await boundedBytes(response, limit.manifest);
    release = manifest(JSON.parse(new TextDecoder().decode(bytes)));
  } catch { throw problem("manifest"); }
  signal.throwIfAborted();

  if ([state.active, state.staged].includes(release.version) && await verify(release, true)) return publicIndex(state);
  await prune(state);
  if (state.releases[release.version] && release.version !== state.active && await verify(release, true)) {
    state.staged = release.version;
    await writeIndex(state);
    return publicIndex(state);
  }

  const exists = !!state.releases[release.version];
  if (!exists && Object.keys(state.releases).length >= limit.versions) {
    // A staged release can be replaced if no client was ever pinned to it.
    if (!state.staged || Object.values(state.pins).includes(state.staged) || state.previous === state.staged) throw problem("versions");
    state.staged = null;
    await prune(state);
    if (Object.keys(state.releases).length >= limit.versions) throw problem("versions");
  }
  const cache = await caches.open(assetCache(release.version));
  const required = release.files.filter(file => file.required);
  try {
    let done = 0;
    for (const file of required) {
      signal.throwIfAborted();
      // Permit repair of the active version, but keep each verified old response until its replacement passes.
      const good = await checked(await download(file.path, signal), file);
      await cache.put(key(file.path), good);
      report(++done, required.length);
    }
    signal.throwIfAborted();
    const current = await readIndex();
    current.releases[release.version] = release;
    if (!current.active) current.active = release.version;
    else if (current.active !== release.version) current.staged = release.version;
    await writeIndex(current);
    return publicIndex(current);
  } catch (error) {
    if (!exists) await caches.delete(assetCache(release.version)).catch(() => {});
    throw error;
  }
}

async function safeToSwitch() {
  const windows = await appClients();
  const responses = await Promise.all(windows.map(client => new Promise(resolve => {
    const channel = new MessageChannel();
    const finish = result => { clearTimeout(timer); channel.port1.close(); resolve(result); };
    const timer = setTimeout(() => finish(false), 1500);
    channel.port1.onmessage = event => finish(event.data === true);
    client.postMessage({ kind: "offline-safety" }, [channel.port2]);
  })));
  return responses.every(Boolean);
}

async function switchVersion(rollback) {
  const state = await readIndex();
  const target = rollback ? state.previous : state.staged;
  if (!target || !state.releases[target]) throw problem("missing");
  if (!await verify(state.releases[target], true)) throw problem("integrity");
  if (!await safeToSwitch()) throw problem("busy");
  const old = state.active;
  state.active = target;
  state.previous = old;
  if (!rollback || state.staged === target) state.staged = null;
  await prune(state);
  return publicIndex(state);
}

function code(error, signal) {
  if (signal?.aborted) return "cancelled";
  if (error?.name === "QuotaExceededError") return "quota";
  if (error?.name === "SecurityError" || error?.name === "NotAllowedError") return "storage";
  if (["manifest", "missing", "mime", "integrity", "versions", "busy", "storage", "quota"].includes(error?.message)) return error.message;
  return "connection";
}

self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

self.addEventListener("message", event => {
  const port = event.ports[0], data = event.data;
  if (!port || !data || !event.source?.id || !event.source.url) return;
  const source = new URL(event.source.url);
  if (source.origin !== scope.origin || !source.pathname.startsWith(scope.pathname) ||
    !entries.has(source.pathname.slice(scope.pathname.length) || "index.html")) return;
  const send = result => { port.postMessage(result); port.close(); };
  if (data.kind === "cancel") { preparing?.abort(); send({ ok: true }); return; }
  if (data.kind === "prepare" && preparing) { send({ ok: false, issue: "busy" }); return; }
  const controller = data.kind === "prepare" ? new AbortController() : null;
  if (controller) preparing = controller;
  const act = async () => {
    if (controller) {
      const timer = setTimeout(() => controller.abort(), 45_000);
      try { return await prepare(controller.signal, (done, total) => port.postMessage({ done, total })); }
      finally { clearTimeout(timer); preparing = null; }
    }
    if (data.kind === "activate" || data.kind === "rollback") return switchVersion(data.kind === "rollback");
    const state = await readIndex();
    if (data.kind === "attach" && hex(data.version) && state.releases[data.version]) {
      if (Object.keys(state.pins).length >= limit.pins && !state.pins[event.source.id]) await prune(state);
      if (Object.keys(state.pins).length >= limit.pins && !state.pins[event.source.id]) throw problem("versions");
      state.pins[event.source.id] = data.version;
      await writeIndex(state);
    } else if (data.kind === "clean") await prune(state);
    const index = publicIndex(state);
    return { ...index, healthy: state.active ? await verify(state.releases[state.active], true) : false };
  };
  event.waitUntil(exclusive(act).then(value => send({ ok: true, value }), error => send({ ok: false, issue: code(error, controller?.signal) })));
});

async function savedAsset(release, path) {
  const file = release.files.find(item => item.path === path && item.required);
  if (!file) return null;
  const cache = await caches.open(assetCache(release.version));
  try { return await checked(await cache.match(key(path)), file); }
  catch {
    try {
      const good = await checked(await download(path), file);
      await cache.put(key(path), good.clone());
      return good;
    } catch { return missing(); }
  }
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const relative = url.pathname.slice(scope.pathname.length);
  // Keep diagnostics with special COOP/COEP query headers on the existing network route.
  const navigation = request.mode === "navigate" && entries.has(relative || "index.html") && !url.searchParams.has("isolated");
  if (!navigation && (!assetPath(relative) || url.search || entries.has(relative))) return;
  const path = relative || "index.html";
  event.respondWith((async () => {
    const state = await readIndex().catch(() => null);
    if (state && navigation) {
      for (const version of [state.active, state.previous]) {
        const release = state.releases[version];
        if (!release) continue;
        const loaded = await savedAsset(release, path);
        if (!loaded?.ok) continue;
        const nextId = event.resultingClientId;
        if (nextId) await exclusive(async () => {
          const latest = await readIndex();
          if (Object.keys(latest.pins).length >= limit.pins && !latest.pins[nextId]) await prune(latest);
          if (Object.keys(latest.pins).length >= limit.pins && !latest.pins[nextId]) throw problem("versions");
          if (!latest.releases[version]) throw problem("versions");
          latest.pins[nextId] = version;
          await writeIndex(latest);
        });
        return loaded;
      }
    } else if (state) {
      const pinned = state.pins[event.clientId];
      const versions = pinned && state.releases[pinned] ? [pinned] :
        [state.active, state.previous, ...Object.values(state.pins)];
      for (const version of new Set(versions)) {
        if (!state.releases[version]) continue;
        const loaded = await savedAsset(state.releases[version], path);
        if (loaded) return loaded;
      }
    }
    // Legacy project links are interpreted by the page, but their query is stripped before the host request.
    if (navigation && url.searchParams.has("project")) {
      url.searchParams.delete("project");
      return fetch(new Request(url, { credentials: "omit", referrerPolicy: "no-referrer" }));
    }
    return fetch(request);
  })().catch(missing));
});
