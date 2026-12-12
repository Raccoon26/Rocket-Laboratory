import { cameraLimits, validateCamera } from "./camera";
import type { CameraIntent, CameraPreset } from "./camera";
import { CPU_VERSION, cpuResponse, validConfig } from "./cpu";
import type { Snapshot, Terminal } from "./cpu";
import { decodeEngineEducation, emptyEngineEducation } from "./engine-education";
import type { EngineEducation } from "./engine-education";
import { decodeScienceLinks, emptyScienceLinks } from "./science-link";
import type { LinkedRun, ScienceLinks } from "./science-link";
import { approvedPhysicsProfile, sameExperimentInput } from "./science-link";
import { isExperimentProfile } from "./input-profiles";
import type { RenderSettings } from "./render";
import { decodeSpaceport } from "./spaceport";
import type { SpaceportDesign } from "./spaceport";
import { acceptSample, telemetryLimits } from "./telemetry";
import type { AnalysisRun } from "./telemetry";
import { decodeVehicle, vehicleDataValidation } from "./vehicle";
import type { VehicleDesign, VehicleResult } from "./vehicle";
import { emptyVehicleHistory, readVehicleHistory, validateLinkedRun } from "./vehicle-history";
import type { VehicleHistory } from "./vehicle-history";
import { vehicleFixture } from "./vehicle-fixtures";

export const storageLimits = { project: 8 * 1024 * 1024, file: 9 * 1024 * 1024, flight: 2 * 1024 * 1024,
  chunk: 1024 * 1024, total: 64 * 1024 * 1024, projects: 24, metadata: 4096, image: 384 * 1024, imageInput: 2 * 1024 * 1024,
  images: 8, imagePixels: 1024 * 1024, imageSide: 2048, depth: 40, items: 8192 } as const;
export interface ProjectRocket { readonly design: VehicleDesign; readonly education: EngineEducation; readonly science: ScienceLinks }
export interface ProjectCamera { readonly intents: readonly CameraIntent[]; readonly presets: readonly CameraPreset[]; readonly count: number }
export interface ProjectImage { readonly id: string; readonly sha256: string; readonly png: string; readonly width: number; readonly height: number }
export interface ProjectMeta { readonly id: string; readonly name: string; readonly createdAt: number; readonly updatedAt: number; readonly revision: number }
export interface ProjectData {
  readonly rockets: readonly ProjectRocket[];
  readonly activeVehicle: string;
  readonly port: SpaceportDesign | null;
  readonly history: VehicleHistory;
  readonly records: readonly LinkedRun[];
  readonly analysis: readonly AnalysisRun[];
  readonly cameras: Readonly<Partial<Record<"launch" | "science", ProjectCamera>>>;
  readonly views: Readonly<Partial<Record<"assembly" | "launch" | "science", RenderSettings>>>;
  readonly assets: readonly ProjectImage[];
}
export interface Project { readonly version: 2; readonly meta: ProjectMeta; readonly data: ProjectData }
const { checked, fail, record, list, integer, label, id, oneOf, freeze, checkUniqueMembers } = vehicleDataValidation;
const encoder = new TextEncoder();
export const wireBytes = (value: string) => encoder.encode(value);
export async function sha256(value: Uint8Array<ArrayBuffer> | string) {
  const digest = await crypto.subtle.digest("SHA-256", typeof value === "string" ? encoder.encode(value) : value);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}
export const digestPattern = /^[0-9a-f]{64}$/u;
const time = (value: unknown, path: string) => integer(value, 0, 8_640_000_000_000_000, path);
const unique = (values: readonly string[], path: string) => { if (new Set(values).size !== values.length) fail("duplicate", path); };
const valueOf = <T>(outcome: VehicleResult<T>) => outcome.ok ? outcome.value : fail(outcome.issue.code, outcome.issue.path);

