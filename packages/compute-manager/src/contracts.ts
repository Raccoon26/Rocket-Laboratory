import { inGpuDomain, maxCpuMagnitude, maxRows, squaredNorm } from "@rocket-laboratory/contracts/synthetic";
import type { ErrorSummary } from "@rocket-laboratory/contracts/synthetic";

export const protocolVersion = 1;
export const modes = ["auto", "cpu", "gpu-priority", "hybrid"] as const;
export type ComputeMode = (typeof modes)[number];
export type Precision = "f64" | "f32";
export type CpuPath = "scalar" | "simd" | "pool";
export type Path = CpuPath | "gpu";
export type Priority = "normal" | "high";
export type Scope = "product" | "diagnostic";
export const engineVersions: Readonly<Record<Path, string>> = {
  scalar: "dev04-wasm-f64-v1",
  simd: "dev04-wasm-f64-v1",
  pool: "dev04-wasm-f64-v1",
  gpu: "dev04d-webgpu-f32-v2",
};
export const accuracyId = "squared-norm-2-reference-v1";

export type TaskRequest = {
  protocolVersion: 1;
  runId: string;
  taskId: string;
  kind: "synthetic-batch";
  kernel: typeof squaredNorm;
  kernelVersion: 1;
  inputSchemaVersion: 1;
  inputId: string;
  input: Float64Array<ArrayBuffer>;
  accuracyId: typeof accuracyId;
  precision: Precision;
  priority: Priority;
  timeoutMs: number;
  allowCpuFallback: boolean;
};

export type ResourceProfile = {
  rows: number;
  bytes: number;
  minNonzeroMagnitude: number;
  maxMagnitude: number;
  containsZero: boolean;
  gpuDomain: boolean;
};

export type TaskMetadata = Readonly<Omit<TaskRequest, "input"> & { resources: Readonly<ResourceProfile> }>;

export type GPUDeviceBinding = Readonly<{ key: string; epoch: number; generation: number }>;

export type Timing = {
  initializationMs: number;
  transferMs: number;
  executionMs: number;
};

export type CpuExecution = {
  path: CpuPath;
  values: Float64Array<ArrayBufferLike>;
  timing: Timing;
  observedBytes: number;
};

export type GpuExecution = {
  values: Float32Array<ArrayBufferLike>;
  binding: GPUDeviceBinding;
  timing: Timing;
  observedBytes: number;
};

export interface CpuExecutor {
  execute(path: CpuPath, input: Float64Array<ArrayBuffer>, signal: AbortSignal): Promise<CpuExecution>;
  close(): Promise<void>;
}

export interface GpuExecutor {
  prepare(signal: AbortSignal): Promise<{ binding: GPUDeviceBinding; initializationMs: number }>;
  execute(binding: GPUDeviceBinding, input: Float64Array<ArrayBuffer>, signal: AbortSignal): Promise<GpuExecution>;
  close(): Promise<void>;
}

export type ErrorCode = "INVALID_REQUEST" | "WRONG_RUN" | "DUPLICATE_TASK" | "RUN_LIMIT" | "BACKPRESSURE" | "CLOSED"
  | "CPU_UNAVAILABLE" | "CPU_FAILURE" | "GPU_UNAVAILABLE" | "GPU_INIT" | "GPU_LOST" | "GPU_ALLOCATION" | "GPU_KERNEL"
  | "GPU_TIMEOUT" | "GPU_GENERATION" | "GPU_RESOURCE" | "ACCURACY" | "CANCELLED" | "TIMED_OUT";
export class ExecutionError extends Error {
  constructor(readonly code: ErrorCode) { super(code); }
}

export type TaskState = "QUEUED" | "RUNNING_CPU" | "RUNNING_GPU" | "VALIDATING" | "FALLBACK"
  | "COMPLETED" | "FAILED" | "CANCELLED" | "TIMED_OUT";
export type FinalState = Extract<TaskState, "COMPLETED" | "FAILED" | "CANCELLED" | "TIMED_OUT">;
export type DecisionReason = "CPU_MODE" | "F64_REQUIRED" | "GPU_UNAVAILABLE" | "GPU_RANGE" | "NO_GPU_QUALIFICATION"
  | "GPU_GENERATION" | "NO_GPU_ADVANTAGE" | "GPU_BUSY" | "GPU_BUDGET" | "QUALIFIED_GPU" | "FALLBACK_CPU";
