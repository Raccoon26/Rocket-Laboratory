import spec from "../spec/science-v1.json";
import { ENVIRONMENT_OUTPUT_BYTES, validEnvironmentRequest, validEnvironmentSample } from "./environment";
import type { EnvironmentRequest, EnvironmentSample } from "./environment";
import { INPUT_REPLY_BYTES, validInputCommand, validInputReply, validInputSnapshot } from "./inputs";
import type { InputCommand, InputReply, InputSnapshot } from "./inputs";
import { scienceStateContract } from "./science";
import type { Fault, ScienceState } from "./science";

export const CPU_VERSION = 2;
export const MAX_BATCH_ROWS = 65_536;
export const MAX_EDUCATION_BYTES = 4096;
export const MAX_OBSERVED_ATTEMPTS = 1000;
export const CPU_FIXTURES = {
  exponential: 0, oscillator: 1, "ramp-event": 2, "constant-force": 3, "linear-damping": 4,
  "free-rotor": 5, "gravity-pair": 6, "circular-orbit": 7, "elliptic-orbit": 8,
} as const;
const states = ["UNINITIALIZED", "INITIALIZING", "READY", "RUNNING", "PAUSED", "COMPLETED", "CANCELLED", "FAILED", "DISPOSED"] as const;
export type CpuState = (typeof states)[number];
export type TerminalState = "COMPLETED" | "CANCELLED" | "FAILED";

export interface Envelope {
  protocolVersion: typeof CPU_VERSION;
  runId: string;
  commandId: string;
  seq: number;
}

export interface RunConfig {
  fixture: keyof typeof CPU_FIXTURES;
  method: "fixed" | "adaptive";
  end: number;
  step: number;
  min: number;
  max: number;
  absolute: number;
  relative: number;
  attempts: number;
  rhs: number;
  input?: InputSnapshot;
}

export interface Capabilities {
  engine: string;
  scalar: boolean;
  simdSupported: boolean;
  simdValidated: boolean;
  simdEnabled: boolean;
  isolated: boolean;
  sharedBuffer: boolean;
  wasmSharedMemory: boolean;
  wasmThreads: false;
  initialization: {
    workerStartedAt: number;
    fetchMs: number;
    instantiateMs: number;
    simdTrial: { scalarMs: number; simdMs: number; iterations: number } | null;
  };
}

export interface Snapshot {
  science: ScienceState;
  education?: EducationSnapshot;
  values: readonly [number, number];
  attempts: number;
  accepted: number;
  rejected: number;
  rhs: number;
  eventEvaluations: number;
  maxAcceptedError: number | null;
  lastError: { components: readonly [number, number]; scaled: number } | null;
  eventId: number | null;
  interpolated: boolean;
}

export interface EducationSnapshot {
  modelId: string;
  modelVersion: number;
  companion: ScienceState | null;
  componentErrors: readonly number[] | null;
  workMs: number;
  wireBytes: number;
  memoryBytes: number;
}

export interface CpuFault {
  kind: string;
  fault: Fault;
}

export interface Terminal {
  state: TerminalState;
  last: Snapshot | null;
  error: CpuFault | null;
  forced: boolean;
}

export type CommandBody =
  | { kind: "init"; simd: boolean }
  | { kind: "run"; config: RunConfig; observe?: true }
  | { kind: "environment"; query: EnvironmentRequest }
  | { kind: "input"; query: InputCommand }
  | { kind: "pause" | "resume" | "poll" | "checkpoint" | "cancel" | "close" }
  | { kind: "batch"; input: ArrayBuffer; mode: "scalar" | "auto" };
export type ResponseBody =
  | { kind: "ack"; state: CpuState; capabilities: Capabilities | null }
  | { kind: "snapshot"; state: CpuState; last: Snapshot | null }
  | { kind: "report"; result: Terminal }
  | { kind: "batch"; output: ArrayBuffer; mode: "scalar" | "simd"; copyMs: number; computeMs: number; memoryBytes: number }
  | { kind: "environment"; value: EnvironmentSample; computeMs: number; wireBytes: number; memoryBytes: number }
  | { kind: "input"; value: InputReply; computeMs: number; wireBytes: number; memoryBytes: number }
  | { kind: "rejected"; error: CpuFault };