export function defaultProjectData(design = vehicleFixture("single")): ProjectData {
  return { rockets: [{ design, education: emptyEngineEducation(design), science: emptyScienceLinks(design) }],
    activeVehicle: design.designId, port: null, history: emptyVehicleHistory(), records: [], analysis: [], cameras: {}, views: {}, assets: [] };
}
export function newProject(name: string, data: ProjectData, now = Date.now()): Project {
  return { version: 2, meta: { id: crypto.randomUUID(), name, revision: 1, createdAt: now, updatedAt: now }, data };
}

function finiteTree(value: unknown, depth = 0): void {
  if (depth > storageLimits.depth) fail("limit", "file.depth");
  if (typeof value === "number" && !Number.isFinite(value)) fail("numeric", "file.value");
  if (typeof value !== "object" || value === null) return;
  if (Array.isArray(value) && value.length > storageLimits.items) fail("limit", "file.array");
  for (const [key, item] of Object.entries(value)) {
    if (["__proto__", "constructor", "prototype"].includes(key)) fail("shape", "file.member");
    finiteTree(item, depth + 1);
  }
}

function parse(wire: string, cap: number): unknown {
  if (typeof wire !== "string" || wire.length > cap || wireBytes(wire).length > cap) return fail("limit", "file.bytes");
  let value: unknown;
  try { value = JSON.parse(wire); } catch { return fail("invalidJson", "file"); }
  finiteTree(value);
  checkUniqueMembers(wire);
  return value;
}

export function readAnalysis(value: unknown): AnalysisRun {
  const path = "analysis";
  const raw = record(value, path, ["version", "source", "id", "runId", "engine", "createdAt", "vehicle", "input", "config",
    "samples", "last", "terminal", "interrupted", "limited", "bytes"]);
  if (raw.version !== 1 || raw.source !== "education-worker") return fail("version", path);
  id(raw.id, path + ".id");
  if (raw.runId !== null) id(raw.runId, path + ".runId");
  if (raw.engine !== null) label(raw.engine, 32, path + ".engine");
  if (raw.createdAt !== null) time(raw.createdAt, path + ".date");
  if (raw.vehicle !== null) {
    const ref = record(raw.vehicle, path + ".vehicle", ["designId", "visualRevision"]);
    id(ref.designId, path + ".vehicle.id");
    integer(ref.visualRevision, 1, 0xffff_ffff, path + ".vehicle.revision");
  }
  const run = value as AnalysisRun;
  valueOf(approvedPhysicsProfile({ snapshot: run.input, verification: "LIMITED", warnings: ["LIMITED_SCOPE"] }));
  if (!isExperimentProfile(run.input.profile) || (raw.config !== null && (!validConfig(raw.config) ||
    raw.config.fixture !== run.input.profile || (raw.config.input && !sameExperimentInput(raw.config.input, run.input))))) {
    return fail("shape", path + ".config");
  }
  if (typeof raw.interrupted !== "boolean" || typeof raw.limited !== "boolean") return fail("shape", path + ".status");
  const samples = list(raw.samples, telemetryLimits.samples, path + ".samples") as Snapshot[];
  if (samples.length && run.last === null) return fail("shape", path + ".last");
  const validSnapshot = (sample: Snapshot | null) => cpuResponse({ protocolVersion: CPU_VERSION, runId: run.runId ?? run.id,
    seq: 1, commandId: "c1", body: { kind: "snapshot", state: "RUNNING", last: sample } });
  let validated: AnalysisRun = { ...run, terminal: null, interrupted: false, limited: false, samples: [], last: null, bytes: telemetryLimits.metadataBytes };
  for (const item of samples) {
    const next = acceptSample(validated, item, telemetryLimits.bytes - validated.bytes);
    if (next.samples.length !== validated.samples.length + 1) return fail("shape", path + ".sample");
    validated = next;
  }
  if (run.last !== null) {
    if (!validSnapshot(run.last) || run.last.education?.modelId !== run.input.modelId ||
      run.last.education.modelVersion !== run.input.modelVersion) return fail("shape", path + ".last");
    if (validated.last && JSON.stringify(run.last) !== JSON.stringify(validated.last) &&
      acceptSample(validated, run.last, 0, false) === validated) return fail("shape", path + ".last");
  }
  if (run.terminal !== null) {
    const terminal = record(run.terminal, path + ".terminal", ["state", "last", "error", "forced"]) as unknown as Terminal;
    if (typeof terminal.forced !== "boolean" || (terminal.forced && terminal.state === "COMPLETED") || run.interrupted ||
      !cpuResponse({ protocolVersion: CPU_VERSION, runId: run.runId ?? run.id, seq: 1, commandId: "c1",
        body: { kind: "report", result: { ...terminal, forced: false } } }) ||
      (terminal.last && (JSON.stringify(terminal.last.science) !== JSON.stringify(run.last?.science) ||
        JSON.stringify(terminal.last.education?.companion) !== JSON.stringify(run.last?.education?.companion)))) {
      return fail("shape", path + ".terminal");
    }
  }
  if (run.bytes !== (run.config === null && !samples.length ? 0 : validated.bytes)) return fail("shape", path + ".bytes");
  return run;
}

