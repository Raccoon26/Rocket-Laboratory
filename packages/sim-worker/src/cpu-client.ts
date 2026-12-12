import { CPU_VERSION, MAX_BATCH_ROWS, cpuCommand, cpuFault, cpuResponse } from "@rocket-laboratory/contracts/cpu";
import type { Capabilities, CommandBody, CpuCommand, CpuFault, CpuState, ResponseBody, RunConfig, Snapshot, Terminal } from "@rocket-laboratory/contracts/cpu";
import type { EnvironmentRequest } from "@rocket-laboratory/contracts/environment";
import type { InputCommand } from "@rocket-laboratory/contracts/inputs";

type MessageKind = "ack" | "snapshot" | "batch" | "environment" | "input";
type Reply<K extends MessageKind> = Extract<ResponseBody, { kind: K }>;
type Pending = {
  accept(body: ResponseBody): void;
  reject(error: CpuRuntimeError): void;
};
type Active = { id: string; resolve(result: Terminal): void; observe?: ((snapshot: Snapshot) => void) | undefined };
export type BatchResult = Omit<Reply<"batch">, "kind" | "output"> & { values: Float64Array };
export type EnvironmentResult = Omit<Reply<"environment">, "kind">;
export type InputResult = Omit<Reply<"input">, "kind">;

const requestTimeoutMs = 5_000;
const runTimeoutMs = 30_000;

export class CpuRuntimeError extends Error {
  constructor(readonly details: CpuFault) {
    super(details.kind);
    this.name = "CpuRuntimeError";
  }
}

export class CpuWorker {
  #worker: Worker | null = null;
  #state: CpuState = "UNINITIALIZED";
  #runId = "";
  #sent = 0;
  #received = 0;
  #last: Snapshot | null = null;
  #pending = new Map<string, Pending>();
  #active: Active | null = null;
  #watchdog: ReturnType<typeof setTimeout> | undefined;