export type CpuCommand = Envelope & { body: CommandBody };
export type CpuResponse = Envelope & { body: ResponseBody };

export function cpuFault(kind: string, code: Fault["code"], field: string): CpuFault {
  return { kind, fault: { code, field } };
}

function shape(v: unknown, ...keys: string[]): v is Record<string, unknown> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  // Structured clone produces data objects. Require an exact set of own enumerable fields.
  const actual = Object.keys(v);
  return actual.length === keys.length && keys.every((key) => Object.hasOwn(v, key));
}

const finite = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const count = (x: unknown, max = spec.limits.maxSequence): x is number =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= 0 && x <= max;
const numberPair = (x: unknown): boolean => Array.isArray(x) && x.length === 2 && finite(x[0]) && finite(x[1]);
const text = (v: unknown, length: number): v is string =>
  typeof v === "string" && v.length > 0 && v.length <= length && !/[^\x20-\x7e]/.test(v);
const cpuState = (v: unknown): boolean => typeof v === "string" && (states as readonly string[]).includes(v);
const isBuffer = (b: unknown, stride: number): b is ArrayBuffer =>
  b instanceof ArrayBuffer && b.byteLength >= stride && b.byteLength <= MAX_BATCH_ROWS * stride && b.byteLength % stride === 0;

export function validConfig(c: unknown): c is RunConfig {
  const keys = ["fixture", "method", "end", "step", "min", "max", "absolute", "relative", "attempts", "rhs"];
  if (!shape(c, ...keys) && !(shape(c, ...keys, "input") && validInputSnapshot(c.input))) return false;
  return typeof c.fixture === "string" && Object.hasOwn(CPU_FIXTURES, c.fixture)
    && finite(c.end) && c.end >= 0 && c.end <= 64
    && finite(c.step) && c.step > 0 && finite(c.min) && finite(c.max) && finite(c.absolute) && finite(c.relative)
    && count(c.attempts, 1_000_000) && c.attempts > 0 && count(c.rhs, 16_000_000) && c.rhs > 0
    && (c.method === "fixed" || (c.method === "adaptive" && c.min > 0 && c.min <= c.step
      && c.step <= c.max && c.absolute > 0 && c.relative >= 0 && c.relative <= 1));
}

function envelope(v: unknown): v is Envelope & { body: unknown } {
  return shape(v, "protocolVersion", "runId", "commandId", "seq", "body")
    && v.protocolVersion === CPU_VERSION
    && typeof v.runId === "string" && v.runId.length <= spec.limits.idLength
    && /^[A-Za-z0-9]/.test(v.runId) && !/[^A-Za-z0-9._:-]/.test(v.runId)
    && typeof v.commandId === "string" && /^c[1-9][0-9]{0,15}$/.test(v.commandId)
    && !/[^c0-9]/.test(v.commandId) && count(v.seq) && v.seq > 0;
}

export function cpuCommand(v: unknown): CpuCommand | null {
  if (!envelope(v) || v.commandId !== "c" + v.seq) return null;
  const b = v.body;
  if (shape(b, "kind", "simd") && b.kind === "init" && typeof b.simd === "boolean") return v as CpuCommand;
  if (shape(b, "kind", "config") && b.kind === "run" && validConfig(b.config)) return v as CpuCommand;
  if (shape(b, "kind", "config", "observe") && b.kind === "run" && b.observe === true && validConfig(b.config)
    && b.config.input && b.config.fixture === b.config.input.profile && b.config.attempts <= MAX_OBSERVED_ATTEMPTS) return v as CpuCommand;
  if (shape(b, "kind", "query") && b.kind === "environment" && validEnvironmentRequest(b.query)) return v as CpuCommand;
  if (shape(b, "kind", "query") && b.kind === "input" && validInputCommand(b.query)) return v as CpuCommand;
  if (shape(b, "kind", "input", "mode") && b.kind === "batch" && isBuffer(b.input, 16)
    && (b.mode === "scalar" || b.mode === "auto")) return v as CpuCommand;
  return shape(b, "kind") && typeof b.kind === "string"
    && ["pause", "resume", "poll", "checkpoint", "cancel", "close"].includes(b.kind) ? v as CpuCommand : null;
}

