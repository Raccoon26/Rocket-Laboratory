import engineUrl from "./generated/engine.wasm?url&no-inline";
import simdUrl from "./generated/kernel-simd.wasm?url&no-inline";
import { CPU_FIXTURES, cpuFault, MAX_BATCH_ROWS, MAX_EDUCATION_BYTES, validFault } from "@rocket-laboratory/contracts/cpu";
import type { Capabilities, CpuFault, EducationSnapshot, RunConfig, Snapshot } from "@rocket-laboratory/contracts/cpu";
import { ENVIRONMENT_INPUT_BYTES, ENVIRONMENT_OUTPUT_BYTES, validEnvironmentSample } from "@rocket-laboratory/contracts/environment";
import type { EnvironmentRequest, EnvironmentSample } from "@rocket-laboratory/contracts/environment";
import { INPUT_BYTES, INPUT_REPLY_BYTES, validInputReply } from "@rocket-laboratory/contracts/inputs";
import type { InputCommand, InputReply } from "@rocket-laboratory/contracts/inputs";

type Kernel = {
  memory: WebAssembly.Memory;
  kernel_reserve(rows: number): number;
  kernel_norms(rows: number): number;
  kernel_release(): void;
};

type StartSettings = [number, number, number, number, number, number, number, number, number, number];
type Engine = Kernel & {
  engine_abi(): number;
  engine_version_ptr(): number;
  engine_version_len(): number;
  engine_start(...settings: StartSettings): number;
  engine_start_input(length: number, ...settings: StartSettings): number;
  input_request(length: number): number;
  engine_advance(attempts: number): number;
  engine_cancel(): void;
  engine_reset(): void;
  engine_snapshot(): number;
  engine_education_snapshot_ptr(): number;
  engine_education_snapshot_len(): number;
  engine_error_ptr(): number;
  engine_error_len(): number;
  environment_input_ptr(): number;
  environment_query(length: number): number;
  environment_output_len(): number;
  environment_reset(): void;
};

const decoder = new TextDecoder("utf-8", { fatal: true });
const encoder = new TextEncoder();
type WireResult<T> = { ok: true; value: T; computeMs: number; wireBytes: number; memoryBytes: number }
  | { ok: false; error: CpuFault };
type BatchMode = "scalar" | "auto";

async function asset(url: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const address = new URL(url, self.location.href);
  if (address.origin !== self.location.origin) throw new Error("Foreign computation asset.");
  const response = await fetch(address, { signal, redirect: "error", credentials: "same-origin" });
  if (!response.ok) throw new Error("WASM asset unavailable.");
  return response.arrayBuffer();
}

function text(memory: WebAssembly.Memory, address: number, length: number, max = 1024): string {
  if (length > max) throw new Error("Invalid ABI string.");
  return decoder.decode(new Uint8Array(memory.buffer, address, length));
}

function kernelData(core: Kernel, values: Float64Array): Float64Array {
  const rows = values.length / 2;
  const address = core.kernel_reserve(rows);
  if (address === 0) throw new Error("WASM kernel allocation rejected.");
  new Float64Array(core.memory.buffer, address, values.length).set(values);
  return new Float64Array(core.memory.buffer, address + values.byteLength, rows);
}

function measureKernel(core: Kernel, rows: number, iterations: number): number {
  for (let i = 0; i < 16; i++) if (!core.kernel_norms(rows)) throw new Error("SIMD warmup failed.");
  const start = performance.now();
  for (let i = 0; i < iterations; i++) if (!core.kernel_norms(rows)) throw new Error("SIMD calibration failed.");
  return performance.now() - start;
}

function calibrate(scalar: Kernel, simd: Kernel) {
  // Also exercises an odd tail and signed values against independent hand-calculated answers.
  for (const core of [scalar, simd]) {
    const out = kernelData(core, new Float64Array([3, -8, 0, 4, 15, -7]));
    if (!core.kernel_norms(3) || out[0] !== 25 || out[1] !== 289 || out[2] !== 49) {
      throw new Error("SIMD reference mismatch.");
    }
  }
  const rows = MAX_BATCH_ROWS;
  const data = Float64Array.from({ length: rows * 2 }, (_, i) => ((i % 241) - 120) * 0.125);
  const a = kernelData(scalar, data);
  const b = kernelData(simd, data);
  if (!scalar.kernel_norms(rows) || !simd.kernel_norms(rows)
    || !a.every((v, i) => v === b[i])) throw new Error("SIMD parity mismatch.");
  // Counterbalance order to avoid favoring the second warmed module.
  const n = 80;
  const scalarMs = measureKernel(scalar, rows, n);
  const simdMs = measureKernel(simd, rows, n) + measureKernel(simd, rows, n);
  const repeatedScalarMs = scalarMs + measureKernel(scalar, rows, n);
  return { scalarMs: repeatedScalarMs, simdMs, iterations: n * 2 };
}

