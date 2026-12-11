import { maxRows, squaredNorm } from "@rocket-laboratory/contracts/synthetic";
import type { ComputeError, GpuComputeWorker, ReadyComputation } from "@rocket-laboratory/compute-gpu/compute";
import type { CpuPool, CpuWorker } from "@rocket-laboratory/sim-worker/cpu";
import { accuracyId, engineVersions, ExecutionError } from "./contracts";
import type { ComputeMode, CpuExecutor, CpuPath, ErrorCode, GPUDeviceBinding, GpuExecutor } from "./contracts";
import { ComputeManager } from "./manager";
import { EligibilityRegistry, sameBinding } from "./policy";
import type { Eligibility } from "./policy";

type CpuActor = { kind: "scalar" | "simd"; worker: CpuWorker } | { kind: "pool"; worker: CpuPool };

class BrowserCpu implements CpuExecutor {
  #actor: CpuActor | null = null;
  #closed = false;

  async execute(path: CpuPath, input: Float64Array<ArrayBuffer>, signal: AbortSignal) {
    signal.throwIfAborted();
    const initStart = performance.now();
    let actor = this.#actor;
    if (actor?.kind !== path) {
      this.#release();
      const { CpuWorker, CpuPool } = await import("@rocket-laboratory/sim-worker/cpu");
      signal.throwIfAborted();
      if (this.#closed) throw new ExecutionError("CLOSED");
      actor = path === "pool" ? { kind: "pool", worker: new CpuPool() } : { kind: path, worker: new CpuWorker() };
      this.#actor = actor;
    }
    const current = actor;
    const stop = () => { if (this.#actor === current) this.#release(); };
    signal.addEventListener("abort", stop, { once: true });
    try {
      if (current.kind === "pool") {
        if (!current.worker.size) await current.worker.initialize(false);
        signal.throwIfAborted();
        const initializationMs = performance.now() - initStart;
        const start = performance.now();
        const result = await current.worker.batch(input.slice(), "scalar", "auto");
        const wall = performance.now() - start;
        return { path: result.workers === 2 ? "pool" as const : "scalar" as const,
          values: result.values, observedBytes: result.memoryBytes,
          timing: { initializationMs, transferMs: Math.max(result.copyMs, wall - result.computeMs), executionMs: result.computeMs } };
      }
      if (current.worker.state !== "READY") await current.worker.initialize(path === "simd");
      signal.throwIfAborted();
      const initializationMs = performance.now() - initStart;
      const start = performance.now();
      const result = await current.worker.batch(input.slice(), path === "simd" ? "auto" : "scalar");
      const wall = performance.now() - start;
      return { path: result.mode, values: result.values, observedBytes: result.memoryBytes,
        timing: { initializationMs, transferMs: Math.max(result.copyMs, wall - result.computeMs), executionMs: result.computeMs } };
    } catch (error) {
      stop();
      throw error;
    } finally {
      signal.removeEventListener("abort", stop);
    }
  }

  async close(): Promise<void> {
    this.#closed = true;
    this.#release();
  }

  #release(): void {
    const actor = this.#actor;
    this.#actor = null;
    if (actor?.kind === "pool") actor.worker.dispose();
    else actor?.worker.terminate();
  }
}

const gpuErrors: Partial<Record<ComputeError["code"], ErrorCode>> = {
  GPU_UNAVAILABLE: "GPU_UNAVAILABLE", GPU_INITIALIZATION: "GPU_INIT", DEVICE_LOST: "GPU_LOST",
  ALLOCATION: "GPU_ALLOCATION", DEVICE_LIMIT: "GPU_RESOURCE", GPU_RANGE: "GPU_RESOURCE", TIMEOUT: "GPU_TIMEOUT",
  REFERENCE_MISMATCH: "ACCURACY", CANCELLED: "CANCELLED",
};

function gpuError(error: unknown): ExecutionError {
  if (error instanceof ExecutionError) return error;
  const native = error as ComputeError | null;
  return new ExecutionError(native?.name === "Error" && Object.hasOwn(gpuErrors, native.code)
    ? gpuErrors[native.code]! : "GPU_KERNEL");
}

function identify(report: ReadyComputation): GPUDeviceBinding {
  const adapter = report.adapter;
  return { key: JSON.stringify([adapter?.vendor ?? null, adapter?.architecture ?? null, adapter?.fallback ?? null]),
    epoch: report.epoch, generation: report.generation };
}

class BrowserGpu implements GpuExecutor {
  #worker: GpuComputeWorker | null = null;
  #prepared: ReadyComputation | null = null;
  #closed = false;

  async prepare(signal: AbortSignal) {
    const start = performance.now();
    try {
      signal.throwIfAborted();
      if (this.#closed) throw new ExecutionError("CLOSED");
      // The Worker checks the expected generation again before executing.
      if (this.#prepared) return { binding: identify(this.#prepared), initializationMs: 0 };
      if (!this.#worker) {
        const { GpuComputeWorker } = await import("@rocket-laboratory/compute-gpu/compute");
        signal.throwIfAborted();
        if (this.#closed) throw new ExecutionError("CLOSED");
        this.#worker = new GpuComputeWorker();
      }
      const report = await this.#worker.prepare({ signal });
      signal.throwIfAborted();
      if (this.#closed) throw new ExecutionError("CLOSED");
      this.#prepared = report;
      return { binding: identify(report), initializationMs: performance.now() - start };
    } catch (error) {
      this.#prepared = null;
      throw gpuError(error);
    }
  }

  async execute(binding: GPUDeviceBinding, input: Float64Array<ArrayBuffer>, signal: AbortSignal) {
    if (!this.#prepared || !this.#worker || !sameBinding(binding, identify(this.#prepared))) {
      throw new ExecutionError("GPU_GENERATION");
    }
    try {
      const result = await this.#worker.run(input, { prepared: this.#prepared, signal });
      const announced = identify({ ...this.#prepared, generation: result.generation, adapter: result.adapter });
      const { writeBuffer, readCopy, workerTotal, initialize } = result.timings;
      return { binding: announced, values: result.values, observedBytes: result.gpuBytes,
        timing: { initializationMs: initialize, transferMs: result.boundaryMs + writeBuffer + readCopy,
          executionMs: Math.max(0, workerTotal - initialize - writeBuffer - readCopy) } };
    } catch (error) {
      this.#prepared = null;
      throw gpuError(error);
    }
  }

  async close(): Promise<void> {
    this.#closed = true;
    this.#prepared = null;
    const worker = this.#worker;
    this.#worker = null;
    await worker?.dispose();
  }
}

type Options = { runId: string; mode?: ComputeMode; lowSpec?: boolean; diagnostic?: "intel-fixture" };

function diagnosticEligibility(environmentKey: string): Eligibility {
  return {
    id: "diag-intel-squared-norm-2", environmentKey, path: "gpu", engineVersion: engineVersions.gpu,
    approval: "diagnostic", state: "approved", kernel: squaredNorm, kernelVersion: 1, inputSchemaVersion: 1,
    precision: "f32", range: { minRows: 1, maxRows, minNonzeroMagnitude: 2 ** -60, maxMagnitude: 2 ** 60, allowZero: true },
    accuracy: { id: accuracyId, passed: true, evidence: "DEV-04B checked synthetic squared norms on this Intel cohort" },
    binding: { key: JSON.stringify(["intel", "gen-12lp", false]), epoch: 1, generation: 1 },
    // DEV-04B measured neither an automatic win nor a representative cold penalty.
    // Leave this fixture out of Auto performance selection.
  };
}

export function createBrowserComputeManager({ runId, mode = "auto", lowSpec, diagnostic }: Options) {
  const cpu = typeof Worker === "function" && typeof WebAssembly === "object";
  const cores = navigator.hardwareConcurrency || 1;
  const isolated = globalThis.crossOriginIsolated === true;
  const environmentKey = JSON.stringify([navigator.userAgent.slice(0, 384), cores, isolated]);
  const experiment = diagnostic === "intel-fixture";
  return new ComputeManager({ runId, mode, scope: experiment ? "diagnostic" : "product",
    lowSpec: lowSpec ?? cores < 4, cpu: new BrowserCpu(), gpu: () => new BrowserGpu(),
    capabilities: { environmentKey, cpu, simdCandidate: cpu, poolCandidate: cpu && isolated && cores >= 3,
      gpuApi: cpu && globalThis.isSecureContext && typeof navigator.gpu?.requestAdapter === "function" },
    eligibility: new EligibilityRegistry(experiment ? [diagnosticEligibility(environmentKey)] : []),
  });
}