export function validFault(v: unknown): v is CpuFault {
  if (!shape(v, "kind", "fault") || !text(v.kind, 64)) return false;
  const f = v.fault;
  return (shape(f, "code") || (shape(f, "code", "field") && text(f.field, 64)))
    && typeof f.code === "string" && spec.types.ErrorCode.enum.includes(f.code);
}

function snapshot(v: unknown, runId: string): boolean {
  if (v === null) return true;
  const keys = ["science", "values", "attempts", "accepted", "rejected", "rhs", "eventEvaluations", "maxAcceptedError",
    "lastError", "eventId", "interpolated"];
  const isEducation = shape(v, ...keys, "education");
  if (!isEducation && !shape(v, ...keys)) return false;
  const parsed = scienceStateContract.parse(v.science);
  const e = v.lastError;
  return parsed.ok && parsed.value.runId === runId && numberPair(v.values)
    && count(v.attempts, 1_000_000) && count(v.accepted, v.attempts) && count(v.rejected, v.attempts)
    && v.accepted + v.rejected <= v.attempts && parsed.value.seq === v.accepted
    && count(v.rhs, 16_000_000) && count(v.eventEvaluations, 200_000)
    && (v.maxAcceptedError === null || (finite(v.maxAcceptedError) && v.maxAcceptedError >= 0 && v.maxAcceptedError <= 1))
    && (e === null || (shape(e, "components", "scaled") && numberPair(e.components) && finite(e.scaled) && e.scaled >= 0))
    && (v.eventId === null || count(v.eventId, 2 ** 32 - 1)) && typeof v.interpolated === "boolean"
    && (!isEducation || (v.eventId === null && v.interpolated === false
      && education(v.education, parsed.value, e === null)));
}

const duration = (x: unknown): boolean => finite(x) && x >= 0;

function education(v: unknown, primary: ScienceState, noErrorEstimate: boolean): boolean {
  if (!shape(v, "modelId", "modelVersion", "companion", "componentErrors", "workMs", "wireBytes", "memoryBytes")
    || v.modelVersion !== 1 || !duration(v.workMs)
    || !count(v.wireBytes, MAX_EDUCATION_BYTES) || v.wireBytes === 0
    || !count(v.memoryBytes, 16 * 1024 * 1024) || v.memoryBytes === 0) return false;
  const pair = v.modelId === "education.two-body-gravity" || v.modelId === "education.kepler-orbit";
  if (!pair && v.modelId !== "education.particle" && v.modelId !== "education.free-rotor") return false;
  const matchesModel = (state: ScienceState) => {
    const extension = state.extensions?.[0];
    return state.verification === "LIMITED" && state.extensions?.length === 1
      && extension !== undefined && extension.modelId === v.modelId
      && extension.entries.some(entry => entry.key === "modelVersion" && entry.value === v.modelVersion);
  };
  if (!matchesModel(primary) || primary.bodyId === undefined || primary.time.outputSeq !== primary.seq
    || primary.time.scale !== "simulation" || (v.modelId === "education.free-rotor") !== Boolean(primary.rotation)) return false;
  if (noErrorEstimate ? v.componentErrors !== null : (
    !Array.isArray(v.componentErrors) || v.componentErrors.length !== (pair ? 12 : 7) || !Array.from(v.componentErrors).every(duration)
  )) return false;
  if (!pair) return v.companion === null;
  const companion = scienceStateContract.parse(v.companion);
  const time = primary.time;
  const range = time.validSeconds;
  return companion.ok && matchesModel(companion.value) && companion.value.bodyId !== undefined && !companion.value.rotation
    && companion.value.bodyId !== primary.bodyId && companion.value.stateId !== primary.stateId
    && companion.value.runId === primary.runId && companion.value.seq === primary.seq
    && companion.value.frameId === primary.frameId
    && companion.value.time.epochId === time.epochId && companion.value.time.seconds === time.seconds
    && companion.value.time.scale === time.scale && companion.value.time.outputSeq === time.outputSeq
    && companion.value.time.eventSeq === time.eventSeq && companion.value.time.validSeconds.min === range.min
    && companion.value.time.validSeconds.max === range.max && companion.value.time.validSeconds.minInclusive === range.minInclusive
    && companion.value.time.validSeconds.maxInclusive === range.maxInclusive;
}