  get state(): CpuState { return this.#state; }
  get runId(): string { return this.#runId; }

  async initialize(simd = false): Promise<Capabilities> {
    if (this.#worker && this.#state !== "FAILED" && this.#state !== "DISPOSED") {
      throw new CpuRuntimeError(cpuFault("InvalidTransition", "INVALID_PAYLOAD", "state"));
    }
    this.#stop("FAILED", cpuFault("Reinitialized", "INVALID_PAYLOAD", "worker"));
    this.#runId = crypto.randomUUID();
    const generation = this.#runId;
    this.#sent = this.#received = 0;
    this.#last = null;
    this.#state = "INITIALIZING";
    try {
      const worker = new Worker(new URL("./cpu.worker.ts", import.meta.url), { type: "module" });
      this.#worker = worker;
      worker.onmessage = (event: MessageEvent<unknown>) => {
        if (this.#worker === worker) this.#receive(event.data);
      };
      worker.onerror = worker.onmessageerror = () => {
        if (this.#worker === worker) this.#stop("FAILED", cpuFault("WorkerError", "NUMERIC_ERROR", "worker"));
      };
      const response = await this.#request({ kind: "init", simd }, "ack");
      if (response.state !== "READY" || !response.capabilities?.scalar) {
        throw new CpuRuntimeError(cpuFault("InvalidHandshake", "INVALID_PAYLOAD", "capabilities"));
      }
      return response.capabilities;
    } catch (error) {
      if (this.#runId === generation && this.#state === "INITIALIZING") {
        this.#stop("FAILED", cpuFault("InitializationFailed", "INVALID_PAYLOAD", "worker"));
      }
      throw error;
    }
  }

  async run(config: RunConfig, observe?: (snapshot: Snapshot) => void): Promise<Terminal> {
    if (this.#active || this.#state !== "READY") {
      throw new CpuRuntimeError(cpuFault("InvalidTransition", "INVALID_PAYLOAD", "state"));
    }
    const id = "c" + (this.#sent + 1);
    const finished = this.#track(id, observe);
    try {
      await this.#request({ kind: "run", config, ...(observe && { observe: true as const }) }, "ack");
    } catch (error) {
      // A dead Worker has already completed the active promise with a forced report.
      if (this.#untrack(id)) throw error;
    }
    return finished;
  }

  #track(id: string, observe?: (snapshot: Snapshot) => void): Promise<Terminal> {
    return new Promise((resolve) => { this.#active = { id, resolve, observe }; });
  }

  #untrack(id: string): boolean {
    if (this.#active?.id !== id) return false;
    this.#active = null;
    return true;
  }

  async pause(): Promise<void> { await this.#request({ kind: "pause" }, "ack"); }
  async resume(): Promise<void> { await this.#request({ kind: "resume" }, "ack"); }
  async cancel(): Promise<void> { await this.#request({ kind: "cancel" }, "ack"); }

  async checkpoint(): Promise<Snapshot | null> {
    return (await this.#request({ kind: "checkpoint" }, "snapshot")).last;
  }

  async poll(): Promise<Snapshot | null> {
    return (await this.#request({ kind: "poll" }, "snapshot")).last;
  }

  async batch(values: Float64Array<ArrayBuffer>, mode: "scalar" | "auto" = "scalar"): Promise<BatchResult> {
    const input = values.buffer;
    const rows = values.length / 2;
    if (values.byteOffset !== 0 || values.byteLength !== input.byteLength) {
      throw new CpuRuntimeError(cpuFault("BatchOwnership", "INVALID_PAYLOAD", "input"));
    }
    if (this.#state !== "READY") throw new CpuRuntimeError(cpuFault("InvalidTransition", "INVALID_PAYLOAD", "state"));
    const response = await this.#request({ kind: "batch", input, mode }, "batch", [input]);
    if (response.output.byteLength !== rows * 8) {
      this.#stop("FAILED", cpuFault("InvalidBatchResponse", "INVALID_PAYLOAD", "output"));
      throw new CpuRuntimeError(cpuFault("InvalidBatchResponse", "INVALID_PAYLOAD", "output"));
    }
    return { values: new Float64Array(response.output), mode: response.mode, copyMs: response.copyMs,
      computeMs: response.computeMs, memoryBytes: response.memoryBytes };
  }

  async queryEnvironment(query: EnvironmentRequest): Promise<EnvironmentResult> {
    if (this.#state !== "READY" || this.#active) {
      throw new CpuRuntimeError(cpuFault("InvalidTransition", "INVALID_PAYLOAD", "state"));
    }
    const requestedKind = query?.body?.kind;
    const reply = await this.#request({ kind: "environment", query }, "environment");
    if (reply.value.kind !== requestedKind) {
      const fault = cpuFault("UnexpectedReply", "INVALID_PAYLOAD", "environment");
      this.#stop("FAILED", fault);
      throw new CpuRuntimeError(fault);
    }
    const { value, computeMs, wireBytes, memoryBytes } = reply;
    return { value, computeMs, wireBytes, memoryBytes };
  }

  async queryInputs(query: InputCommand): Promise<InputResult> {
    if (this.#state !== "READY" || this.#active) {
      throw new CpuRuntimeError(cpuFault("InvalidTransition", "INVALID_PAYLOAD", "state"));
    }
    const { value, computeMs, wireBytes, memoryBytes } = await this.#request({ kind: "input", query }, "input");
    const matching = query.kind === "catalog" ? value.kind === "catalog" && value.value.profile === query.profile
      : query.kind === "query" ? value.kind === "sample"
      : value.kind === "accepted" && value.value.snapshot.profile === query.snapshot.profile
        && value.value.snapshot.modelId === query.snapshot.modelId && value.value.snapshot.modelVersion === query.snapshot.modelVersion;
    if (!matching) throw new CpuRuntimeError(cpuFault("UnexpectedReply", "INVALID_PAYLOAD", "inputs"));
    return { value, computeMs, wireBytes, memoryBytes };
  }

  async dispose(): Promise<void> {
    try {
      if (this.#worker) await this.#request({ kind: "close" }, "ack");
    } finally {
      this.#stop("DISPOSED", cpuFault("Disposed", "INVALID_PAYLOAD", "worker"));
    }
  }

  terminate(): void {
    this.#stop("DISPOSED", cpuFault("Terminated", "INVALID_PAYLOAD", "worker"));
  }

  #request<K extends MessageKind>(body: CommandBody, expected: K, transfers: Transferable[] = []): Promise<Reply<K>> {
    const worker = this.#worker;
    const seq = this.#sent + 1;
    const command: CpuCommand = { protocolVersion: CPU_VERSION, runId: this.#runId, commandId: "c" + seq, seq, body };
    const fail = (kind: string) => new CpuRuntimeError(cpuFault(kind, "INVALID_PAYLOAD", "command"));
    if (!worker || !cpuCommand(command)) return Promise.reject(fail("InvalidCommand"));
    if (this.#pending.size >= 4 || (["batch", "environment", "input"].includes(body.kind) && this.#pending.size > 0)) {
      return Promise.reject(fail("Backpressure"));
    }
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => this.#stop("FAILED", cpuFault("RequestTimeout", "NUMERIC_ERROR", "worker")), requestTimeoutMs);
      this.#pending.set(command.commandId, {
        accept: (reply) => {
          clearTimeout(timeout);
          if (reply.kind === "rejected") reject(new CpuRuntimeError(reply.error));
          else if (reply.kind === expected) resolve(reply as Reply<K>);
          else {
            reject(fail("UnexpectedReply"));
            this.#stop("FAILED", cpuFault("UnexpectedReply", "INVALID_PAYLOAD", "command"));
          }
        },
        reject: (error) => { clearTimeout(timeout); reject(error); },
      });
      try {
        worker.postMessage(command, transfers);
        this.#sent = seq;
      } catch {
        this.#stop("FAILED", cpuFault("WorkerDispatch", "INVALID_PAYLOAD", "command"));
      }
    });
  }

  #receive(data: unknown): void {
    const response = cpuResponse(data);
    if (!response || response.runId !== this.#runId || response.seq <= this.#received) return;
    if (response.seq !== this.#received + 1) {
      this.#stop("FAILED", cpuFault("ReplySequence", "INVALID_SEQUENCE", "seq"));
      return;
    }
    this.#received = response.seq;
    const { body, commandId } = response;
    if (body.kind === "report") {
      if (this.#active?.id !== commandId) return;
      this.#state = body.result.state;
      this.#last = body.result.last;
      this.#active.resolve(body.result);
      this.#active = null;
      this.#armWatchdog();
      return;
    }
    if (body.kind === "snapshot" && body.state === "RUNNING" && body.last && this.#active?.id === commandId && this.#active.observe) {
      this.#last = body.last;
      this.#active.observe(body.last);
      return;
    }
    const pending = this.#pending.get(commandId);
    if (!pending) return;
    this.#pending.delete(commandId);
    if (body.kind === "snapshot") this.#last = body.last;
    if (body.kind === "ack") {
      this.#state = body.state;
      this.#armWatchdog();
    }
    pending.accept(body);
  }

  #armWatchdog(): void {
    clearTimeout(this.#watchdog);
    if (this.#state === "RUNNING") {
      this.#watchdog = setTimeout(() => this.#stop("FAILED", cpuFault("RunTimeout", "NUMERIC_ERROR", "worker")), runTimeoutMs);
    }
  }

  #stop(state: "FAILED" | "DISPOSED", error: CpuFault): void {
    const worker = this.#worker;
    this.#worker = null;
    if (worker) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
    }
    clearTimeout(this.#watchdog);
    this.#state = state;
    for (const pending of this.#pending.values()) pending.reject(new CpuRuntimeError(error));
    this.#pending.clear();
    this.#active?.resolve({ state: state === "DISPOSED" ? "CANCELLED" : "FAILED", last: this.#last,
      error: state === "DISPOSED" ? null : error, forced: true });
    this.#active = null;
  }
}

export class CpuPool {
  #workers: CpuWorker[] = [];
  #busy = false;
  #generation = 0;
  #parallelFaster = false;
  #ready = false;

  get size(): number { return this.#workers.length; }
  get automaticParallel(): boolean { return this.#parallelFaster; }

  async initialize(simd = false): Promise<void> {
    if (this.size || this.#busy) throw new CpuRuntimeError(cpuFault("PoolBusy", "INVALID_PAYLOAD", "pool"));
    const generation = ++this.#generation;
    const primary = new CpuWorker();
    this.#workers = [primary];
    try {
      const caps = await primary.initialize(simd);
      if (generation !== this.#generation) return;
      if (caps.isolated && caps.sharedBuffer && crossOriginIsolated && navigator.hardwareConcurrency >= 3) {
        const secondary = new CpuWorker();
        this.#workers.push(secondary);
        // The scalar primary remains available if the optional sibling fails.
        try {
          await secondary.initialize(simd);
          const pairs = () => Float64Array.from({ length: MAX_BATCH_ROWS * 2 }, (_, i) => (i % 65) / 8);
          const scalarInput = pairs();
          const parallelInput = pairs();
          const start = performance.now();
          const scalar = await primary.batch(scalarInput);
          const scalarMs = performance.now() - start;
          const splitStart = performance.now();
          const split = await this.#split(primary, secondary, parallelInput, "scalar");
          const splitMs = performance.now() - splitStart;
          if (!scalar.values.every((value, index) => value === split.values[index])) throw new Error("Pool parity failure.");
          if (generation === this.#generation) {
            this.#parallelFaster = scalarMs >= 4 && splitMs <= scalarMs * 0.85;
          }
        }
        catch {
          secondary.terminate();
          if (generation === this.#generation) this.#workers.pop();
        }
      }
      if (generation === this.#generation) {
        if (primary.state !== "READY") throw new CpuRuntimeError(cpuFault("PoolPrimaryFailed", "NUMERIC_ERROR", "pool"));
        this.#ready = true;
      }
    } catch (error) {
      if (generation === this.#generation) this.dispose();
      throw error;
    }
  }

  async batch(values: Float64Array<ArrayBuffer>, mode: "scalar" | "auto" = "scalar", parallel: boolean | "auto" = "auto") {
    const [primary, secondary] = this.#workers;
    const rows = values.length / 2;
    if (!this.#ready || this.#busy || !primary || primary.state !== "READY" || values.byteOffset !== 0
      || values.byteLength !== values.buffer.byteLength || rows < 1 || rows > MAX_BATCH_ROWS || !Number.isInteger(rows)) {
      throw new CpuRuntimeError(cpuFault("PoolInputOrBackpressure", "INVALID_PAYLOAD", "pool"));
    }
    const generation = this.#generation;
    this.#busy = true;
    try {
      if (!(parallel === true || (parallel === "auto" && this.#parallelFaster)) || rows < 32_768 || !secondary) {
        const result = await primary.batch(values, mode);
        return { ...result, workers: 1 };
      }
      return await this.#split(primary, secondary, values, mode);
    } catch (error) {
      if (generation === this.#generation && secondary) this.dispose();
      throw error;
    } finally {
      if (generation === this.#generation) this.#busy = false;
    }
  }

  async #split(primary: CpuWorker, secondary: CpuWorker, values: Float64Array<ArrayBuffer>, mode: "scalar" | "auto") {
    const rows = values.length / 2;
    const split = Math.ceil(rows / 2);
    const pieces = [[0, split], [split, rows]] as const;
    const inputs = pieces.map(([first, end]) => {
      const partition = new Float64Array((end - first) * 2);
      partition.set(values.subarray(first, end));
      partition.set(values.subarray(rows + first, rows + end), end - first);
      return partition;
    });
    const [a, b] = await Promise.all([primary.batch(inputs[0]!, mode), secondary.batch(inputs[1]!, mode)]);
    const output = new Float64Array(rows);
    output.set(a.values);
    output.set(b.values, split);
    return { values: output, mode: a.mode === b.mode ? a.mode : "mixed" as const,
      computeMs: Math.max(a.computeMs, b.computeMs), copyMs: a.copyMs + b.copyMs,
      memoryBytes: a.memoryBytes + b.memoryBytes, workers: 2 };
  }

  dispose(): void {
    this.#generation++;
    for (const worker of this.#workers) worker.terminate();
    this.#workers = [];
    this.#busy = false;
    this.#ready = false;
    this.#parallelFaster = false;
  }
}
