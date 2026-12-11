import { probeBudget } from "./capabilities";

// The DOM library exposes WebGPU interfaces but omits these Web IDL namespaces.
declare const GPUBufferUsage: Readonly<{ STORAGE: number; COPY_SRC: number; COPY_DST: number; MAP_READ: number }>;
declare const GPUMapMode: Readonly<{ READ: number }>;

const source = `
@group(0) @binding(0) var<storage, read_write> results: array<u32, 4>;

@compute @workgroup_size(4)
fn synthetic(@builtin(local_invocation_index) i: u32) {
  results[i] = i * i + 3u * i + 7u;
}
`;
const reference = [7, 11, 17, 25] as const;

export type ProbePhase = "shader" | "pipeline" | "dispatch" | "readback";
export type ProbeIssue = "SHADER_COMPILATION" | "PIPELINE_CREATION" | "PROBE_EXECUTION" | "PROBE_VALIDATION" | "REFERENCE_MISMATCH";

export class ProbeError extends Error {
  constructor(readonly code: ProbeIssue) { super(code); }
}

export function until<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    void promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

export async function probeDevice(
  device: GPUDevice,
  signal: AbortSignal,
  measure: (phase: ProbePhase, ms: number) => void,
): Promise<void> {
  let output: GPUBuffer | undefined;
  let copied: GPUBuffer | undefined;
  let stage: ProbeIssue = "SHADER_COMPILATION";
  let failure: ProbeError | undefined;
  let validationError: GPUError | null;
  device.pushErrorScope("validation");
  try {
    let start = performance.now();
    const shader = device.createShaderModule({ code: source });
    const compilation = await until(shader.getCompilationInfo(), signal);
    measure("shader", performance.now() - start);
    if (compilation.messages.some((message) => message.type === "error")) throw new ProbeError(stage);

    stage = "PIPELINE_CREATION";
    start = performance.now();
    const pipeline = await until(device.createComputePipelineAsync({
      layout: "auto", compute: { module: shader, entryPoint: "synthetic" },
    }), signal);
    measure("pipeline", performance.now() - start);

    stage = "PROBE_EXECUTION";
    const size = probeBudget.bufferBytes;
    start = performance.now();
    output = device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    copied = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const bindings = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: output } }],
    });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindings);
    pass.dispatchWorkgroups(probeBudget.workgroups);
    pass.end();
    encoder.copyBufferToBuffer(output, 0, copied, 0, size);
    device.queue.submit([encoder.finish()]);
    measure("dispatch", performance.now() - start);

    start = performance.now();
    await until(copied.mapAsync(GPUMapMode.READ, 0, size), signal);
    const result = new Uint32Array(copied.getMappedRange(0, size));
    if (result.length !== reference.length || !reference.every((value, index) => result[index] === value)) {
      throw new ProbeError("REFERENCE_MISMATCH");
    }
    measure("readback", performance.now() - start);
  } catch (error) {
    failure = error instanceof ProbeError ? error : new ProbeError(stage);
  } finally {
    if (copied?.mapState === "mapped") copied.unmap();
    copied?.destroy();
    output?.destroy();
    validationError = await until(device.popErrorScope(), signal);
  }
  if (validationError) throw new ProbeError("PROBE_VALIDATION");
  if (failure) throw failure;
}