export type Diagnostics = Readonly<{
  mode: ComputeMode;
  runId: string;
  taskId: string;
  acceptedSequence: number;
  resultSequence: number;
  state: FinalState;
  transitions: readonly TaskState[];
  reason: DecisionReason | null;
  requestedPath: Path | null;
  attemptedPaths: readonly Path[];
  actualPath: Path | null;
  evidenceId: string | null;
  queueMs: number;
  policyMs: number;
  inputValidationMs: number;
  inputSnapshotMs: number;
  verificationMs: number;
  totalMs: number;
  timing: Readonly<Timing>;
  fallback: ErrorCode | null;
  ownedInputBytes: number;
  peakReservedBytes: number;
  observedExecutorBytes: number | null;
  accuracy: "exact-f64" | Readonly<ErrorSummary> | null;
}>;

export type Completion =
  | { state: "COMPLETED"; values: Float64Array<ArrayBufferLike> | Float32Array<ArrayBufferLike>; diagnostics: Diagnostics }
  | { state: Exclude<FinalState, "COMPLETED">; code: ErrorCode; diagnostics: Diagnostics };

export type Submission = { accepted: true; sequence: number; result: Promise<Completion> }
  | { accepted: false; code: ErrorCode };

export type Capabilities = Readonly<{
  environmentKey: string;
  qualificationSession?: string;
  lowSpec?: boolean;
  cpu: boolean;
  gpuApi: boolean;
  simdCandidate: boolean;
  poolCandidate: boolean;
  gpuStatus: "unprobed" | "ready" | "unavailable" | "lost" | "rejected";
  gpuDevice: GPUDeviceBinding | null;
}>;

const idPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
export function validId(value: unknown): value is string {
  return typeof value === "string" && idPattern.test(value);
}

export function validateRequest(request: TaskRequest): TaskMetadata | null {
  if (!request || request.protocolVersion !== protocolVersion || request.kind !== "synthetic-batch"
    || request.kernel !== squaredNorm || request.kernelVersion !== 1 || request.inputSchemaVersion !== 1
    || request.accuracyId !== accuracyId || !validId(request.runId) || !validId(request.taskId) || !validId(request.inputId)
    || (request.precision !== "f32" && request.precision !== "f64") || (request.priority !== "normal" && request.priority !== "high")
    || !Number.isSafeInteger(request.timeoutMs) || request.timeoutMs < 1 || request.timeoutMs > 60_000
    || typeof request.allowCpuFallback !== "boolean") return null;
  const input = request.input;
  if (!(input instanceof Float64Array) || !(input.buffer instanceof ArrayBuffer) || input.byteOffset !== 0
    || input.byteLength !== input.buffer.byteLength) return null;
  const rows = input.length / 2;
  if (!Number.isInteger(rows) || rows < 1 || rows > maxRows) return null;

  let min = Infinity;
  let max = 0;
  let containsZero = false;
  let gpuDomain = true;
  for (const value of input) {
    const magnitude = Math.abs(value);
    if (!Number.isFinite(magnitude) || magnitude > maxCpuMagnitude) return null;
    max = Math.max(max, magnitude);
    if (magnitude) min = Math.min(min, magnitude);
    else containsZero = true;
    if (gpuDomain && !inGpuDomain(value)) gpuDomain = false;
  }
  // Enumerate the accepted fields. Extra caller properties never enter the run.
  return Object.freeze({
    protocolVersion, runId: request.runId, taskId: request.taskId, kind: request.kind, kernel: squaredNorm,
    kernelVersion: 1, inputSchemaVersion: 1, inputId: request.inputId, accuracyId, precision: request.precision,
    priority: request.priority, timeoutMs: request.timeoutMs, allowCpuFallback: request.allowCpuFallback,
    resources: Object.freeze({ rows, bytes: input.byteLength, minNonzeroMagnitude: min === Infinity ? 0 : min,
      maxMagnitude: max, containsZero, gpuDomain }),
  });
}
