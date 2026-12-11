import { compareGpuSquaredNorm, matchesCpuSquaredNorm } from "@rocket-laboratory/contracts/synthetic";
import { ExecutionError, modes, validId, validateRequest } from "./contracts";
import type { Capabilities, Completion, ComputeMode, CpuExecutor, CpuPath, Diagnostics, ErrorCode, FinalState,
  GpuExecutor, Path, Scope, Submission, TaskMetadata, TaskRequest, TaskState, Timing } from "./contracts";
import { decide, EligibilityRegistry, reservedFor, resources, sameBinding } from "./policy";
import type { Decision } from "./policy";

type Lane = "cpu" | "gpu";
type Values = Extract<Completion, { state: "COMPLETED" }>["values"];
type Options = {
  runId: string;
  mode?: ComputeMode;
  scope?: Scope;
  lowSpec?: boolean;
  capabilities: Omit<Capabilities, "gpuDevice" | "gpuStatus">;
  eligibility?: EligibilityRegistry;
  cpu: CpuExecutor;
  gpu: () => GpuExecutor;
};

type Job = {
  metadata: TaskMetadata;
  input: Float64Array<ArrayBuffer>;
  accepted: number;
  startedAt: number;
  queuedAt: number;
  deadline: number;
  timer: ReturnType<typeof setTimeout>;
  controller: AbortController;
  resolve: (outcome: Completion) => void;
  transitions: TaskState[];
  attempts: Path[];
  active: boolean;
  final: boolean;
  chosen: Decision | null;
  actual: Path | null;
  fallback: ErrorCode | null;
  queueMs: number;
  policyMs: number;
  inputValidationMs: number;
  inputSnapshotMs: number;
  verificationMs: number;
  timing: Timing;
  peakReserved: number;
  observedBytes: number | null;
  accuracy: Diagnostics["accuracy"];
};

const admissionLimit = 256;
const recentLimit = 12;
const highBurst = 2;
const now = () => performance.now();
const idle = (): Timing => ({ initializationMs: 0, transferMs: 0, executionMs: 0 });

export class ComputeManager {
  readonly mode: ComputeMode;
  readonly scope: Scope;
  readonly #registry: EligibilityRegistry;
  readonly #budget: ReturnType<typeof resources>;
  readonly #serial: boolean;
  #capabilities: Capabilities;
  #jobs = new Map<string, Job>();
  #waiting = new Set<Job>();
  #seen = new Set<string>();
  #lanes: Record<Lane, Job | null> = { cpu: null, gpu: null };
  #reserved = 0;
  #owned = 0;
  #scheduled = false;
  #closing: Promise<void> | null = null;
  #gpu: GpuExecutor | null = null;
  #recent: Diagnostics[] = [];
  #accepted = 0;
  #committed = 0;
  #high = 0;
  #cpuWarm: CpuPath | null = null;

