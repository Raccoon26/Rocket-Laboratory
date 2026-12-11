import { afterEach, describe, expect, it, vi } from "vitest";
import { maxRows, squaredNorm } from "@rocket-laboratory/contracts/synthetic";
import { accuracyId, engineVersions, ExecutionError } from "./contracts";
import type { Completion, ComputeMode, CpuExecution, CpuExecutor, ErrorCode, GpuExecution, GpuExecutor, Scope, TaskRequest } from "./contracts";
import { ComputeManager } from "./manager";
import { EligibilityRegistry, MiB } from "./policy";
import type { Eligibility } from "./policy";

const input = new Float64Array([3, -8, 0, 4, 15, -7]);
const binding = { key: "intel-test", epoch: 1, generation: 1 };
const timing = { initializationMs: 1, transferMs: 2, executionMs: 4 };
const environmentKey = "mock-browser-v1";

function task(taskId: string, changes: Partial<TaskRequest> = {}): TaskRequest {
  return { protocolVersion: 1, runId: "test-run", taskId, inputId: "test-fixture", accuracyId,
    kind: "synthetic-batch", kernel: squaredNorm, kernelVersion: 1, inputSchemaVersion: 1,
    precision: "f32", priority: "normal", timeoutMs: 10_000, allowCpuFallback: true, input, ...changes };
}

function evidence(changes: Partial<Eligibility> = {}): Eligibility {
  return { id: "gpu-evidence", path: "gpu", kernel: squaredNorm, kernelVersion: 1, inputSchemaVersion: 1,
    approval: "diagnostic", state: "approved", environmentKey, engineVersion: engineVersions.gpu, binding, precision: "f32",
    range: { minRows: 1, maxRows, minNonzeroMagnitude: 2 ** -60, maxMagnitude: 2 ** 60, allowZero: true },
    accuracy: { id: accuracyId, evidence: "mock evidence only", passed: true }, ...changes };
}

function norms(data: Float64Array): Float64Array<ArrayBuffer> {
  const rows = data.length / 2;
  return Float64Array.from({ length: rows }, (_, i) => data[i]! * data[i]! + data[i + rows]! * data[i + rows]!);
}

function controlled<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { resolve, reject, promise };
}

async function drain(): Promise<void> {
  for (let i = 0; i < 12; i++) await Promise.resolve();
}

function harness(mode?: ComputeMode, {
  scope = "diagnostic", records = [evidence()], gpuApi = true, cpuAvailable = true, lowSpec = false,
}: { scope?: Scope; records?: Eligibility[]; gpuApi?: boolean; cpuAvailable?: boolean; lowSpec?: boolean } = {}) {
  const cpu = {
    execute: vi.fn<CpuExecutor["execute"]>(async (path, data) => ({
      path, values: norms(data), timing, observedBytes: MiB,
    })),
    close: vi.fn(async () => {}),
  };
  const gpu = {
    prepare: vi.fn<GpuExecutor["prepare"]>(async () => ({ binding, initializationMs: 2 })),
    execute: vi.fn<GpuExecutor["execute"]>(async (_lease, data) => ({
      binding, values: new Float32Array(norms(data)), timing, observedBytes: data.byteLength,
    })),
    close: vi.fn(async () => {}),
  };
  const loadGpu = vi.fn(() => gpu);
  const manager = new ComputeManager({ runId: "test-run", ...(mode ? { mode } : {}), scope, lowSpec,
    capabilities: { environmentKey, gpuApi, cpu: cpuAvailable, poolCandidate: true, simdCandidate: true },
    eligibility: new EligibilityRegistry(records), cpu, gpu: loadGpu });
  return { manager, cpu, gpu, loadGpu };
}

function submit(manager: ComputeManager, request: TaskRequest): Promise<Completion> {
  const admitted = manager.submit(request);
  if (!admitted.accepted) throw new Error(admitted.code);
  return admitted.result;
}

afterEach(() => vi.useRealTimers());