export function pngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 33 || bytes[0] !== 137 || String.fromCharCode(...bytes.subarray(1, 8)) !== "PNG\r\n\x1A\n") return null;
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  if (data.getUint32(8) !== 13 || data.getUint32(12) !== 0x49484452) return null;
  return { width: data.getUint32(16), height: data.getUint32(20) };
}
export function validPixels(width: number, height: number) {
  return Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0 &&
    width <= storageLimits.imageSide && height <= storageLimits.imageSide && width * height <= storageLimits.imagePixels;
}
export const imageBytes = (image: ProjectImage) => Uint8Array.from(atob(image.png), value => value.charCodeAt(0));
function readImage(value: unknown): ProjectImage {
  const row = record(value, "asset", ["id", "sha256", "png", "width", "height"]);
  if (typeof row.sha256 !== "string" || !digestPattern.test(row.sha256) || row.id !== "local-" + row.sha256.slice(0, 48) ||
    typeof row.png !== "string" || row.png.length > Math.ceil(storageLimits.image / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/u.test(row.png)) {
    return fail("asset", "asset");
  }
  const image = row as unknown as ProjectImage;
  let bytes: Uint8Array;
  try { bytes = imageBytes(image); } catch { return fail("asset", "asset.png"); }
  const dims = pngDimensions(bytes);
  if (!dims || bytes.length > storageLimits.image || dims.width !== image.width || dims.height !== image.height ||
    !validPixels(dims.width, dims.height)) return fail("asset", "asset.pixels");
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  let ends = false, hasData = false, cursor = 8;
  while (cursor + 12 <= bytes.length) {
    const length = data.getUint32(cursor);
    const chunk = String.fromCharCode(...bytes.subarray(cursor + 4, cursor + 8));
    if (length > bytes.length - cursor - 12 || !["IHDR", "IDAT", "IEND", "sRGB", "gAMA", "cHRM", "pHYs", "PLTE", "tRNS"].includes(chunk) ||
      (chunk === "IHDR" && cursor !== 8)) return fail("asset", "asset.chunk");
    cursor += length + 12;
    if (chunk === "IDAT") hasData = true;
    if (chunk === "IEND") { ends = length === 0 && cursor === bytes.length; break; }
  }
  if (!hasData || !ends) return fail("asset", "asset.chunk");
  return image;
}

function readCamera(value: unknown): ProjectCamera {
  const path = "camera";
  const row = record(value, path, ["intents", "presets", "count"]);
  const intents = list(row.intents, cameraLimits.views, path).map(item => valueOf(validateCamera(item)));
  const presets = list(row.presets, cameraLimits.presets, path).map(item => {
    const { name, intent } = record(item, path, ["name", "intent"]);
    label(name, cameraLimits.name, path);
    return { name: name as string, intent: valueOf(validateCamera(intent)) };
  });
  unique(intents.map(item => item.id), path);
  unique(presets.map(item => item.intent.id), path);
  integer(row.count, 1, cameraLimits.views, path);
  if (intents.length !== cameraLimits.views || wireBytes(JSON.stringify(presets)).length > cameraLimits.presetBytes) return fail("limit", path);
  return { intents, presets, count: row.count as number };
}
function readView(value: unknown): RenderSettings {
  const row = record(value, "view", ["view", "quality", "theme", "hiddenLayers"]);
  oneOf(row.view, ["side", "front", "top"] as const, "view.direction");
  oneOf(row.quality, ["low", "standard", "high"] as const, "view.quality");
  oneOf(row.theme, ["dark", "light"] as const, "view.theme");
  unique(list(row.hiddenLayers, 9, "view.layers").map(item => oneOf(item,
    ["background", "grid", "environment", "objects", "axes", "scale", "labels", "selection", "diagnostics"] as const, "view.layers")), "view.layers");
  return value as RenderSettings;
}
function targetIsKnown(data: ProjectData, target: NonNullable<CameraIntent["target"]>) {
  const rockets = [...data.rockets.map(item => item.design), ...data.history.exteriors];
  const facilities = (data.port ? [data.port, ...data.history.facilities] : data.history.facilities);
  switch (target.kind) {
    case "body": return true; // Body targets may come from an experiment selected later.
    case "vehicle": return rockets.some(item => item.designId === target.id);
    case "part": return rockets.some(item => item.visual.parts.some(part => part.id === target.id));
    case "facility": return facilities.some(item => item.facilities.some(facility => facility.id === target.id));
  }
}
export function captureProjectData(data: ProjectData): ProjectData {
  const cameras = { ...data.cameras };
  for (const mode of ["launch", "science"] as const) {
    const camera = cameras[mode];
    if (!camera) continue;
    const keep = (intent: CameraIntent) => intent.target && !targetIsKnown(data, intent.target) ? { ...intent, target: null } : intent;
    cameras[mode] = { ...camera, intents: camera.intents.map(keep), presets: camera.presets.map(item => ({ ...item, intent: keep(item.intent) })) };
  }
  return { ...data, cameras };
}
const rocketPath = "project.rockets";
export function readProject(raw: unknown): VehicleResult<Project> {
  return checked(() => {
    const top = record(raw, "project", ["version", "meta", "data"]);
    if (top.version !== 2) return fail("version", "project");
    const meta = record(top.meta, "project.meta", ["id", "name", "createdAt", "updatedAt", "revision"]);
    id(meta.id, "project.id");
    const projectId = meta.id as string;
    if (!/^[a-zA-Z0-9-]{1,64}$/u.test(projectId)) return fail("identifier", "project.id");
    label(meta.name, 80, "project.name");
    time(meta.createdAt, "project.createdAt");
    const createdAt = meta.createdAt as number;
    integer(meta.updatedAt, createdAt, 8_640_000_000_000_000, "project.updatedAt");
    integer(meta.revision, 1, 0xffff_ffff, "project.revision");
    const data = record(top.data, "project.data", ["rockets", "activeVehicle", "port", "history", "records", "analysis", "cameras", "views", "assets"]);
    const rockets = list(data.rockets, 8, rocketPath).map(item => {
      const row = record(item, rocketPath, ["design", "education", "science"]);
      const design = valueOf(decodeVehicle(JSON.stringify(row.design)));
      const education = valueOf(decodeEngineEducation(JSON.stringify(row.education), design));
      valueOf(decodeScienceLinks(JSON.stringify(row.science), design, education));
      return design;
    });
    unique(rockets.map(item => item.designId), rocketPath);
    if (!rockets.some(item => item.designId === data.activeVehicle)) return fail("identifier", "project.active");
    if (data.port !== null) valueOf(decodeSpaceport(JSON.stringify(data.port)));
    const history = valueOf(readVehicleHistory(data.history));
    const links = list(data.records, 16, "project.records").map(item => valueOf(validateLinkedRun(item)));
    unique(links.map(item => item.id), "project.records");
    const analysis = list(data.analysis, telemetryLimits.runs, "project.analysis").map(readAnalysis);
    unique(analysis.map(item => item.id), "project.analysis.id");
    unique(analysis.flatMap(item => item.runId === null ? [] : [item.runId]), "project.analysis.runId");
    if (analysis.reduce((total, item) => total + item.bytes, 0) > telemetryLimits.bytes) return fail("limit", "project.analysis");
    const cameras = record(data.cameras, "project.cameras", [], ["launch", "science"]);
    for (const page of Object.values(cameras)) readCamera(page);
    const views = record(data.views, "project.views", [], ["assembly", "launch", "science"]);
    for (const page of Object.values(views)) readView(page);
    const images = list(data.assets, storageLimits.images, "project.assets").map(readImage);
    unique(images.map(item => item.id), "project.assets");
    for (const design of [...rockets, ...history.exteriors]) {
      for (const asset of design.visual.assets) if (asset.catalogKey.startsWith("local-") &&
        (asset.kind !== "logo" || !images.some(item => item.id === asset.catalogKey))) return fail("asset", "project.logo");
    }
    for (const view of Object.values(cameras).map(readCamera)) {
      for (const { target } of [...view.intents, ...view.presets.map(item => item.intent)]) {
        if (target && !targetIsKnown((raw as Project).data, target)) return fail("identifier", "project.camera.target");
      }
    }
    return freeze(raw as Project);
  });
}

export function readStoredProject(wire: string): VehicleResult<Project> {
  return checked(() => valueOf(readProject(parse(wire, storageLimits.project))));
}

type Format = "rlproject" | "rlflight";
type ExportDocument = { format: Format; version: number; entries: Record<string, { bytes: number; sha256: string; value: unknown }> };
async function exportDocument(format: Format, version: number, sections: Record<string, unknown>) {
  const entries: ExportDocument["entries"] = {};
  for (const [name, value] of Object.entries(sections)) {
    const wire = JSON.stringify(value);
    entries[name] = { bytes: wireBytes(wire).length, sha256: await sha256(wire), value };
  }
  const wire = JSON.stringify({ format, version, entries } satisfies ExportDocument);
  if (wireBytes(wire).length > (format === "rlproject" ? storageLimits.file : storageLimits.flight)) throw new RangeError("file.bytes");
  return wire;
}
export const exportProject = (project: Project) => exportDocument("rlproject", 2, { meta: project.meta, ...captureProjectData(project.data) });
export const exportFlight = (run: AnalysisRun) => exportDocument("rlflight", 1, { run });
async function importEntries(wire: string, format: Format) {
  const envelope = valueOf(checked(() => {
    const row = record(parse(wire, format === "rlproject" ? storageLimits.file : storageLimits.flight), "file", ["format", "version", "entries"]);
    if (row.format !== format) return fail("shape", "file.format");
    if (row.version !== 1 && (format !== "rlproject" || row.version !== 2)) return fail("version", "file.version");
    const fields = format === "rlflight" ? ["run"] : row.version === 1 ? ["meta", "vehicle"] :
      ["meta", "rockets", "activeVehicle", "port", "history", "records", "analysis", "cameras", "views", "assets"];
    const entries = record(row.entries, "file.entries", fields);
    return { version: row.version, entries: Object.entries(entries).map(([key, entry]) =>
      [key, record(entry, "file.entry", ["bytes", "sha256", "value"])] as const) };
  }));
  const entries: Record<string, unknown> = {};
  for (const [key, entry] of envelope.entries) {
    const raw = JSON.stringify(entry.value);
    if (wireBytes(raw).length !== entry.bytes || await sha256(raw) !== entry.sha256) throw new Error("integrity");
    entries[key] = entry.value;
  }
  return { version: envelope.version, entries };
}

export async function importProject(wire: string): Promise<Project> {
  const { version, entries } = await importEntries(wire, "rlproject");
  const { meta, ...data } = entries;
  const candidate = version === 1 ? defaultProjectData(valueOf(decodeVehicle(JSON.stringify(data.vehicle)))) : data;
  const project = valueOf(readProject({ version: 2, meta, data: candidate }));
  for (const asset of project.data.assets) if (await sha256(imageBytes(asset)) !== asset.sha256) throw new Error("integrity");
  return project;
}
export async function importFlight(wire: string): Promise<AnalysisRun> {
  const { entries } = await importEntries(wire, "rlflight");
  return valueOf(checked(() => freeze(readAnalysis(entries.run))));
}
