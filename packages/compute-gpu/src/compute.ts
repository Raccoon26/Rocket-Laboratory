import { compareReference, ComputeError, kernels, maxGpuBytes, rowsFor, toGpuInput } from "./kernels";
import type { ErrorCode, ErrorSummary, Kernel } from "./kernels";
import { until } from "./probe";
import type { GpuReport, GpuRuntime } from "./runtime";

const nativeLittleEndian = new Uint8Array(Uint16Array.of(1).buffer)[0] === 1;

type Lease = NonNullable<ReturnType<GpuRuntime["deviceLease"]>>;
export type PreparedDevice = {
  generation: number;
  adapter: Computation["adapter"];
  initializeMs: number;
};
type StageTimings = {
  initialize: number;
  pipeline: number;
  conversion: number;
  writeBuffer: number;
  submission: number;
  queueAndMap: number;
  readCopy: number;
  reference: number;
  workerTotal: number;
};

export type Computation = {
  kernel: Kernel;
  generation: number;
  precision: "f32";
  gpuBytes: number;
  values: Float32Array<ArrayBuffer>;
  error: ErrorSummary;
  timings: StageTimings;
  adapter: { vendor: string | null; architecture: string | null; fallback: boolean | null } | null;
};

function requireLimits(device: GPUDevice, rows: number, groupSize: number): number {
  const workgroups = Math.ceil(rows / groupSize);
  const inputBytes = rows * 8;
  const limits = device.limits;
  if (rows * 16 > maxGpuBytes || inputBytes > limits.maxBufferSize || inputBytes > limits.maxStorageBufferBindingSize
    || workgroups > limits.maxComputeWorkgroupsPerDimension || groupSize > limits.maxComputeWorkgroupSizeX
    || groupSize > limits.maxComputeInvocationsPerWorkgroup || limits.maxStorageBuffersPerShaderStage < 2
    || limits.maxBindGroups < 1 || limits.maxBindingsPerBindGroup < 2) {
    throw new ComputeError("DEVICE_LIMIT");
  }
  return workgroups;
}

async function errorScope<T>(device: GPUDevice, signal: AbortSignal, run: () => Promise<T>): Promise<T> {
  device.pushErrorScope("validation");
  device.pushErrorScope("out-of-memory");
  device.pushErrorScope("internal");
  let value: T | undefined;
  let failure: { error: unknown } | undefined;
  let errors: (GPUError | null)[];
  try { value = await run(); }
  catch (error) { failure = { error }; }
  finally {
    // Pop every scope even when device loss or cancellation interrupts a mapped read.
    errors = await until(Promise.all([device.popErrorScope(), device.popErrorScope(), device.popErrorScope()]), signal);
  }
  if (errors[1]) throw new ComputeError("ALLOCATION");
  if (errors[0] || errors[2]) throw new ComputeError("VALIDATION");
  if (failure) throw failure.error;
  return value as T;
}

export class GpuCompute {
  #busy = false;
  #pipeline: { device: GPUDevice; key: Kernel; pipeline: GPUComputePipeline } | null = null;

  constructor(private readonly runtime: GpuRuntime, private readonly timeoutMs = 5_000) {}

  dispose(): void {
    this.#pipeline = null;
    this.runtime.dispose();
  }

  async prepare(recover: boolean, cancel: AbortSignal): Promise<PreparedDevice> {
    const start = performance.now();
    try {
      const lease = await this.#ready(recover, cancel);
      return { generation: lease.generation, adapter: adapterIdentity(lease), initializeMs: performance.now() - start };
    } catch (error) {
      if (cancel.aborted) { this.dispose(); throw new ComputeError("CANCELLED"); }
      throw error;
    }
  }

