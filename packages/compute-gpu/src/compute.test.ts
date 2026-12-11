import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GpuCompute } from "./compute";
import { compareReference, maxRows, rowsFor, squaredNorm, toGpuInput } from "./kernels";
import type { GpuRuntime } from "./runtime";
import { computeWithCpuFallback, GpuComputeWorker } from "./compute-client";
import type { WorkerReply } from "./compute-client";

const odd = new Float64Array([3, -8, 0, 4, 15, -7]);
const bytes = (input: Float64Array<ArrayBuffer>) => input.slice().buffer;

describe("f64 reference and registered precision limits", () => {
  it("matches the independent hand calculation and exact zero", () => {
    expect(compareReference(odd, toGpuInput(odd), new Float32Array([25, 289, 49]))).toEqual({
      maxAbs: 0, maxRelative: 0, maxNearZeroAbs: 0, maxInputRoundingAbs: 0, maxArithmeticAbs: 0,
    });
    const zero = new Float64Array([-0, 0]);
    expect(compareReference(zero, toGpuInput(zero), new Float32Array([0])).maxAbs).toBe(0);
    expect(() => compareReference(zero, toGpuInput(zero), new Float32Array([2 ** -126]))).toThrow("REFERENCE_MISMATCH");
  });

  it("distinguishes input rounding, arithmetic rounding, and near-zero error", () => {
    const input = new Float64Array([0.1, 2 ** -60, 2 ** 60, 0.3, 0, 0]);
    const converted = toGpuInput(input);
    const result = new Float32Array([0.1, 2 ** -120, 2 ** 120]);
    const error = compareReference(input, converted, result);
    expect(error.maxInputRoundingAbs).toBeGreaterThan(0);
    expect(error.maxArithmeticAbs).toBeGreaterThan(0);
    expect(error.maxRelative).toBeLessThan(1e-7);
    expect(error.maxNearZeroAbs).toBe(0);
    expect(() => compareReference(input, converted, new Float32Array([0.11, 2 ** -120, 2 ** 120]))).toThrow("REFERENCE_MISMATCH");
    expect(() => compareReference(input, converted, new Float32Array([NaN, 2 ** -120, 2 ** 120]))).toThrow("REFERENCE_MISMATCH");
  });

  it("rejects non-finite numbers, out-of-domain values and oversized or misaligned buffers", () => {
    expect(rowsFor(new ArrayBuffer(maxRows * 16))).toBe(maxRows);
    for (const size of [0, 8, maxRows * 16 + 16]) expect(() => rowsFor(new ArrayBuffer(size))).toThrow("INVALID_INPUT");
    for (const value of [NaN, Infinity, -Infinity]) expect(() => toGpuInput(new Float64Array([value, 0]))).toThrow("INVALID_INPUT");
    for (const value of [2 ** -61, -(2 ** 61), 1e150]) expect(() => toGpuInput(new Float64Array([value, 0]))).toThrow("GPU_RANGE");
  });
});

function mockDevice() {
  let uploaded = new Float32Array(0);
  const allocated: ReturnType<typeof makeBuffer>[] = [];
  const loss = new AbortController();
  const abort = new AbortController();
  const map = vi.fn<() => Promise<void>>(async () => {});
  let corrupt = false;
  function makeBuffer(descriptor: GPUBufferDescriptor) {
    let mapped = false;
    let range: ArrayBuffer | undefined;
    return { descriptor, destroy: vi.fn(), unmap: vi.fn(() => {
      mapped = false;
      if (range) structuredClone(range, { transfer: [range] });
    }),
      get mapState() { return mapped ? "mapped" : "unmapped"; },
      async mapAsync() { await map(); mapped = true; },
      getMappedRange() {
        const rows = uploaded.length / 2;
        range = new ArrayBuffer(rows * 4);
        const view = new DataView(range);
        for (let i = 0; i < rows; i++) {
          const x = uploaded[i]!;
          const y = uploaded[i + rows]!;
          view.setFloat32(i * 4, corrupt ? NaN : x * x + y * y, true);
        }
        return range;
      },
    };
  }
  const pass = { setPipeline: vi.fn(), setBindGroup: vi.fn(), dispatchWorkgroups: vi.fn(), end: vi.fn() };
  const device = {
    limits: { maxBufferSize: 1_048_576, maxStorageBufferBindingSize: 1_048_576, maxComputeWorkgroupSizeX: 64,
      maxComputeInvocationsPerWorkgroup: 64, maxComputeWorkgroupsPerDimension: 1024, maxStorageBuffersPerShaderStage: 2,
      maxBindGroups: 1, maxBindingsPerBindGroup: 2 },
    pushErrorScope: vi.fn(),
    popErrorScope: vi.fn<() => Promise<GPUError | null>>(async () => null),
    createShaderModule: vi.fn(() => ({ getCompilationInfo: async () => ({ messages: [] }) })),
    createComputePipelineAsync: vi.fn(async () => ({ getBindGroupLayout: vi.fn() })),
    createBuffer: vi.fn((descriptor: GPUBufferDescriptor) => {
      const buffer = makeBuffer(descriptor);
      allocated.push(buffer);
      return buffer;
    }),
    createBindGroup: vi.fn(),
    createCommandEncoder: vi.fn(() => ({ beginComputePass: () => pass, copyBufferToBuffer: vi.fn(), finish: vi.fn() })),
    queue: { writeBuffer: vi.fn((_buffer: unknown, _offset: number, data: Float32Array) => { uploaded = new Float32Array(data); }),
      submit: vi.fn() },
  };
  const runtime = {
    deviceLease: () => ({ device, signal: loss.signal, generation: 1, adapter: null }),
    get report() { return { state: loss.signal.aborted ? "DEVICE_LOST" : "READY" }; },
    dispose: vi.fn(),
  };
  return { runtime, device, pass, loss, abort, allocated, map, corrupt: () => { corrupt = true; },
    create: (timeout?: number) => new GpuCompute(runtime as unknown as GpuRuntime, timeout) };
}

