import type { Computation, PreparedDevice } from "./compute";
import { ComputeError, rowsFor, squaredNorm } from "./kernels";
import type { ErrorCode } from "./kernels";

export { ComputeError, squaredNorm } from "./kernels";
export type { Computation } from "./compute";

export type WorkerReply = { v: 1; kind: "result"; id: number; result: Computation }
  | { v: 1; kind: "ready"; id: number; report: PreparedDevice }
  | { v: 1; kind: "failure"; id: number; code: ErrorCode }
  | { v: 1; kind: "closed" };
type Options = { recover?: boolean; signal?: AbortSignal; prepared?: ReadyComputation };
type Command = { kind: "prepare"; recover: boolean } |
  { kind: "run"; kernel: typeof squaredNorm; input: ArrayBuffer; recover: boolean; generation?: number };
type Pending = {
  id: number;
  rows: number | null;
  cancelled: boolean;
  start: number;
  release(): void;
  resolve(value: TimedComputation | ReadyComputation): void;
  reject(error: ComputeError): void;
};
export type TimedComputation = Computation & { wallMs: number; boundaryMs: number };
export type ReadyComputation = PreparedDevice & { epoch: number; wallMs: number };

export class GpuComputeWorker {
  #worker: Worker | null = null;
  #nextId = 0;
  #epoch = 0;
  #pending: Pending | null = null;
  #closed = false;
  #ackClose: (() => void) | null = null;

  constructor(private readonly createWorker = () => new Worker(new URL("./compute.worker.ts", import.meta.url), { type: "module" })) {}