function capabilities(v: unknown): boolean {
  if (v === null) return true;
  if (!(shape(v, "engine", "scalar", "simdSupported", "simdValidated", "simdEnabled",
    "isolated", "sharedBuffer", "wasmSharedMemory", "wasmThreads", "initialization") && text(v.engine, 32)
    && typeof v.scalar === "boolean" && typeof v.simdSupported === "boolean" && typeof v.simdValidated === "boolean"
    && typeof v.simdEnabled === "boolean" && typeof v.isolated === "boolean" && typeof v.sharedBuffer === "boolean"
    && typeof v.wasmSharedMemory === "boolean" && v.wasmThreads === false)) return false;
  const init = v.initialization;
  if (!shape(init, "workerStartedAt", "fetchMs", "instantiateMs", "simdTrial")) return false;
  const trial = init.simdTrial;
  return duration(init.workerStartedAt) && duration(init.fetchMs) && duration(init.instantiateMs)
    && (trial === null || (shape(trial, "scalarMs", "simdMs", "iterations")
      && duration(trial.scalarMs) && duration(trial.simdMs) && count(trial.iterations, 1000) && trial.iterations > 0))
    && (!v.simdEnabled || (v.simdSupported && v.simdValidated && trial !== null));
}

export function cpuResponse(v: unknown): CpuResponse | null {
  if (!envelope(v)) return null;
  const b = v.body;
  if (shape(b, "kind", "state", "capabilities") && b.kind === "ack" && cpuState(b.state) && capabilities(b.capabilities)) return v as CpuResponse;
  if (shape(b, "kind", "state", "last") && b.kind === "snapshot" && cpuState(b.state) && snapshot(b.last, v.runId)) return v as CpuResponse;
  if (shape(b, "kind", "output", "mode", "copyMs", "computeMs", "memoryBytes") && b.kind === "batch" && isBuffer(b.output, 8)
    && (b.mode === "scalar" || b.mode === "simd") && finite(b.copyMs) && b.copyMs >= 0
    && finite(b.computeMs) && b.computeMs >= 0 && count(b.memoryBytes, 16 * 1024 * 1024)) return v as CpuResponse;
  if (shape(b, "kind", "value", "computeMs", "wireBytes", "memoryBytes") && b.kind === "environment"
    && duration(b.computeMs) && count(b.wireBytes, ENVIRONMENT_OUTPUT_BYTES) && b.wireBytes > 0
    && count(b.memoryBytes, 16 * 1024 * 1024) && b.memoryBytes > 0 && validEnvironmentSample(b.value)) return v as CpuResponse;
  if (shape(b, "kind", "value", "computeMs", "wireBytes", "memoryBytes") && b.kind === "input"
    && duration(b.computeMs) && count(b.wireBytes, INPUT_REPLY_BYTES) && b.wireBytes > 0
    && count(b.memoryBytes, 16 * 1024 * 1024) && b.memoryBytes > 0 && validInputReply(b.value)) return v as CpuResponse;
  if (shape(b, "kind", "error") && b.kind === "rejected" && validFault(b.error)) return v as CpuResponse;
  if (shape(b, "kind", "result") && b.kind === "report") {
    const t = b.result;
    if (shape(t, "state", "last", "error", "forced") && (t.state === "FAILED" || t.state === "COMPLETED" || t.state === "CANCELLED")
      && snapshot(t.last, v.runId) && (t.state === "FAILED" ? validFault(t.error) : t.error === null)
      && (t.state !== "COMPLETED" || t.last !== null) && t.forced === false) return v as CpuResponse;
  }
  return null;
}