describe("routing eligibility, precision, and real versus synthetic scope", () => {
  it("defaults to Auto, requires end-to-end evidence and stays lazy", async () => {
    const h = harness();
    await expect(submit(h.manager, task("one"))).resolves.toMatchObject({ state: "COMPLETED",
      diagnostics: { mode: "auto", actualPath: "scalar", reason: "NO_GPU_ADVANTAGE", accuracy: "exact-f64" } });
    expect(h.loadGpu).not.toHaveBeenCalled();
    await h.manager.close();
  });

  it("does not load the GPU in CPU mode even with matching evidence", async () => {
    const h = harness("cpu");
    await expect(submit(h.manager, task("one"))).resolves.toMatchObject({ diagnostics: { actualPath: "scalar", reason: "CPU_MODE" } });
    expect(h.loadGpu).not.toHaveBeenCalled();
    await h.manager.close();
  });

  it.each([
    { scope: "product", records: [evidence()] },
    { scope: "diagnostic", records: [evidence({ state: "rejected" })] },
    { scope: "diagnostic", records: [evidence({ environmentKey: "other-browser" })] },
  ] as const)("keeps unqualified GPU tasks on CPU in GPU Priority", async ({ scope, records }) => {
    const h = harness("gpu-priority", { scope, records: [...records] });
    await expect(submit(h.manager, task("one"))).resolves.toMatchObject({ diagnostics: { actualPath: "scalar", reason: "NO_GPU_QUALIFICATION" } });
    expect(h.loadGpu).not.toHaveBeenCalled();
    await h.manager.close();
  });

  it("includes cold cost and meaningful thresholds in Auto instead of picking a small measured win", async () => {
    const h = harness("auto", { records: [evidence({ performance: {
      basis: "end-to-end", samples: 6, scalarMs: 10, candidateMs: 2, coldExtraMs: 9,
    } })] });
    await expect(submit(h.manager, task("cold"))).resolves.toMatchObject({ diagnostics: { reason: "NO_GPU_ADVANTAGE" } });
    expect(h.loadGpu).not.toHaveBeenCalled();
    await h.manager.close();
  });

  it("can exercise qualified Auto GPU only with an explicit synthetic performance fixture", async () => {
    const approved = evidence({ performance: { basis: "end-to-end", samples: 6, scalarMs: 10, candidateMs: 3, coldExtraMs: 1 } });
    const h = harness("auto", { records: [approved] });
    const outcome = await submit(h.manager, task("one"));
    expect(outcome).toMatchObject({ state: "COMPLETED", diagnostics: { actualPath: "gpu", evidenceId: approved.id } });
    expect(outcome.state === "COMPLETED" && [...outcome.values]).toEqual([25, 289, 49]);
    await h.manager.close();
  });

  it("preserves required f64 and finite GPU-out-of-range values on CPU", async () => {
    const h = harness("gpu-priority");
    await expect(submit(h.manager, task("precise", { precision: "f64" })))
      .resolves.toMatchObject({ diagnostics: { reason: "F64_REQUIRED", actualPath: "scalar" } });
    await expect(submit(h.manager, task("large", { input: new Float64Array([1e40, 0]) })))
      .resolves.toMatchObject({ diagnostics: { reason: "GPU_RANGE", actualPath: "scalar" } });
    expect(h.loadGpu).not.toHaveBeenCalled();
    await h.manager.close();
  });

  it.each(["simd", "pool"] as const)("reuses eligible %s and reports the actual CPU path", async (path) => {
    const optional = evidence({ id: "cpu-evidence", path, precision: "f64", engineVersion: engineVersions[path],
      performance: { basis: "end-to-end", samples: 5, scalarMs: 12, candidateMs: 3, coldExtraMs: 1 } });
    const h = harness("cpu", { records: [optional] });
    await expect(submit(h.manager, task("cpu", { input: new Float64Array(2 * 32_768) })))
      .resolves.toMatchObject({ diagnostics: { actualPath: path, evidenceId: optional.id } });
    await h.manager.close();
  });
});