  constructor(private readonly options: Options) {
    const mode = options.mode ?? "auto";
    const scope = options.scope ?? "product";
    if (!validId(options.runId) || !modes.includes(mode) || (scope !== "product" && scope !== "diagnostic")) {
      throw new TypeError("Invalid compute manager configuration");
    }
    this.mode = mode;
    this.scope = scope;
    this.#registry = options.eligibility ?? new EligibilityRegistry();
    this.#budget = resources(options.lowSpec === true);
    this.#serial = mode !== "hybrid" || options.lowSpec === true;
    this.#capabilities = { ...options.capabilities, lowSpec: options.lowSpec === true,
      poolCandidate: options.capabilities.poolCandidate && !options.lowSpec,
      simdCandidate: options.capabilities.simdCandidate && !options.lowSpec,
      gpuDevice: null, gpuStatus: options.capabilities.gpuApi ? "unprobed" : "unavailable" };
  }

  snapshot() {
    return { capabilities: structuredClone(this.#capabilities), queued: this.#waiting.size,
      ownedBytes: this.#owned, activeReservedBytes: this.#reserved, budget: { ...this.#budget },
      cpuTask: this.#lanes.cpu?.metadata.taskId ?? null, gpuTask: this.#lanes.gpu?.metadata.taskId ?? null,
      recent: this.#recent.slice() };
  }

  submit(request: TaskRequest): Submission {
    if (this.#closing) return { accepted: false, code: "CLOSED" };
    const startedAt = now();
    const metadata = validateRequest(request);
    if (!metadata) return { accepted: false, code: "INVALID_REQUEST" };
    const inputValidationMs = now() - startedAt;
    if (metadata.runId !== this.options.runId) return { accepted: false, code: "WRONG_RUN" };
    if (this.#seen.has(metadata.taskId)) return { accepted: false, code: "DUPLICATE_TASK" };
    if (this.#seen.size >= admissionLimit) return { accepted: false, code: "RUN_LIMIT" };
    if (this.#jobs.size >= this.#budget.maxJobs || metadata.resources.bytes + this.#owned > this.#budget.maxOwned) {
      return { accepted: false, code: "BACKPRESSURE" };
    }
    const deadline = startedAt + metadata.timeoutMs;
    const copyStart = now();
    const input = request.input.slice();
    const inputSnapshotMs = now() - copyStart;
    const accepted = ++this.#accepted;
    let resolve!: Job["resolve"];
    const result = new Promise<Completion>(done => { resolve = done; });
    const job: Job = {
      metadata, input, accepted, startedAt, queuedAt: now(), deadline, resolve,
      timer: setTimeout(() => this.#finish(job, "TIMED_OUT", "TIMED_OUT"), Math.max(0, deadline - now())),
      controller: new AbortController(), transitions: ["QUEUED"], attempts: [], active: false, final: false,
      chosen: null, actual: null, fallback: null, queueMs: 0, policyMs: 0, timing: idle(), peakReserved: 0,
      inputValidationMs, inputSnapshotMs, verificationMs: 0,
      observedBytes: null, accuracy: null,
    };
    this.#jobs.set(metadata.taskId, job);
    this.#seen.add(metadata.taskId);
    this.#owned += metadata.resources.bytes;
    this.#waiting.add(job);
    this.#schedule();
    return { accepted: true, sequence: accepted, result };
  }

  cancel(taskId: string): boolean {
    const job = this.#jobs.get(taskId);
    if (!job || job.final) return false;
    this.#finish(job, "CANCELLED", "CANCELLED");
    return true;
  }

  close(): Promise<void> {
    if (!this.#closing) {
      this.#closing = Promise.resolve().then(async () => {
        for (const job of this.#jobs.values()) this.#finish(job, "CANCELLED", "CLOSED");
        await Promise.allSettled([this.options.cpu.close(), this.#gpu?.close()]);
        for (const job of this.#jobs.values()) this.#release(job);
        this.#lanes = { cpu: null, gpu: null };
        this.#reserved = 0;
      });
    }
    return this.#closing;
  }

  #schedule(): void {
    if (this.#scheduled || this.#closing) return;
    this.#scheduled = true;
    queueMicrotask(() => {
      this.#scheduled = false;
      this.#drain();
    });
  }

  #drain(): void {
    if (this.#closing) return;
    while (this.#waiting.size > 0) {
      if (this.#serial && (this.#lanes.cpu || this.#lanes.gpu)) return;
      const ready: { job: Job; decision: Decision; lane: Lane; bytes: number }[] = [];
      // Recompute the two logical ready queues when an occupied lane releases.
      for (const job of this.#waiting) {
        if (job.active || !this.#current(job)) continue;
        const start = now();
        const rows = job.metadata.resources.rows;
        const gpuFits = this.#reserved + reservedFor("gpu", rows) <= this.#budget.maxReserved;
        let decision = job.fallback ? { path: "scalar", reason: "FALLBACK_CPU" } as const
          : decide(this.mode, this.scope, job.metadata, this.#capabilities, this.#registry, this.#lanes.gpu !== null,
            gpuFits, this.#cpuWarm);
        if (decision.path !== "gpu" && decision.path !== "scalar"
          && this.#reserved + reservedFor(decision.path, rows) > this.#budget.maxReserved) {
          decision = { path: "scalar", reason: decision.reason };
        }
        const lane = decision.path === "gpu" ? "gpu" : "cpu";
        const bytes = reservedFor(decision.path, rows);
        job.policyMs += now() - start;
        if (lane === "cpu" && !this.#capabilities.cpu) {
          this.#finish(job, "FAILED", "CPU_UNAVAILABLE");
          continue;
        }
        if (!this.#lanes[lane] && bytes + this.#reserved <= this.#budget.maxReserved) ready.push({ job, decision, lane, bytes });
      }
      if (!ready.length) return;
      ready.sort((a, b) => a.job.accepted - b.job.accepted);
      const high = ready.find(({ job }) => job.metadata.priority === "high");
      const normal = ready.find(({ job }) => job.metadata.priority === "normal");
      const selected = (this.#high < highBurst ? high ?? normal : normal ?? high)!;
      this.#high = selected.job.metadata.priority === "high" ? Math.min(this.#high + 1, highBurst) : 0;
      this.#start(selected.job, selected.decision, selected.lane, selected.bytes);
    }
  }

  #start(job: Job, decision: Decision, lane: Lane, reserved: number): void {
    this.#waiting.delete(job);
    job.queueMs += now() - job.queuedAt;
    job.chosen ??= decision;
    job.attempts.push(decision.path);
    job.active = true;
    job.transitions.push(lane === "gpu" ? "RUNNING_GPU" : "RUNNING_CPU");
    this.#lanes[lane] = job;
    this.#reserved += reserved;
    for (const active of Object.values(this.#lanes)) {
      if (active) active.peakReserved = Math.max(active.peakReserved, this.#reserved + this.#owned);
    }
    void this.#execute(job, decision).finally(() => {
      if (this.#lanes[lane] === job) {
        this.#lanes[lane] = null;
        this.#reserved -= reserved;
      }
      job.active = false;
      if (job.final) this.#release(job);
      this.#schedule();
    });
  }

  async #execute(job: Job, decision: Decision): Promise<void> {
    const signal = job.controller.signal;
    try {
      let values: Values;
      if (decision.path === "gpu") {
        const gpu = this.#gpu ??= this.options.gpu();
        const prepared = await gpu.prepare(signal);
        if (!this.#current(job)) return;
        job.timing.initializationMs += prepared.initializationMs;
        this.#capabilities = { ...this.#capabilities, gpuStatus: "ready", gpuDevice: prepared.binding };
        if (!sameBinding(decision.record?.binding, prepared.binding)) throw new ExecutionError("GPU_GENERATION");
        if (this.scope === "product" && !this.#registry.matching("gpu", this.scope, this.#capabilities, job.metadata)
          .some(record => record.id === decision.record?.id)) throw new ExecutionError("GPU_GENERATION");
        const result = await gpu.execute(prepared.binding, job.input, signal);
        if (!this.#current(job)) return;
        if (!sameBinding(result.binding, prepared.binding)) throw new ExecutionError("GPU_GENERATION");
        if (result.observedBytes > job.metadata.resources.rows * 16) throw new ExecutionError("GPU_RESOURCE");
        values = result.values;
        this.#recordExecution(job, "gpu", result.timing, result.observedBytes);
        const verifyAt = now();
        const summary = values instanceof Float32Array && compareGpuSquaredNorm(job.input, values);
        job.verificationMs += now() - verifyAt;
        if (!summary) throw new ExecutionError("ACCURACY");
        job.accuracy = Object.freeze(summary);
      } else {
        const result = await this.options.cpu.execute(decision.path, job.input, signal);
        if (!this.#current(job)) return;
        values = result.values;
        this.#cpuWarm = result.path;
        this.#recordExecution(job, result.path, result.timing, result.observedBytes);
        if (result.observedBytes > this.#budget.cpuWasmCeiling) throw new ExecutionError("CPU_FAILURE");
        const verifyAt = now();
        const verified = values instanceof Float64Array && matchesCpuSquaredNorm(job.input, values);
        job.verificationMs += now() - verifyAt;
        if (!verified) throw new ExecutionError("ACCURACY");
        job.accuracy = "exact-f64";
      }
      if (this.#current(job)) this.#finish(job, "COMPLETED", values);
    } catch (error) {
      if (!this.#current(job)) return;
      const code = error instanceof ExecutionError ? error.code : decision.path === "gpu" ? "GPU_KERNEL" : "CPU_FAILURE";
      if (decision.path === "gpu") {
        if (code === "GPU_LOST" || code === "GPU_TIMEOUT") this.#capabilities = { ...this.#capabilities, gpuStatus: "lost", gpuDevice: null };
        else if (code === "GPU_GENERATION" || code === "ACCURACY") this.#capabilities = { ...this.#capabilities, gpuStatus: "rejected" };
        else if (code === "GPU_UNAVAILABLE" || code === "GPU_INIT") this.#capabilities = { ...this.#capabilities, gpuStatus: "unavailable" };
        if (job.metadata.allowCpuFallback && this.#capabilities.cpu && !job.fallback && code !== "CANCELLED") {
          job.fallback = code;
          job.actual = null;
          job.transitions.push("FALLBACK");
          job.queuedAt = now();
          this.#waiting.add(job);
          return;
        }
      }
      this.#finish(job, code === "CANCELLED" ? "CANCELLED" : "FAILED", code);
    }
  }

  #recordExecution(job: Job, path: Path, timing: Timing, bytes: number): void {
    job.actual = path;
    job.transitions.push("VALIDATING");
    job.observedBytes = bytes;
    job.timing.initializationMs += timing.initializationMs;
    job.timing.transferMs += timing.transferMs;
    job.timing.executionMs += timing.executionMs;
  }

  #current(job: Job): boolean {
    if (job.final) return false;
    if (now() < job.deadline) return true;
    this.#finish(job, "TIMED_OUT", "TIMED_OUT");
    return false;
  }

  #finish(job: Job, state: "COMPLETED", values: Values): void;
  #finish(job: Job, state: Exclude<FinalState, "COMPLETED">, code: ErrorCode): void;
  #finish(job: Job, state: FinalState, result: Values | ErrorCode): void {
    if (job.final) return;
    job.final = true;
    clearTimeout(job.timer);
    if (this.#waiting.delete(job)) job.queueMs += now() - job.queuedAt;
    if (state !== "COMPLETED") job.controller.abort();
    job.transitions.push(state);
    const diagnostics: Diagnostics = Object.freeze({
      mode: this.mode, runId: job.metadata.runId, taskId: job.metadata.taskId, acceptedSequence: job.accepted,
      resultSequence: ++this.#committed, state, transitions: Object.freeze(job.transitions.slice()),
      requestedPath: job.chosen?.path ?? null, attemptedPaths: Object.freeze(job.attempts.slice()),
      actualPath: state === "COMPLETED" ? job.actual : null,
      evidenceId: job.chosen?.record?.id ?? null, reason: job.chosen?.reason ?? null, fallback: job.fallback,
      queueMs: job.queueMs, policyMs: job.policyMs, totalMs: now() - job.startedAt, timing: Object.freeze({ ...job.timing }),
      ownedInputBytes: job.metadata.resources.bytes, peakReservedBytes: job.peakReserved,
      observedExecutorBytes: job.observedBytes, accuracy: job.accuracy,
      inputValidationMs: job.inputValidationMs, inputSnapshotMs: job.inputSnapshotMs, verificationMs: job.verificationMs,
    });
    if (this.#recent.length >= recentLimit) this.#recent.shift();
    this.#recent.push(diagnostics);
    if (state === "COMPLETED") job.resolve({ state, values: result as Values, diagnostics });
    else job.resolve({ state, code: result as ErrorCode, diagnostics });
    if (!job.active) this.#release(job);
    this.#schedule();
  }

  #release(job: Job): void {
    if (this.#jobs.delete(job.metadata.taskId)) this.#owned -= job.metadata.resources.bytes;
  }
}