  #assertIdle(signal?: AbortSignal): void {
    if (this.#closed) throw new ComputeError("DISPOSED");
    if (this.#pending) throw new ComputeError("BUSY");
    if (signal?.aborted) throw new ComputeError("CANCELLED");
  }

  async prepare({ signal, recover = false }: Omit<Options, "prepared"> = {}): Promise<ReadyComputation> {
    this.#assertIdle(signal);
    const report = await this.#request({ kind: "prepare", recover }, null, performance.now(), signal);
    if (!("epoch" in report)) throw new ComputeError("WORKER_FAILURE");
    return report;
  }

  async run(input: Float64Array<ArrayBuffer>, { signal, recover = false, prepared }: Options = {}): Promise<TimedComputation> {
    this.#assertIdle(signal);
    if (prepared && (!this.#worker || prepared.epoch !== this.#epoch)) throw new ComputeError("DEVICE_LOST");
    if (!(input.buffer instanceof ArrayBuffer) || input.byteOffset !== 0 || input.byteLength !== input.buffer.byteLength) {
      throw new ComputeError("INVALID_INPUT");
    }
    const rows = rowsFor(input.buffer);
    const start = performance.now();
    // The caller's f64 input stays available to the CPU fallback.
    const copy = input.slice().buffer;
    const result = await this.#request({ kind: "run", kernel: squaredNorm, recover, input: copy,
      ...(prepared ? { generation: prepared.generation } : {}) }, rows, start, signal, [copy]);
    if (!("values" in result)) throw new ComputeError("WORKER_FAILURE");
    return result;
  }

  #request(command: Command, rows: number | null, start: number, signal?: AbortSignal,
    transfer: Transferable[] = []): Promise<TimedComputation | ReadyComputation> {
    const worker = this.#worker ?? this.#open();
    const id = ++this.#nextId;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        const reason = this.#pending?.cancelled ? "CANCELLED" : "TIMEOUT";
        this.#terminate(reason);
      }, 16_000);
      const abort = () => {
        if (this.#pending?.id !== id) return;
        this.#pending.cancelled = true;
        try { worker.postMessage({ v: 1, kind: "cancel", id }); }
        catch { this.#terminate("CANCELLED"); }
      };
      this.#pending = { id, rows, start, cancelled: false, resolve, reject,
        release: () => { clearTimeout(timeout); signal?.removeEventListener("abort", abort); } };
      signal?.addEventListener("abort", abort, { once: true });
      try { worker.postMessage({ v: 1, id, ...command }, transfer); }
      catch { this.#terminate("WORKER_FAILURE"); }
    });
  }

  async dispose(): Promise<void> {
    if (this.#closed) return;
    this.#closed = true;
    const worker = this.#worker;
    if (!worker) return;
    this.#finish("DISPOSED");
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => { this.#ackClose?.(); }, 750);
      this.#ackClose = () => { clearTimeout(timer); resolve(); };
      try { worker.postMessage({ v: 1, kind: "close" }); }
      catch { this.#ackClose(); }
    });
    this.#terminate("DISPOSED");
  }

  #open(): Worker {
    let worker: Worker;
    try { worker = this.createWorker(); }
    catch { throw new ComputeError("GPU_UNAVAILABLE"); }
    const epoch = ++this.#epoch;
    worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
      if (worker !== this.#worker || data?.v !== 1) return;
      if (data.kind === "closed") { this.#ackClose?.(); return; }
      const pending = this.#pending;
      if (!pending || data.id !== pending.id) return;
      if (pending.cancelled) { this.#finish("CANCELLED"); return; }
      if (data.kind === "failure") { this.#finish(data.code); return; }
      const wallMs = performance.now() - pending.start;
      if (data.kind === "ready") {
        if (pending.rows !== null || !Number.isSafeInteger(data.report?.generation) || data.report.generation < 1) {
          this.#terminate("WORKER_FAILURE");
          return;
        }
        this.#pending = null;
        pending.release();
        pending.resolve({ ...data.report, wallMs, epoch });
        return;
      }
      const result = data.result;
      if (result?.kernel !== squaredNorm || result.precision !== "f32" || !(result.values instanceof Float32Array)
        || result.values.length !== pending.rows || result.generation < 1) {
        this.#terminate("WORKER_FAILURE");
        return;
      }
      this.#pending = null;
      pending.release();
      pending.resolve({ ...result, wallMs, boundaryMs: Math.max(0, wallMs - result.timings.workerTotal) });
    };
    worker.onerror = worker.onmessageerror = () => { if (worker === this.#worker) this.#terminate("WORKER_FAILURE"); };
    this.#worker = worker;
    return worker;
  }

  #finish(code: ErrorCode): void {
    const pending = this.#pending;
    this.#pending = null;
    pending?.release();
    pending?.reject(new ComputeError(code));
  }

  #terminate(code: ErrorCode): void {
    const worker = this.#worker;
    this.#worker = null;
    if (worker) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
    }
    this.#ackClose?.();
    this.#ackClose = null;
    this.#finish(code);
  }
}

// Explicit experimental entry point. The caller supplies the existing CPU implementation;
// no application scheduler or scientific state is involved.
export async function computeWithCpuFallback(
  gpu: GpuComputeWorker,
  input: Float64Array<ArrayBuffer>,
  scalar: (input: Float64Array<ArrayBuffer>) => Promise<Float64Array>,
  { requireF64 = false, signal }: { requireF64?: boolean; signal?: AbortSignal } = {},
) {
  if (signal?.aborted) throw new ComputeError("CANCELLED");
  let reason: ErrorCode | "F64_REQUIRED" = "F64_REQUIRED";
  if (!requireF64) {
    try {
      const result = await gpu.run(input, signal ? { signal } : {});
      return { backend: "gpu", result, values: result.values } as const;
    } catch (error) {
      if (!(error instanceof ComputeError) || error.code === "CANCELLED" || error.code === "DISPOSED"
        || error.code === "BUSY" || error.code === "INVALID_INPUT") throw error;
      reason = error.code;
    }
  }
  if (signal?.aborted) throw new ComputeError("CANCELLED");
  const values = await scalar(input);
  if (signal?.aborted) throw new ComputeError("CANCELLED");
  return { backend: "cpu", reason, values } as const;
}
