import { digestPattern, readStoredProject, sha256, storageLimits, wireBytes } from "@rocket-laboratory/contracts/project";
import type { Project, ProjectMeta } from "@rocket-laboratory/contracts/project";

const dbName = "rocket-laboratory-projects";
const rootName = "rl-project-chunks-v1";
const lockName = dbName + "-writer";
const writerVersion = 1;
const stores = ["projects", "chunks", "pending"];
const fileName = (index: number) => "chunk-" + index;
const key = (generation: string, index: number) => generation + "/" + index;

interface Chunk { readonly bytes: number; readonly sha256: string }
interface Generation {
  readonly version: 1;
  readonly id: string;
  readonly backend: "indexeddb" | "opfs";
  readonly bytes: number;
  readonly hash: string;
  readonly fingerprint: string;
  readonly chunks: readonly Chunk[];
}
export interface ProjectEntry {
  readonly version: 1;
  readonly id: string;
  readonly meta: ProjectMeta;
  readonly current: Generation;
  readonly previous: Generation | null;
}
export interface OpenedProject { project: Project; entry: ProjectEntry; recovered: boolean }
type StorageIssue = "conflict" | "quota" | "unsupported" | "integrity" | "missing" | "cancelled" | "invalid";
export class ProjectStorageError extends Error {
  constructor(readonly code: StorageIssue, options?: ErrorOptions) { super(code, options); }
}
const fail = (code: StorageIssue): never => { throw new ProjectStorageError(code); };

function request<T>(value: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    value.onsuccess = () => resolve(value.result);
    value.onerror = () => reject(value.error);
  });
}
let database: Promise<IDBDatabase> | null = null;
function connect() {
  if (!database) database = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined" || !globalThis.crypto?.subtle) { reject(new ProjectStorageError("unsupported")); return; }
    const open = indexedDB.open(dbName, writerVersion);
    let blocked = false;
    open.onblocked = () => { blocked = true; reject(new ProjectStorageError("unsupported")); };
    open.onerror = () => reject(new ProjectStorageError("unsupported", { cause: open.error }));
    open.onupgradeneeded = () => {
      open.result.createObjectStore("projects", { keyPath: "id" });
      open.result.createObjectStore("chunks");
      open.result.createObjectStore("pending");
    };
    open.onsuccess = () => {
      const db = open.result;
      if (blocked) { db.close(); return; }
      db.onversionchange = () => { db.close(); database = null; };
      db.onclose = () => { database = null; };
      resolve(db);
    };
  }).catch(error => { database = null; throw error; });
  return database;
}

async function transact<T>(names: string[], mode: IDBTransactionMode, operation: (tx: IDBTransaction) => Promise<T>): Promise<T> {
  const db = await connect();
  let tx: IDBTransaction;
  try { tx = db.transaction(names, mode, mode === "readwrite" ? { durability: "strict" } : {}); }
  catch (error) {
    if (!(error instanceof TypeError)) throw error;
    tx = db.transaction(names, mode);
  }
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new DOMException("Aborted", "AbortError"));
  });
  // Observe abort immediately, including failures before the last request resolves.
  void done.catch(() => {});
  try {
    const result = await operation(tx);
    await done;
    return result;
  } catch (error) {
    try { tx.abort(); } catch { /* The transaction has already closed. */ }
    await done.catch(() => {});
    throw error;
  }
}

function serialize<T>(work: () => Promise<T>) {
  return navigator.locks?.request ? navigator.locks.request(lockName, work) : work();
}
function notify(id: string) {
  if (typeof BroadcastChannel !== "undefined") {
    try {
      const channel = new BroadcastChannel(dbName);
      channel.postMessage(id);
      channel.close();
    } catch { /* Readers also check for updates when focus returns. */ }
  }
}
export function projectNotifications(callback: () => void) {
  let channel: BroadcastChannel | undefined;
  try { if (typeof BroadcastChannel !== "undefined") channel = new BroadcastChannel(dbName); } catch { /* focus fallback */ }
  channel?.addEventListener("message", callback);
  window.addEventListener("focus", callback);
  return () => { channel?.close(); window.removeEventListener("focus", callback); };
}

export async function listProjects() {
  return transact(["projects"], "readonly", tx => request<ProjectEntry[]>(tx.objectStore("projects").getAll()));
}
export async function storageInfo() {
  try { return await navigator.storage?.estimate?.() ?? null; } catch { return null; }
}
export async function requestPersistence() {
  try { return await navigator.storage?.persist?.() ?? false; } catch { return false; }
}