describe("queue ownership, bounded parallel work and at-most-once commit", () => {
  it("snapshots inputs and rejects duplicate, wrong-run and malformed requests", async () => {
    const h = harness("cpu");
    const caller = input.slice();
    const first = submit(h.manager, task("one", { input: caller }));
    caller.fill(0);
    expect(h.manager.submit(task("one", { input: caller }))).toEqual({ accepted: false, code: "DUPLICATE_TASK" });
    expect(h.manager.submit(task("two", { runId: "another" }))).toEqual({ accepted: false, code: "WRONG_RUN" });
    expect(h.manager.submit(task("two", { input: new Float64Array([NaN, 0]) }))).toEqual({ accepted: false, code: "INVALID_REQUEST" });
    const result = await first;
    expect(result.state === "COMPLETED" && [...result.values]).toEqual([25, 289, 49]);
    expect(h.manager.submit(task("one"))).toEqual({ accepted: false, code: "DUPLICATE_TASK" });
    await h.manager.close();
  });

  it("caps owned queue bytes and releases capacity on queued cancellation", async () => {
    const h = harness("cpu");
    const maximum = new Float64Array(2 * maxRows);
    const jobs = [1, 2, 3, 4].map(i => submit(h.manager, task("j" + i, { input: maximum })));
    expect(h.manager.snapshot()).toMatchObject({ ownedBytes: 4 * MiB, queued: 4 });
    expect(h.manager.submit(task("extra", { input: maximum }))).toEqual({ accepted: false, code: "BACKPRESSURE" });
    expect(h.manager.cancel("j2")).toBe(true);
    jobs.push(submit(h.manager, task("extra", { input: maximum })));
    const outcomes = await Promise.all(jobs);
    expect(outcomes.map(x => x.state)).toEqual(["COMPLETED", "CANCELLED", "COMPLETED", "COMPLETED", "COMPLETED"]);
    await h.manager.close();
    expect(h.manager.snapshot()).toMatchObject({ ownedBytes: 0, activeReservedBytes: 0, queued: 0 });
  });

  it("has a count limit and lets normal work advance after two high-priority jobs", async () => {
    const h = harness("cpu");
    const ids = ["normal1", "high1", "high2", "high3", "normal2", "normal3", "normal4", "normal5"];
    const promises = ids.map(id => submit(h.manager, task(id, { priority: id.startsWith("high") ? "high" : "normal" })));
    expect(h.manager.submit(task("overflow"))).toEqual({ accepted: false, code: "BACKPRESSURE" });
    const finished = (await Promise.all(promises)).sort((a, b) => a.diagnostics.resultSequence - b.diagnostics.resultSequence);
    expect(finished.map(item => item.diagnostics.taskId)).toEqual(["high1", "high2", "normal1", "high3", "normal2", "normal3", "normal4", "normal5"]);
    await h.manager.close();
  });

  it("runs independent Hybrid CPU and GPU lanes and commits in completion order", async () => {
    const h = harness("hybrid");
    const gate = controlled<CpuExecution>();
    h.cpu.execute.mockReturnValueOnce(gate.promise);
    const cpu = submit(h.manager, task("cpu", { precision: "f64" }));
    const gpu = submit(h.manager, task("gpu"));
    const g = await gpu;
    expect(g).toMatchObject({ state: "COMPLETED", diagnostics: { acceptedSequence: 2, resultSequence: 1, actualPath: "gpu" } });
    expect(h.manager.snapshot().cpuTask).toBe("cpu");
    gate.resolve({ path: "scalar", values: norms(input), timing, observedBytes: MiB });
    await expect(cpu).resolves.toMatchObject({ diagnostics: { acceptedSequence: 1, resultSequence: 2, actualPath: "scalar" } });
    await h.manager.close();
  });

  it("limits a low-spec Hybrid run to one active task", async () => {
    const h = harness("hybrid", { lowSpec: true });
    const gate = controlled<CpuExecution>();
    h.cpu.execute.mockReturnValueOnce(gate.promise);
    const cpu = submit(h.manager, task("cpu", { precision: "f64" }));
    const gpu = submit(h.manager, task("gpu"));
    await drain();
    expect(h.loadGpu).not.toHaveBeenCalled();
    expect(h.manager.snapshot()).toMatchObject({ queued: 1, gpuTask: null,
      capabilities: { poolCandidate: false, simdCandidate: false } });
    gate.resolve({ path: "scalar", values: norms(input), timing, observedBytes: MiB });
    await Promise.all([cpu, gpu]);
    expect(h.gpu.execute).toHaveBeenCalledOnce();
    await h.manager.close();
  });

  it("expires queued and running work, retaining occupied resources until cleanup", async () => {
    vi.useFakeTimers();
    const h = harness("cpu");
    const gate = controlled<CpuExecution>();
    h.cpu.execute.mockReturnValueOnce(gate.promise);
    const one = submit(h.manager, task("running", { timeoutMs: 30 }));
    const two = submit(h.manager, task("waiting", { timeoutMs: 10 }));
    await vi.advanceTimersByTimeAsync(30);
    await expect(one).resolves.toMatchObject({ state: "TIMED_OUT", code: "TIMED_OUT" });
    await expect(two).resolves.toMatchObject({ state: "TIMED_OUT", code: "TIMED_OUT" });
    expect(h.cpu.execute).toHaveBeenCalledOnce();
    expect(h.cpu.execute.mock.calls[0]![2].aborted).toBe(true);
    expect(h.manager.snapshot()).toMatchObject({ cpuTask: "running", ownedBytes: input.byteLength });
    gate.resolve({ path: "scalar", values: norms(input), timing, observedBytes: MiB });
    await drain();
    expect(h.manager.snapshot()).toMatchObject({ cpuTask: null, ownedBytes: 0 });
    await h.manager.close();
  });

  it("cancels a GPU task once, ignores late success and never replays it on CPU", async () => {
    const h = harness("gpu-priority");
    const gate = controlled<GpuExecution>();
    h.gpu.execute.mockReturnValueOnce(gate.promise);
    const result = submit(h.manager, task("g"));
    await drain();
    expect(h.manager.cancel("g")).toBe(true);
    await expect(result).resolves.toMatchObject({ state: "CANCELLED", diagnostics: { attemptedPaths: ["gpu"], fallback: null } });
    expect(h.manager.cancel("g")).toBe(false);
    gate.resolve({ binding, values: new Float32Array(norms(input)), timing, observedBytes: input.byteLength });
    await drain();
    expect(h.cpu.execute).not.toHaveBeenCalled();
    expect(h.manager.snapshot().recent).toHaveLength(1);
    await h.manager.close();
  });

  it("closes both executors and ignores results arriving after shutdown", async () => {
    const h = harness("hybrid");
    const gate = controlled<GpuExecution>();
    h.gpu.execute.mockReturnValueOnce(gate.promise);
    const result = submit(h.manager, task("g"));
    await drain();
    const closing = h.manager.close();
    expect(h.manager.close()).toBe(closing);
    await closing;
    gate.resolve({ binding, values: new Float32Array(norms(input)), timing, observedBytes: input.byteLength });
    await drain();
    await expect(result).resolves.toMatchObject({ state: "CANCELLED", code: "CLOSED" });
    expect(h.cpu.close).toHaveBeenCalledOnce();
    expect(h.gpu.close).toHaveBeenCalledOnce();
    expect(h.manager.snapshot()).toMatchObject({ activeReservedBytes: 0, ownedBytes: 0, queued: 0 });
    expect(h.manager.submit(task("new"))).toEqual({ accepted: false, code: "CLOSED" });
  });
});