export class WasmCpu {
  #education = false;
  #workMs = 0;
  #startError: CpuFault | null = null;

  private constructor(
    private readonly core: Engine,
    private readonly simd: Kernel | null,
    readonly capabilities: Capabilities,
  ) {}

  static async create(preferSimd: boolean, signal: AbortSignal): Promise<WasmCpu> {
    const start = performance.now();
    const bytes = await asset(engineUrl, signal);
    const fetched = performance.now();
    const { instance } = await WebAssembly.instantiate(bytes);
    const instantiated = performance.now();
    const core = instance.exports as Engine;
    if (core.engine_abi() !== 1) throw new Error("Unknown CPU ABI.");
    const engine = text(core.memory, core.engine_version_ptr(), core.engine_version_len());

    const isolated = self.crossOriginIsolated === true;
    const sharedBuffer = typeof SharedArrayBuffer === "function";
    let wasmSharedMemory = false;
    if (isolated && sharedBuffer) {
      try { wasmSharedMemory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true }).buffer instanceof SharedArrayBuffer; }
      catch { /* Capability probe. A private-memory instance remains authoritative. */ }
    }
    let simdSupported = false;
    let simdValidated = false;
    let simdEnabled = false;
    let accelerated: Kernel | null = null;
    let simdTrial: Capabilities["initialization"]["simdTrial"] = null;
    if (preferSimd) {
      try {
        const bytes = await asset(simdUrl, signal);
        simdSupported = WebAssembly.validate(bytes);
        if (simdSupported) {
          accelerated = (await WebAssembly.instantiate(bytes)).instance.exports as Kernel;
          simdTrial = calibrate(core, accelerated);
          simdEnabled = simdTrial.scalarMs >= 4 && simdTrial.simdMs <= simdTrial.scalarMs * 0.85;
          simdValidated = true;
        }
      } catch {
        if (signal.aborted) throw signal.reason;
      } finally {
        core.kernel_release();
        accelerated?.kernel_release();
      }
    }
    return new WasmCpu(core, simdEnabled ? accelerated : null, {
      engine, scalar: true, simdSupported, simdValidated, simdEnabled, isolated, sharedBuffer, wasmSharedMemory, wasmThreads: false,
      initialization: { workerStartedAt: performance.timeOrigin + start,
        fetchMs: fetched - start, instantiateMs: instantiated - fetched, simdTrial },
    });
  }

  start(config: RunConfig): boolean {
    const fixture = CPU_FIXTURES[config.fixture];
    this.#startError = null;
    const args: StartSettings = [fixture, config.method === "fixed" ? 0 : 1,
      config.end, config.step, config.min, config.max, config.absolute, config.relative, config.attempts, config.rhs];
    let started: boolean;
    if (config.input) {
      const length = this.#write(config.input, INPUT_BYTES);
      if (!length) {
        this.#startError = cpuFault("InvalidInitialState", "LIMIT_EXCEEDED", "inputs.bytes");
        return false;
      }
      started = this.core.engine_start_input(length, ...args) === 1;
      if (!started) this.core.environment_reset();
    } else {
      started = this.core.engine_start(...args) === 1;
    }
    if (started) {
      this.#education = fixture >= CPU_FIXTURES["constant-force"];
      this.#workMs = 0;
    }
    return started;
  }

  advance(): void {
    const start = this.#education ? performance.now() : 0;
    if (this.core.engine_advance(32) !== 1) throw new Error("WASM slice failed.");
    if (this.#education) this.#workMs += performance.now() - start;
  }

  cancel(): void { this.core.engine_cancel(); }

  read(runId: string): { status: number; last: Snapshot | null } {
    const pointer = this.core.engine_snapshot();
    if (!pointer) return { status: 0, last: null };
    // A fresh view is required after every ABI call that may grow memory.
    const data = new Float64Array(this.core.memory.buffer, pointer, 17);
    const at = (i: number): number => data[i]!;
    const status = at(0);
    if (!at(1)) return { status, last: null };
    const seconds = at(2);
    const accepted = at(7);
    const eventId = at(15) < 0 ? null : at(15);
    const reading: { status: number; last: Snapshot } = {
      status,
      last: {
        science: {
          version: 1, stateId: "step-" + accepted, runId, seq: accepted, frameId: "synthetic-axes",
          time: {
            version: 1, epochId: "synthetic-origin", scale: "simulation", seconds,
            validSeconds: { min: 0, max: 64, minInclusive: true, maxInclusive: true },
            outputSeq: accepted, eventSeq: eventId === null ? 0 : 1,
          },
          position: [at(3), 0, 0], velocity: [at(5), 0, 0],
          units: { position: "m", velocity: "m/s" }, verification: "UNVERIFIED",
        },
        values: [at(3), at(4)],
        attempts: at(6), accepted, rejected: at(8), rhs: at(9), eventEvaluations: at(10),
        maxAcceptedError: at(11) < 0 ? null : at(11),
        lastError: at(14) < 0 ? null : { components: [at(12), at(13)], scaled: at(14) },
        eventId, interpolated: at(16) === 1,
      },
    };
    if (this.#education) {
      const address = this.core.engine_education_snapshot_ptr();
      const wireBytes = this.core.engine_education_snapshot_len();
      if (!address || !wireBytes) throw new Error("Missing education sample.");
      // Rust validates science-v1 before serialization. The host validates the complete response again.
      const { primary, companion, modelId, modelVersion, componentErrors } = JSON.parse(
        text(this.core.memory, address, wireBytes, MAX_EDUCATION_BYTES),
      ) as Pick<EducationSnapshot, "companion" | "modelId" | "modelVersion" | "componentErrors"> & { primary: Snapshot["science"] };
      reading.last.science = { ...primary, runId };
      reading.last.education = { companion: companion && { ...companion, runId }, modelId, modelVersion, componentErrors,
        wireBytes, workMs: this.#workMs, memoryBytes: this.core.memory.buffer.byteLength };
    }
    return reading;
  }

  error(): CpuFault {
    if (this.#startError) return this.#startError;
    try {
      const data: unknown = JSON.parse(text(this.core.memory, this.core.engine_error_ptr(), this.core.engine_error_len()));
      if (validFault(data)) return data;
    } catch { /* Broken ABI replies have an explicit transport error. */ }
    return cpuFault("WasmFault", "NUMERIC_ERROR", "wasm");
  }

  #write(query: unknown, limit: number): number {
    const input = encoder.encode(JSON.stringify(query));
    if (input.byteLength > limit) return 0;
    const inputPtr = this.core.environment_input_ptr();
    if (!inputPtr) throw new Error("Missing input buffer.");
    new Uint8Array(this.core.memory.buffer, inputPtr, input.length).set(input);
    return input.length;
  }

  queryEnvironment(query: EnvironmentRequest): WireResult<EnvironmentSample> {
    return this.#wire(query, this.core.environment_query, ENVIRONMENT_INPUT_BYTES, ENVIRONMENT_OUTPUT_BYTES,
      validEnvironmentSample, "Environment", "environment");
  }

  queryInputs(query: InputCommand): WireResult<InputReply> {
    return this.#wire(query, this.core.input_request, INPUT_BYTES, INPUT_REPLY_BYTES, validInputReply, "Input", "inputs");
  }

  #wire<T>(query: unknown, execute: (length: number) => number, inputLimit: number, outputLimit: number,
    validate: (value: unknown) => value is T, kind: string, field: string): WireResult<T> {
    try {
      const length = this.#write(query, inputLimit);
      if (!length) {
        return { ok: false, error: cpuFault(kind + "Input", "LIMIT_EXCEEDED", field + ".requestBytes") };
      }
      const start = performance.now();
      const output = execute(length);
      const computeMs = performance.now() - start;
      const wireBytes = this.core.environment_output_len();
      if (!output || !wireBytes) throw new Error("Missing query output.");
      const result: unknown = JSON.parse(text(this.core.memory, output, wireBytes, outputLimit));
      if (typeof result === "object" && result !== null && Object.keys(result).length === 1) {
        if ("Ok" in result && validate(result.Ok)) {
          return { ok: true, value: result.Ok, computeMs, wireBytes, memoryBytes: this.core.memory.buffer.byteLength };
        }
        if ("Err" in result) {
          const error = { kind: kind + "Query", fault: result.Err };
          if (validFault(error)) return { ok: false, error };
        }
      }
    } catch { /* The transport failure does not mutate the integration session. */ }
    return { ok: false, error: cpuFault(kind + "Transport", "NUMERIC_ERROR", field) };
  }

  batch(input: ArrayBuffer, mode: BatchMode) {
    const core = mode === "auto" && input.byteLength >= 16 * 32_768 && this.simd ? this.simd : this.core;
    const selected = core === this.core ? "scalar" : "simd";
    try {
      const start = performance.now();
      const inputView = new Float64Array(input);
      const output = kernelData(core, inputView);
      const dispatched = performance.now();
      if (!core.kernel_norms(output.length)) return null;
      const completed = performance.now();
      // The result is copied once out of WASM, then transferred to the host.
      const owned = output.slice().buffer;
      return { output: owned, mode: selected, copyMs: dispatched - start + performance.now() - completed,
        computeMs: completed - dispatched, memoryBytes: this.core.memory.buffer.byteLength
          + (this.simd?.memory.buffer.byteLength ?? 0) } as const;
    } finally {
      core.kernel_release();
    }
  }

  dispose(): void {
    this.core.engine_reset();
    this.core.environment_reset();
    this.core.kernel_release();
    this.simd?.kernel_release();
  }
}