describe("compute execution with a mock device", () => {
  beforeEach(() => {
    vi.stubGlobal("GPUBufferUsage", { MAP_READ: 1, COPY_SRC: 4, COPY_DST: 8, STORAGE: 128 });
    vi.stubGlobal("GPUMapMode", { READ: 1 });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("allocates exact buffer lengths, unmaps readback, and reuses the generation pipeline", async () => {
    const h = mockDevice();
    const compute = h.create();
    const result = await compute.run(squaredNorm, bytes(odd), false, h.abort.signal);
    expect([...result.values]).toEqual([25, 289, 49]);
    expect(result.gpuBytes).toBe(48);
    expect(h.allocated.map(({ descriptor }) => descriptor.size)).toEqual([24, 12, 12]);
    expect(h.allocated[2]?.unmap).toHaveBeenCalledTimes(1);
    expect(h.allocated.every(({ destroy }) => destroy.mock.calls.length === 1)).toBe(true);
    expect(h.pass.dispatchWorkgroups).toHaveBeenCalledExactlyOnceWith(1);
    await compute.run(squaredNorm, bytes(new Float64Array(130)), false, h.abort.signal);
    expect(h.device.createComputePipelineAsync).toHaveBeenCalledTimes(1);
    expect(h.pass.dispatchWorkgroups).toHaveBeenLastCalledWith(2);
  });

  it("checks device limits before creating a pipeline or buffer", async () => {
    const h = mockDevice();
    h.device.limits.maxStorageBuffersPerShaderStage = 1;
    await expect(h.create().run(squaredNorm, bytes(odd), false, h.abort.signal)).rejects.toThrow("DEVICE_LIMIT");
    expect(h.device.createShaderModule).not.toHaveBeenCalled();
    expect(h.device.createBuffer).not.toHaveBeenCalled();
  });

  it("reports pipeline failure and balances all error scopes", async () => {
    const h = mockDevice();
    h.device.createComputePipelineAsync.mockRejectedValueOnce(new Error("test backend"));
    await expect(h.create().run(squaredNorm, bytes(odd), false, h.abort.signal)).rejects.toThrow("PIPELINE");
    expect(h.device.createBuffer).not.toHaveBeenCalled();
    expect(h.device.popErrorScope).toHaveBeenCalledTimes(3);
  });

  it("releases allocated buffers on a partial allocation failure", async () => {
    const h = mockDevice();
    const firstAllocation = h.device.createBuffer.getMockImplementation()!;
    h.device.createBuffer.mockImplementationOnce(firstAllocation)
      .mockImplementationOnce(() => { throw new Error("test memory"); });
    await expect(h.create().run(squaredNorm, bytes(odd), false, h.abort.signal)).rejects.toThrow("ALLOCATION");
    expect(h.allocated[0]?.destroy).toHaveBeenCalledTimes(1);
  });

  it("retires a generation when readback fails or reference verification rejects", async () => {
    const h = mockDevice();
    h.map.mockRejectedValueOnce(new Error("test mapped error"));
    const compute = h.create();
    await expect(compute.run(squaredNorm, bytes(odd), false, h.abort.signal)).rejects.toThrow("READBACK");
    h.corrupt();
    await expect(compute.run(squaredNorm, bytes(odd), false, h.abort.signal)).rejects.toThrow("REFERENCE_MISMATCH");
    expect(h.runtime.dispose).toHaveBeenCalledTimes(2);
    expect(h.allocated.every(({ destroy }) => destroy.mock.calls.length === 1)).toBe(true);
  });

  it.each(["loss", "abort"] as const)("cleans all buffers while readback is pending on %s", async (control) => {
    const h = mockDevice();
    h.map.mockReturnValue(new Promise(() => {}));
    const compute = h.create();
    const run = compute.run(squaredNorm, bytes(odd), false, h.abort.signal);
    await vi.waitFor(() => expect(h.map).toHaveBeenCalledOnce());
    await expect(compute.run(squaredNorm, bytes(odd), false, h.abort.signal)).rejects.toThrow("BUSY");
    h[control].abort();
    await expect(run).rejects.toThrow(control === "loss" ? "DEVICE_LOST" : "CANCELLED");
    expect(h.allocated.every(({ destroy }) => destroy.mock.calls.length === 1)).toBe(true);
    expect(h.allocated[2]?.unmap).not.toHaveBeenCalled();
  });

  it("distinguishes timeout from cancellation and retires the device", async () => {
    vi.useFakeTimers();
    const h = mockDevice();
    h.map.mockReturnValue(new Promise(() => {}));
    const run = h.create(50).run(squaredNorm, bytes(odd), false, h.abort.signal);
    const checked = expect(run).rejects.toThrow("TIMEOUT");
    await vi.advanceTimersByTimeAsync(50);
    await checked;
    expect(h.runtime.dispose).toHaveBeenCalledOnce();
  });
});

function fakeWorker() {
  const worker = {
    onmessage: null as ((event: { data: WorkerReply }) => void) | null,
    postMessage: vi.fn(),
    terminate: vi.fn(),
  };
  const client = new GpuComputeWorker(() => worker as unknown as Worker);
  const reply = (data: WorkerReply) => worker.onmessage?.({ data });
  return { client, worker, reply };
}

describe("GPU worker transport and single-result fallback", () => {
  it("invalidates a cancelled result, ignores an old reply, and transfers a copy", async () => {
    const h = fakeWorker();
    const control = new AbortController();
    const rejected = expect(h.client.run(odd, { signal: control.signal })).rejects.toThrow("CANCELLED");
    const first = h.worker.postMessage.mock.calls[0]!;
    expect(first[0].input).not.toBe(odd.buffer);
    expect(first[1][0]).toBe(first[0].input);
    const values = new Float32Array([25, 289, 49]);
    const stale: WorkerReply = { v: 1, kind: "result", id: 1, result: {
      kernel: squaredNorm, generation: 1, precision: "f32", gpuBytes: 48, values, adapter: null,
      error: compareReference(odd, toGpuInput(odd), values),
      timings: { initialize: 0, pipeline: 0, conversion: 0, writeBuffer: 0, submission: 0, queueAndMap: 0,
        readCopy: 0, reference: 0, workerTotal: 0 },
    } };
    control.abort();
    expect(h.worker.postMessage).toHaveBeenLastCalledWith({ v: 1, kind: "cancel", id: 1 });
    h.reply(stale);
    await rejected;
    const retry = expect(h.client.run(odd, { recover: true })).rejects.toThrow("GPU_UNAVAILABLE");
    h.reply(stale);
    h.reply({ v: 1, kind: "failure", id: 2, code: "GPU_UNAVAILABLE" });
    await retry;
    const closing = h.client.dispose();
    h.reply({ v: 1, kind: "closed" });
    await closing;
    expect(h.worker.terminate).toHaveBeenCalledOnce();
  });

  it.each(["GPU_UNAVAILABLE", "GPU_INITIALIZATION", "GPU_RANGE", "DEVICE_LIMIT", "DEVICE_LOST", "REFERENCE_MISMATCH", "SUBMISSION"] as const)(
    "returns one CPU f64 answer for %s", async (code) => {
      const h = fakeWorker();
      const scalar = vi.fn(async () => new Float64Array([25, 289, 49]));
      const run = computeWithCpuFallback(h.client, odd, scalar);
      h.reply({ v: 1, kind: "failure", id: 1, code });
      await expect(run).resolves.toMatchObject({ backend: "cpu", reason: code });
      expect(scalar).toHaveBeenCalledExactlyOnceWith(odd);
    },
  );

  it("honors the f64 bypass and never falls back on cancelled work", async () => {
    const h = fakeWorker();
    const scalar = vi.fn(async () => new Float64Array([25, 289, 49]));
    await expect(computeWithCpuFallback(h.client, odd, scalar, { requireF64: true }))
      .resolves.toMatchObject({ backend: "cpu", reason: "F64_REQUIRED" });
    expect(h.worker.postMessage).not.toHaveBeenCalled();
    const run = computeWithCpuFallback(h.client, odd, scalar);
    h.reply({ v: 1, kind: "failure", id: 1, code: "CANCELLED" });
    await expect(run).rejects.toThrow("CANCELLED");
    expect(scalar).toHaveBeenCalledOnce();
  });
});
