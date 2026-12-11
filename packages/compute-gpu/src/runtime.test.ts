import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GpuRuntime } from "./runtime";

const limits = {
  maxBufferSize: 1024, maxStorageBufferBindingSize: 256, maxUniformBufferBindingSize: 256,
  maxStorageBuffersPerShaderStage: 1, maxComputeWorkgroupSizeX: 4,
  maxComputeInvocationsPerWorkgroup: 4, maxComputeWorkgroupsPerDimension: 1,
  maxBindGroups: 1, maxBindingsPerBindGroup: 1,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

function buffer(data: number[]) {
  let mapped = false;
  return {
    mapAsync: vi.fn(async () => { mapped = true; }),
    get mapState() { return mapped ? "mapped" : "unmapped"; },
    getMappedRange: vi.fn(() => Uint32Array.from(data).buffer),
    unmap: vi.fn(() => { mapped = false; }),
    destroy: vi.fn(),
  };
}

function fakeDevice(data = [7, 11, 17, 25]) {
  const loss = deferred<GPUDeviceLostInfo>();
  const storage = buffer([]);
  const readback = buffer(data);
  const pass = { setPipeline: vi.fn(), setBindGroup: vi.fn(), dispatchWorkgroups: vi.fn(), end: vi.fn() };
  const device = Object.assign(new EventTarget(), {
    limits: { ...limits },
    features: new Set<string>(),
    destroy: vi.fn(),
    lost: loss.promise,
    pushErrorScope: vi.fn(),
    popErrorScope: vi.fn<() => Promise<GPUError | null>>(async () => null),
    createShaderModule: vi.fn(() => ({ getCompilationInfo: vi.fn<() => Promise<GPUCompilationInfo>>(async () => ({ messages: [] })) })),
    createComputePipelineAsync: vi.fn(async () => ({ getBindGroupLayout: vi.fn() })),
    createBuffer: vi.fn(({ usage }: GPUBufferDescriptor) => usage & 1 ? readback : storage),
    createBindGroup: vi.fn(),
    createCommandEncoder: vi.fn(() => ({ beginComputePass: () => pass, copyBufferToBuffer: vi.fn(), finish: vi.fn() })),
    queue: { submit: vi.fn() },
  });
  const signalLoss = () => loss.resolve({ reason: "unknown", message: "test-only mock" });
  return { device, loss: signalLoss, storage, readback, pass };
}

function harness(fixture = fakeDevice(), timeout?: number) {
  const requestDevice = vi.fn<GPUAdapter["requestDevice"]>(async () => fixture.device as unknown as GPUDevice);
  const adapter = {
    info: { vendor: " test-vendor ", architecture: "", description: "", isFallbackAdapter: true },
    features: new Set(["timestamp-query", "shader-f16", "subgroups"]), limits: { ...limits }, requestDevice,
  };
  const requestAdapter = vi.fn<GPU["requestAdapter"]>(async () => adapter as unknown as GPUAdapter);
  const runtime = new GpuRuntime({ scope: "dedicated-worker", secure: () => true, gpu: () => ({ requestAdapter }) }, timeout);
  return { ...fixture, runtime, adapter, requestDevice, requestAdapter };
}

describe("optional GPU lifecycle (mock device)", () => {
  beforeEach(() => {
    vi.stubGlobal("GPUBufferUsage", { MAP_READ: 1, COPY_SRC: 4, COPY_DST: 8, STORAGE: 128 });
    vi.stubGlobal("GPUMapMode", { READ: 1 });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("checks the secure context before reading the GPU API", async () => {
    const gpu = vi.fn(() => undefined);
    const runtime = new GpuRuntime({ scope: "window", secure: () => false, gpu });
    await expect(runtime.initialize()).resolves.toMatchObject({ state: "UNSUPPORTED", secure: false,
      fault: { code: "INSECURE_CONTEXT" }, probe: "NOT_RUN" });
    expect(gpu).not.toHaveBeenCalled();
  });

  it("reports a missing browser API without requesting a device", async () => {
    const runtime = new GpuRuntime({ scope: "dedicated-worker", secure: () => true, gpu: () => undefined });
    await expect(runtime.initialize()).resolves.toMatchObject({ state: "UNSUPPORTED", secure: true, api: false,
      fault: { code: "API_UNAVAILABLE" } });
  });

  it("distinguishes unavailable and rejected adapters", async () => {
    const h = harness();
    h.requestAdapter.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("driver detail"));
    await expect(h.runtime.initialize()).resolves.toMatchObject({ state: "ADAPTER_UNAVAILABLE", api: true,
      fault: { code: "ADAPTER_MISSING" } });
    await expect(h.runtime.recover("high-performance")).resolves.toMatchObject({ state: "FAILED",
      fault: { code: "ADAPTER_REQUEST_FAILED" } });
    expect(h.requestDevice).not.toHaveBeenCalled();
    expect(h.requestAdapter.mock.calls).toEqual([[undefined], [{ powerPreference: "high-performance" }]]);
  });

  it("coalesces initialization and probes with a single default-limits device", async () => {
    const h = harness();
    const first = h.runtime.initialize("low-power");
    expect(h.runtime.initialize("high-performance")).toBe(first);
    const report = await first;
    expect(report).toMatchObject({
      state: "READY", scope: "dedicated-worker", lossObservable: true, probe: "PASSED",
      adapter: { vendor: "test-vendor", architecture: null, description: null, fallback: true,
        timestampQuery: true, shaderF16: true, subgroups: true, limits: { maxBufferSize: 1024, maxTextureDimension2D: null } },
      device: { timestampQuery: false, shaderF16: false, subgroups: false, limits: { maxStorageBufferBindingSize: 256 } },
    });
    expect(h.requestAdapter).toHaveBeenCalledExactlyOnceWith({ powerPreference: "low-power" });
    expect(h.requestDevice).toHaveBeenCalledExactlyOnceWith();
    expect(h.pass.dispatchWorkgroups).toHaveBeenCalledExactlyOnceWith(1);
    expect(h.device.queue.submit).toHaveBeenCalledTimes(1);
    expect(h.device.createBuffer.mock.calls.map(([descriptor]) => descriptor.size)).toEqual([16, 16]);
    expect(h.storage.destroy).toHaveBeenCalledTimes(1);
    expect(h.readback.destroy).toHaveBeenCalledTimes(1);
    expect(h.readback.unmap).toHaveBeenCalledTimes(1);
    expect(h.device.destroy).not.toHaveBeenCalled();
    expect(h.runtime.dispose().state).toBe("DISPOSED");
    h.loss();
    await Promise.resolve();
    expect(h.runtime.report.state).toBe("DISPOSED");
    expect(h.device.destroy).toHaveBeenCalledTimes(1);
  });

  it.each(["adapter", "device"] as const)("refuses insufficient %s limits before allocation", async (target) => {
    const h = harness();
    (target === "adapter" ? h.adapter : h.device).limits.maxBufferSize = 8;
    await expect(h.runtime.initialize()).resolves.toMatchObject({ state: "PROBE_FAILED",
      fault: { code: "LIMIT_UNAVAILABLE" } });
    expect(h.device.createBuffer).not.toHaveBeenCalled();
    expect(h.device.destroy).toHaveBeenCalledTimes(target === "device" ? 1 : 0);
  });

  it("reports a device request failure and respects the per-runtime retry budget", async () => {
    const h = harness();
    h.requestDevice.mockRejectedValue(new Error("native private error"));
    await expect(h.runtime.initialize()).resolves.toMatchObject({ state: "FAILED", device: null,
      fault: { code: "DEVICE_REQUEST_FAILED" } });
    await h.runtime.recover();
    await h.runtime.recover();
    await expect(h.runtime.recover()).resolves.toMatchObject({ fault: { code: "RETRY_LIMIT" }, generation: 3 });
    expect(h.requestDevice).toHaveBeenCalledTimes(3);
  });

  it("destroys a device delivered after disposal without probing or mutating its successor", async () => {
    const old = fakeDevice();
    const h = harness();
    const late = deferred<GPUDevice>();
    h.requestDevice.mockReturnValueOnce(late.promise);
    const started = h.runtime.initialize();
    await vi.waitFor(() => expect(h.requestDevice).toHaveBeenCalledTimes(1));
    h.runtime.dispose();
    await expect(started).resolves.toMatchObject({ state: "DISPOSED" });
    await expect(h.runtime.recover()).resolves.toMatchObject({ fault: { code: "REQUEST_STILL_PENDING" } });
    late.resolve(old.device as unknown as GPUDevice);
    await vi.waitFor(() => expect(old.device.destroy).toHaveBeenCalledTimes(1));
    expect(old.device.createShaderModule).not.toHaveBeenCalled();
    await expect(h.runtime.recover()).resolves.toMatchObject({ state: "READY", generation: 2 });
    old.loss();
    await Promise.resolve();
    expect(h.runtime.report.state).toBe("READY");
    h.runtime.dispose();
  });

  it("times out an unabortable adapter request and defers retry until it settles", async () => {
    vi.useFakeTimers();
    const h = harness(fakeDevice(), 50);
    const late = deferred<GPUAdapter | null>();
    h.requestAdapter.mockReturnValueOnce(late.promise);
    const first = h.runtime.initialize();
    await vi.advanceTimersByTimeAsync(50);
    await expect(first).resolves.toMatchObject({ state: "FAILED", fault: { code: "INITIALIZATION_TIMEOUT", phase: "adapter" } });
    await expect(h.runtime.recover()).resolves.toMatchObject({ fault: { code: "REQUEST_STILL_PENDING" } });
    late.resolve(null);
    await vi.advanceTimersByTimeAsync(0);
    await expect(h.runtime.recover()).resolves.toMatchObject({ state: "READY", generation: 2 });
    h.runtime.dispose();
  });

  it("invalidates lost devices, handles a failed recovery, then accepts a fresh generation", async () => {
    const h = harness();
    const second = fakeDevice();
    h.requestDevice.mockResolvedValueOnce(h.device as unknown as GPUDevice)
      .mockRejectedValueOnce(new Error("test-only refusal")).mockResolvedValueOnce(second.device as unknown as GPUDevice);
    await h.runtime.initialize();
    h.loss();
    await Promise.resolve();
    expect(h.runtime.report).toMatchObject({ state: "DEVICE_LOST", fault: { code: "DEVICE_LOST" } });
    await expect(h.runtime.recover()).resolves.toMatchObject({ state: "FAILED", generation: 2 });
    await expect(h.runtime.recover()).resolves.toMatchObject({ state: "READY", generation: 3 });
    h.device.dispatchEvent(new Event("uncapturederror"));
    expect(h.runtime.report.state).toBe("READY");
    h.runtime.dispose();
    expect(second.device.destroy).toHaveBeenCalledTimes(1);
  });

  it("stops a ready device on an uncaptured error without exposing native error text", async () => {
    const h = harness();
    await h.runtime.initialize();
    h.device.dispatchEvent(new Event("uncapturederror"));
    expect(h.runtime.report).toMatchObject({ state: "FAILED", fault: { code: "UNSCOPED_ERROR" } });
    expect(h.device.destroy).toHaveBeenCalledTimes(1);
  });

  it("fails wrong GPU output and still unmaps, destroys and balances the error scope", async () => {
    const h = harness(fakeDevice([7, 11, 17, 0]));
    await expect(h.runtime.initialize()).resolves.toMatchObject({ state: "PROBE_FAILED", probe: "FAILED",
      fault: { code: "REFERENCE_MISMATCH" } });
    expect(h.readback.unmap).toHaveBeenCalledTimes(1);
    expect(h.readback.destroy).toHaveBeenCalledTimes(1);
    expect(h.storage.destroy).toHaveBeenCalledTimes(1);
    expect(h.device.popErrorScope).toHaveBeenCalledTimes(1);
    expect(h.device.destroy).toHaveBeenCalledTimes(1);
  });

  it("treats a scoped validation error as failure even when the readback was correct", async () => {
    const h = harness();
    h.device.popErrorScope.mockResolvedValue({ message: "private driver message" });
    await expect(h.runtime.initialize()).resolves.toMatchObject({ state: "PROBE_FAILED", fault: { code: "PROBE_VALIDATION" } });
    expect(h.device.destroy).toHaveBeenCalledTimes(1);
  });

  it("separates WGSL compilation and compute pipeline initialization failures", async () => {
    const h = harness();
    h.device.createShaderModule.mockReturnValueOnce({ getCompilationInfo: vi.fn(async () => ({
      messages: [{ type: "error", message: "private", lineNum: 0, linePos: 0, offset: 0, length: 0 }],
    })) });
    await expect(h.runtime.initialize()).resolves.toMatchObject({ state: "PROBE_FAILED", fault: { code: "SHADER_COMPILATION" } });
    h.device.createComputePipelineAsync.mockRejectedValueOnce(new Error("refused pipeline"));
    await expect(h.runtime.recover()).resolves.toMatchObject({ state: "PROBE_FAILED", fault: { code: "PIPELINE_CREATION" } });
    expect(h.device.createBuffer).not.toHaveBeenCalled();
  });

  it("releases both probe buffers while an interrupted map is pending", async () => {
    const h = harness();
    const mapping = deferred<void>();
    h.readback.mapAsync.mockReturnValueOnce(mapping.promise);
    const first = h.runtime.initialize();
    await vi.waitFor(() => expect(h.readback.mapAsync).toHaveBeenCalledTimes(1));
    h.loss();
    await expect(first).resolves.toMatchObject({ state: "DEVICE_LOST", probe: "FAILED" });
    expect(h.readback.unmap).not.toHaveBeenCalled();
    expect(h.readback.destroy).toHaveBeenCalledTimes(1);
    expect(h.storage.destroy).toHaveBeenCalledTimes(1);
    mapping.reject(new Error("mock map aborted by device loss"));
  });
});