  async run(kernel: Kernel, input: ArrayBuffer, recover: boolean, cancel: AbortSignal, expectedGeneration?: number): Promise<Computation> {
    if (this.#busy) throw new ComputeError("BUSY");
    this.#busy = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new AbortController();
    try {
      const start = performance.now();
      const rows = rowsFor(input);
      const original = new Float64Array(input);
      const converted = toGpuInput(original);
      const conversion = performance.now() - start;
      cancel.throwIfAborted();
      const initStart = performance.now();
      const lease = expectedGeneration === undefined ? await this.#ready(recover, cancel) : this.runtime.deviceLease();
      if (!lease || (expectedGeneration !== undefined && lease.generation !== expectedGeneration)) {
        throw new ComputeError("DEVICE_LOST");
      }
      const initialize = performance.now() - initStart;
      const descriptor = kernels[kernel];
      const groups = requireLimits(lease.device, rows, descriptor.groupSize);
      const signal = AbortSignal.any([cancel, deadline.signal, lease.signal]);
      timer = setTimeout(() => deadline.abort(), this.timeoutMs);
      const { device, generation } = lease;
      const pipelineStart = performance.now();
      const pipeline = await this.#prepare(lease, kernel, signal);
      const pipelineMs = performance.now() - pipelineStart;
      const executed = await errorScope(device, signal, () => this.#dispatch(device, pipeline, converted, rows, groups, signal));
      signal.throwIfAborted();
      const referenceStart = performance.now();
      const error = compareReference(original, converted, executed.values);
      const timings = { ...executed.timings, initialize, pipeline: pipelineMs, conversion,
        reference: performance.now() - referenceStart, workerTotal: performance.now() - start };
      return { kernel, generation, precision: "f32", gpuBytes: rows * 16, values: executed.values, error, timings,
        adapter: adapterIdentity(lease) };
    } catch (error) {
      if (cancel.aborted || deadline.signal.aborted) {
        // Submitted commands cannot be recalled. Retire the generation rather than
        // submit another job against a potentially in-flight cancelled command.
        this.dispose();
        throw new ComputeError(cancel.aborted ? "CANCELLED" : "TIMEOUT");
      }
      const report = this.runtime.report;
      if (report.state === "DEVICE_LOST") {
        this.#pipeline = null;
        throw new ComputeError("DEVICE_LOST");
      }
      if (report.fault?.code === "UNSCOPED_ERROR") {
        this.#pipeline = null;
        throw new ComputeError("VALIDATION");
      }
      if (error instanceof ComputeError) {
        if (error.code === "SUBMISSION" || error.code === "READBACK" || error.code === "REFERENCE_MISMATCH"
          || error.code === "VALIDATION") this.dispose();
        throw error;
      }
      throw new ComputeError("VALIDATION");
    } finally {
      clearTimeout(timer);
      this.#busy = false;
    }
  }

  async #ready(recover: boolean, cancel: AbortSignal): Promise<Lease> {
    cancel.throwIfAborted();
    const ready = this.runtime.deviceLease();
    if (ready) return ready;
    this.#pipeline = null;
    const report = await until(recover ? this.runtime.recover() : this.runtime.initialize(), cancel);
    const created = this.runtime.deviceLease();
    if (!created) throw this.#unavailable(report);
    return created;
  }

  #unavailable(report: GpuReport): ComputeError {
    if (report.state === "DEVICE_LOST") return new ComputeError("DEVICE_LOST");
    if (report.fault?.code === "INITIALIZATION_TIMEOUT") return new ComputeError("TIMEOUT");
    if (report.fault?.code === "LIMIT_UNAVAILABLE") return new ComputeError("DEVICE_LIMIT");
    if (report.state === "UNSUPPORTED" || report.state === "ADAPTER_UNAVAILABLE") return new ComputeError("GPU_UNAVAILABLE");
    return new ComputeError("GPU_INITIALIZATION");
  }

  async #prepare(lease: Lease, kernel: Kernel, signal: AbortSignal): Promise<GPUComputePipeline> {
    const { device } = lease;
    if (this.#pipeline?.device === device && this.#pipeline.key === kernel) return this.#pipeline.pipeline;
    try {
      const pipeline = await errorScope(device, signal, async () => {
        signal.throwIfAborted();
        const module = device.createShaderModule({ code: kernels[kernel].wgsl });
        const compiled = await until(module.getCompilationInfo(), signal);
        if (compiled.messages.some(({ type }) => type === "error")) throw new ComputeError("PIPELINE");
        return until(device.createComputePipelineAsync({
          layout: "auto", compute: { module, entryPoint: "main" },
        }), signal);
      });
      signal.throwIfAborted();
      this.#pipeline = { device, key: kernel, pipeline };
      lease.signal.addEventListener("abort", () => {
        if (this.#pipeline?.device === device) this.#pipeline = null;
      }, { once: true });
      return pipeline;
    } catch (error) {
      if (error instanceof ComputeError) throw error;
      throw new ComputeError("PIPELINE");
    }
  }

  async #dispatch(device: GPUDevice, pipeline: GPUComputePipeline, input: Float32Array<ArrayBuffer>,
    rows: number, groups: number, signal: AbortSignal) {
    let source: GPUBuffer | undefined;
    let output: GPUBuffer | undefined;
    let staging: GPUBuffer | undefined;
    let stage: ErrorCode = "ALLOCATION";
    const outputBytes = rows * 4;
    try {
      signal.throwIfAborted();
      source = device.createBuffer({ size: input.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      output = device.createBuffer({ size: outputBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
      staging = device.createBuffer({ size: outputBytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
      stage = "SUBMISSION";
      let start = performance.now();
      device.queue.writeBuffer(source, 0, input);
      const writeBuffer = performance.now() - start;
      start = performance.now();
      const bindings = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [
        { binding: 0, resource: { buffer: source } }, { binding: 1, resource: { buffer: output } },
      ] });
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindings);
      pass.dispatchWorkgroups(groups);
      pass.end();
      encoder.copyBufferToBuffer(output, 0, staging, 0, outputBytes);
      device.queue.submit([encoder.finish()]);
      const submission = performance.now() - start;
      stage = "READBACK";
      start = performance.now();
      await until(staging.mapAsync(GPUMapMode.READ, 0, outputBytes), signal);
      const queueAndMap = performance.now() - start;
      start = performance.now();
      const mapped = staging.getMappedRange(0, outputBytes);
      // unmap() detaches the mapped buffer. Return an owned copy of just the output range.
      const values = nativeLittleEndian ? new Float32Array(mapped.slice(0)) : decodeLittleEndian(mapped, rows);
      const readCopy = performance.now() - start;
      return { values, timings: { writeBuffer, submission, queueAndMap, readCopy } };
    } catch {
      throw new ComputeError(stage);
    } finally {
      if (staging?.mapState === "mapped") staging.unmap();
      staging?.destroy();
      output?.destroy();
      source?.destroy();
    }
  }
}

function decodeLittleEndian(mapped: ArrayBuffer, rows: number): Float32Array<ArrayBuffer> {
  const view = new DataView(mapped);
  return Float32Array.from({ length: rows }, (_, i) => view.getFloat32(i * 4, true));
}

function adapterIdentity({ adapter }: Lease): Computation["adapter"] {
  return adapter && { vendor: adapter.vendor, architecture: adapter.architecture, fallback: adapter.fallback };
}