describe("validation and one-time CPU fallback", () => {
  it.each<ErrorCode>(["GPU_UNAVAILABLE", "GPU_INIT", "GPU_LOST", "GPU_ALLOCATION", "GPU_KERNEL", "GPU_TIMEOUT", "GPU_RESOURCE"])(
    "returns exactly one verified CPU result for %s", async code => {
      const h = harness("gpu-priority");
      h.gpu.execute.mockRejectedValueOnce(new ExecutionError(code));
      await expect(submit(h.manager, task("gpu"))).resolves.toMatchObject({ state: "COMPLETED",
        diagnostics: { requestedPath: "gpu", actualPath: "scalar", attemptedPaths: ["gpu", "scalar"], fallback: code, accuracy: "exact-f64" } });
      expect(h.cpu.execute).toHaveBeenCalledOnce();
      expect(h.manager.snapshot().recent).toHaveLength(1);
      await h.manager.close();
    });

  it("rejects unacceptable GPU values and validates the fallback values too", async () => {
    const h = harness("gpu-priority");
    h.gpu.execute.mockResolvedValueOnce({ binding, values: new Float32Array([99, 1, 2]), timing, observedBytes: 48 });
    h.cpu.execute.mockResolvedValueOnce({ path: "scalar", values: new Float64Array([NaN, 1, 2]), timing, observedBytes: MiB });
    await expect(submit(h.manager, task("gpu"))).resolves.toMatchObject({ state: "FAILED", code: "ACCURACY",
      diagnostics: { fallback: "ACCURACY", transitions: ["QUEUED", "RUNNING_GPU", "VALIDATING", "FALLBACK", "RUNNING_CPU", "VALIDATING", "FAILED"] } });
    await h.manager.close();
  });

  it("rejects fallback when disabled and refuses dispatch on an unapproved new device generation", async () => {
    const h = harness("gpu-priority");
    h.gpu.prepare.mockResolvedValueOnce({ binding: { ...binding, generation: 2 }, initializationMs: 1 });
    await expect(submit(h.manager, task("strict", { allowCpuFallback: false })))
      .resolves.toMatchObject({ state: "FAILED", code: "GPU_GENERATION" });
    expect(h.gpu.execute).not.toHaveBeenCalled();
    expect(h.cpu.execute).not.toHaveBeenCalled();
    await expect(submit(h.manager, task("next"))).resolves.toMatchObject({ diagnostics: { actualPath: "scalar", reason: "GPU_GENERATION" } });
    await h.manager.close();
  });

  it("rejects replies from another device generation and preserves concurrent CPU work", async () => {
    const h = harness("hybrid");
    h.gpu.execute.mockResolvedValueOnce({ binding: { ...binding, generation: 2 }, values: new Float32Array(norms(input)),
      timing, observedBytes: 48 });
    const cpu = submit(h.manager, task("cpu", { precision: "f64" }));
    const gpu = submit(h.manager, task("gpu"));
    await expect(cpu).resolves.toMatchObject({ state: "COMPLETED", diagnostics: { fallback: null } });
    await expect(gpu).resolves.toMatchObject({ state: "COMPLETED", diagnostics: { actualPath: "scalar", fallback: "GPU_GENERATION" } });
    expect(h.cpu.execute).toHaveBeenCalledTimes(2);
    await h.manager.close();
  });
});