async function opfsRoot(create = false) {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(rootName, { create });
}
async function removeFiles(generation: string) {
  // Only generated UUID directories in this feature's namespace may be removed.
  if (!/^[0-9a-f-]{36}$/u.test(generation)) return;
  try { await (await opfsRoot()).removeEntry(generation, { recursive: true }); }
  catch (error) { if (!(error instanceof DOMException && error.name === "NotFoundError")) throw error; }
}
async function sweepPending() {
  if (!navigator.locks?.request) return;
  const keys = await transact(["pending"], "readonly", tx => request(tx.objectStore("pending").getAllKeys()));
  for (const pending of keys) {
    if (typeof pending !== "string" || !/^[0-9a-f-]{36}$/u.test(pending)) continue;
    try {
      await removeFiles(pending);
      await transact(["pending"], "readwrite", tx => request(tx.objectStore("pending").delete(pending)));
    } catch { /* A later write can retry a denied cleanup. */ }
  }
}
async function stageFiles(generation: string, buffers: readonly Uint8Array<ArrayBuffer>[], signal?: AbortSignal) {
  await transact(["pending"], "readwrite", tx => request(tx.objectStore("pending").put(true, generation)));
  const directory = await (await opfsRoot(true)).getDirectoryHandle(generation, { create: true });
  for (const [index, buffer] of buffers.entries()) {
    signal?.throwIfAborted();
    const file = await directory.getFileHandle(fileName(index), { create: true });
    const writer = await file.createWritable();
    try { await writer.write(buffer); signal?.throwIfAborted(); await writer.close(); }
    catch (error) { await writer.abort().catch(() => {}); throw error; }
    const saved = new Uint8Array(await (await file.getFile()).arrayBuffer());
    if (saved.byteLength !== buffer.byteLength || await sha256(saved) !== await sha256(buffer)) fail("integrity");
  }
}
function discard(tx: IDBTransaction, generation: Generation | null) {
  if (!generation) return;
  if (generation.backend === "opfs") tx.objectStore("pending").put(true, generation.id);
  else for (let i = 0; i < generation.chunks.length; i++) tx.objectStore("chunks").delete(key(generation.id, i));
}

function storageError(error: unknown): never {
  if (error instanceof ProjectStorageError) throw error;
  const name = error instanceof DOMException ? error.name : "";
  if (name === "QuotaExceededError") return fail("quota");
  if (name === "AbortError") return fail("cancelled");
  throw error;
}

export async function saveProject(candidate: Project, expected: string | null, recovering = false, signal?: AbortSignal): Promise<ProjectEntry> {
  try {
    return await serialize(async () => {
      signal?.throwIfAborted();
      await sweepPending();
      const previous = await transact(["projects"], "readonly", tx => request<ProjectEntry | undefined>(tx.objectStore("projects").get(candidate.meta.id)));
      const wire = JSON.stringify(candidate);
      const bytes = wireBytes(wire);
      if (bytes.length > storageLimits.project) fail("quota");
      const validated = readStoredProject(wire);
      if (!validated.ok) throw new ProjectStorageError("invalid", { cause: validated.issue });
      const fingerprint = await sha256(JSON.stringify([candidate.meta.name, candidate.data]));
      if (previous && !recovering && previous.current.fingerprint === fingerprint) return previous;
      if ((previous?.current.id ?? null) !== expected || candidate.meta.revision !== (previous ? previous.meta.revision + 1 : 1)) fail("conflict");
      const estimate = await storageInfo();
      if (estimate?.quota !== undefined && estimate.usage !== undefined && estimate.quota - estimate.usage < bytes.length) fail("quota");
      const id = crypto.randomUUID();
      const buffers: Uint8Array<ArrayBuffer>[] = [];
      for (let offset = 0; offset < bytes.length; offset += storageLimits.chunk) buffers.push(bytes.slice(offset, offset + storageLimits.chunk));
      const chunks = await Promise.all(buffers.map(async value => ({ bytes: value.byteLength, sha256: await sha256(value) })));
      let backend: Generation["backend"] = "indexeddb";
      if (bytes.length >= storageLimits.chunk && typeof navigator.locks?.request === "function" &&
        typeof navigator.storage?.getDirectory === "function") {
        try { await stageFiles(id, buffers, signal); backend = "opfs"; }
        catch { await sweepPending(); signal?.throwIfAborted(); }
      }
      try {
        signal?.throwIfAborted();
        const current: Generation = { version: 1, id, backend, bytes: bytes.length, hash: await sha256(bytes), fingerprint, chunks };
        signal?.throwIfAborted();
        const entry = await transact(stores, "readwrite", async tx => {
          const abort = () => { try { tx.abort(); } catch { /* Already completed. */ } };
          signal?.addEventListener("abort", abort, { once: true });
          tx.addEventListener("complete", () => signal?.removeEventListener("abort", abort), { once: true });
          tx.addEventListener("abort", () => signal?.removeEventListener("abort", abort), { once: true });
          const projectStore = tx.objectStore("projects");
          const rows = await request<ProjectEntry[]>(projectStore.getAll());
          const old = rows.find(item => item.id === candidate.meta.id);
          if (old && !recovering && old.current.fingerprint === fingerprint) return old;
          if ((old?.current.id ?? null) !== expected) return fail("conflict");
          if (rows.length >= storageLimits.projects && !old) return fail("quota");
          const retained = (recovering ? old?.previous : old?.current) ?? null;
          const used = rows.filter(item => item !== old).reduce((total, item) => total + item.current.bytes + (item.previous?.bytes ?? 0), 0);
          if (used + current.bytes + (retained?.bytes ?? 0) > storageLimits.total) return fail("quota");
          const entry: ProjectEntry = { version: 1, id: candidate.meta.id, meta: candidate.meta, current, previous: retained };
          if (backend === "indexeddb") {
            const chunks = tx.objectStore("chunks");
            buffers.forEach((buffer, index) => { chunks.put(buffer, key(id, index)); });
          }
          discard(tx, (recovering ? old?.current : old?.previous) ?? null);
          if (backend === "opfs") tx.objectStore("pending").delete(id);
          await request(projectStore.put(entry));
          return entry;
        });
        notify(candidate.meta.id);
        return entry;
      } finally { await sweepPending().catch(() => {}); }
    });
  } catch (error) { return storageError(error); }
}

async function materialize(entry: ProjectEntry, generation: Generation, supplied: (Uint8Array<ArrayBuffer> | undefined)[] | null) {
  if (generation.version !== 1 || !/^[0-9a-f-]{36}$/u.test(generation.id) || !digestPattern.test(generation.hash) ||
    !["indexeddb", "opfs"].includes(generation.backend) || !Number.isSafeInteger(generation.bytes) ||
    generation.bytes < 1 || generation.bytes > storageLimits.project ||
    generation.chunks.length !== Math.ceil(generation.bytes / storageLimits.chunk)) return fail("integrity");
  const directory = generation.backend === "opfs" ? await (await opfsRoot()).getDirectoryHandle(generation.id) : null;
  const content = new Uint8Array(generation.bytes);
  let offset = 0;
  for (const [index, descriptor] of generation.chunks.entries()) {
    const file = directory ? await (await directory.getFileHandle(fileName(index))).getFile() : null;
    if (file && file.size !== descriptor.bytes) return fail("integrity");
    const chunk = file ? new Uint8Array(await file.arrayBuffer()) : supplied?.[index];
    if (!(chunk instanceof Uint8Array) || chunk.byteLength !== descriptor.bytes || offset + chunk.byteLength > content.length ||
      chunk.byteLength > storageLimits.chunk || await sha256(chunk) !== descriptor.sha256) return fail("integrity");
    content.set(chunk, offset);
    offset += chunk.byteLength;
  }
  if (offset !== content.length || await sha256(content) !== generation.hash) return fail("integrity");
  const result = readStoredProject(new TextDecoder("utf-8", { fatal: true }).decode(content));
  if (!result.ok || result.value.meta.id !== entry.id) return fail("integrity");
  if (generation.id === entry.current.id && result.value.meta.revision !== entry.meta.revision) return fail("integrity");
  return result.value;
}

function loadPointer(id: string, fallback = false, expected?: string) {
  return transact(["projects", "chunks"], "readonly", async tx => {
      const entry = await request<ProjectEntry | undefined>(tx.objectStore("projects").get(id));
      if (!entry) return fail("missing");
      if (expected && entry.current.id !== expected) return fail("conflict");
      const generation = fallback ? entry.previous : entry.current;
      if (!generation) return fail("integrity");
      const chunks = tx.objectStore("chunks");
      const buffers = generation.backend === "indexeddb" ? await Promise.all(generation.chunks
        .slice(0, storageLimits.project / storageLimits.chunk)
        .map((_, i) => request<Uint8Array<ArrayBuffer> | undefined>(chunks.get(key(generation.id, i))))) : null;
      return { entry, generation, buffers };
  });
}

export async function openProject(id: string): Promise<OpenedProject> {
  return serialize(async () => {
    await sweepPending().catch(() => {});
    const stored = await loadPointer(id);
    try { return { project: await materialize(stored.entry, stored.generation, stored.buffers), entry: stored.entry, recovered: false }; }
    catch (error) {
      if (!stored.entry.previous) throw new ProjectStorageError("integrity", { cause: error });
      const prior = await loadPointer(id, true, stored.entry.current.id);
      try { return { project: await materialize(prior.entry, prior.generation, prior.buffers), entry: prior.entry, recovered: true }; }
      catch (cause) { throw new ProjectStorageError("integrity", { cause }); }
    }
  });
}

export async function readProjectPreview(id: string, generationId: string) {
  const stored = await loadPointer(id, false, generationId);
  return materialize(stored.entry, stored.generation, stored.buffers);
}

export async function deleteProject(entry: ProjectEntry) {
  return serialize(async () => {
    await transact(stores, "readwrite", async tx => {
      const store = tx.objectStore("projects");
      const current = await request<ProjectEntry | undefined>(store.get(entry.id));
      if (current?.current.id !== entry.current.id) return fail("conflict");
      discard(tx, current.current);
      discard(tx, current.previous);
      await request(store.delete(entry.id));
    });
    await sweepPending();
    notify(entry.id);
  });
}
