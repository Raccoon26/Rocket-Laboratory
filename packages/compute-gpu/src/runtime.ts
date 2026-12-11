import { adapterCapabilities, capabilities, supportsProbe } from "./capabilities";
import type { AdapterCapabilities, GpuCapabilities } from "./capabilities";
import { ProbeError, probeDevice, until } from "./probe";
import type { ProbeIssue, ProbePhase } from "./probe";

export type PowerPreference = "default" | GPUPowerPreference;
type GpuState = "UNINITIALIZED" | "DETECTING" | "UNSUPPORTED" | "ADAPTER_UNAVAILABLE" | "INITIALIZING"
  | "READY" | "PROBE_FAILED" | "DEVICE_LOST" | "FAILED" | "DISPOSED";
type Phase = "detection" | "adapter" | "device" | "probe" | "lifecycle";
type Issue = ProbeIssue | "INSECURE_CONTEXT" | "API_UNAVAILABLE" | "DETECTION_FAILED" | "ADAPTER_MISSING"
  | "ADAPTER_REQUEST_FAILED" | "DEVICE_REQUEST_FAILED" | "LIMIT_UNAVAILABLE"
  | "INITIALIZATION_TIMEOUT" | "DEVICE_LOST" | "UNSCOPED_ERROR" | "REQUEST_STILL_PENDING" | "RETRY_LIMIT" | "DISPOSED";
type Timings = Partial<Record<"detection" | "adapter" | "device" | "probe" | "total" | "dispose" | ProbePhase, number>>;

export type GpuReport = Readonly<{
  state: GpuState;
  generation: number;
  scope: "window" | "dedicated-worker";
  preference: PowerPreference;
  secure: boolean | null;
  api: boolean | null;
  adapter: AdapterCapabilities | null;
  device: GpuCapabilities | null;
  lossObservable: boolean;
  probe: "NOT_RUN" | "PASSED" | "FAILED";
  fault: { readonly code: Issue; readonly phase: Phase } | null;
  timings: Readonly<Timings>;
}>;

type Environment = {
  scope: GpuReport["scope"];
  secure(): boolean;
  gpu(): Pick<GPU, "requestAdapter"> | undefined;
};
type Attempt = {
  report: GpuReport;
  phase: Phase;
  controller: AbortController;
  device: GPUDevice | null;
  onError: (() => void) | null;
  task: Promise<GpuReport> | null;
};

const maxAttempts = 3;

function emptyReport(scope: GpuReport["scope"], generation: number, preference: PowerPreference): GpuReport {
  return { state: "UNINITIALIZED", generation, scope, preference, secure: null, api: null, adapter: null,
    device: null, lossObservable: false, probe: "NOT_RUN", fault: null, timings: {} };
}

export class GpuRuntime {
  #attempt: Attempt | null = null;
  #generation = 0;
  #pendingNativeRequest = false;

  constructor(private readonly environment: Environment, private readonly timeoutMs = 8_000) {}

  get report(): GpuReport {
    return structuredClone(this.#attempt?.report ?? emptyReport(this.environment.scope, 0, "default"));
  }

  deviceLease() {
    const attempt = this.#attempt;
    if (attempt?.report.state !== "READY" || !attempt.device || attempt.controller.signal.aborted) return null;
    return { device: attempt.device, signal: attempt.controller.signal, generation: attempt.report.generation,
      adapter: attempt.report.adapter };
  }

  initialize(preference: PowerPreference = "default"): Promise<GpuReport> {
    return this.#attempt?.task ?? (this.#attempt ? Promise.resolve(this.report) : this.#start(preference));
  }

  recover(preference: PowerPreference = this.#attempt?.report.preference ?? "default"): Promise<GpuReport> {
    if (this.#attempt?.task || this.#attempt?.report.state === "READY") return this.initialize(preference);
    if (this.#pendingNativeRequest || this.#generation >= maxAttempts) {
      return Promise.resolve({ ...this.report, fault: {
        code: this.#pendingNativeRequest ? "REQUEST_STILL_PENDING" : "RETRY_LIMIT", phase: "lifecycle",
      } });
    }
    return this.#start(preference);
  }

  dispose(): GpuReport {
    if (!this.#attempt) {
      this.#attempt = this.#newAttempt("default");
    }
    this.#stop(this.#attempt, "DISPOSED", "DISPOSED");
    return this.report;
  }

  #newAttempt(preference: PowerPreference): Attempt {
    return { report: emptyReport(this.environment.scope, this.#generation, preference), phase: "detection",
      controller: new AbortController(), device: null, onError: null, task: null };
  }

  #start(preference: PowerPreference): Promise<GpuReport> {
    this.#generation++;
    const attempt = this.#newAttempt(preference);
    this.#attempt = attempt;
    this.#update(attempt, { state: "DETECTING" });
    // Defer the first transition so even early failures share the in-flight promise.
    attempt.task = Promise.resolve().then(() => this.#open(attempt)).finally(() => { attempt.task = null; });
    return attempt.task;
  }

  #update(attempt: Attempt, update: Partial<GpuReport>): void {
    attempt.report = { ...attempt.report, ...update };
  }

  #record(attempt: Attempt, stage: keyof Timings, duration: number): void {
    this.#update(attempt, { timings: { ...attempt.report.timings, [stage]: duration } });
  }

  #stop(attempt: Attempt, state: GpuState, code: Issue): void {
    const start = performance.now();
    this.#update(attempt, { state, fault: { code, phase: attempt.phase },
      probe: state === "PROBE_FAILED" || (attempt.phase === "probe" && state !== "DISPOSED") ? "FAILED" : attempt.report.probe });
    attempt.controller.abort();
    const device = attempt.device;
    attempt.device = null;
    if (device) {
      if (attempt.onError) device.removeEventListener("uncapturederror", attempt.onError);
      attempt.onError = null;
      device.destroy();
    }
    this.#record(attempt, "dispose", performance.now() - start);
  }

  #isCurrent(attempt: Attempt): boolean {
    return this.#attempt === attempt && !attempt.controller.signal.aborted;
  }

  #request<T>(attempt: Attempt, request: Promise<T>, take?: (result: T, current: boolean) => void): Promise<T> {
    this.#pendingNativeRequest = true;
    const tracked = request.then((value) => {
      take?.(value, this.#isCurrent(attempt));
      return value;
    }).finally(() => { this.#pendingNativeRequest = false; });
    return until(tracked, attempt.controller.signal);
  }

  #monitor(attempt: Attempt, device: GPUDevice): void {
    const fail = (state: "DEVICE_LOST" | "FAILED", code: Issue) => {
      if (this.#isCurrent(attempt) && attempt.device === device) this.#stop(attempt, state, code);
    };
    attempt.onError = () => fail("FAILED", "UNSCOPED_ERROR");
    device.addEventListener("uncapturederror", attempt.onError);
    void device.lost.then(() => fail("DEVICE_LOST", "DEVICE_LOST"), () => fail("DEVICE_LOST", "DEVICE_LOST"));
    this.#update(attempt, { lossObservable: true });
  }

  async #open(attempt: Attempt): Promise<GpuReport> {
    const start = performance.now();
    const signal = attempt.controller.signal;
    const timer = setTimeout(() => this.#stop(attempt, "FAILED", "INITIALIZATION_TIMEOUT"), this.timeoutMs);
    let failed: Issue = "DETECTION_FAILED";
    try {
      signal.throwIfAborted();
      const secure = this.environment.secure();
      const gpu = secure ? this.environment.gpu() : undefined;
      const api = typeof gpu?.requestAdapter === "function";
      this.#update(attempt, { secure, api });
      this.#record(attempt, "detection", performance.now() - start);
      if (!api || !gpu) {
        this.#stop(attempt, "UNSUPPORTED", secure ? "API_UNAVAILABLE" : "INSECURE_CONTEXT");
        return this.#complete(attempt, start);
      }

      attempt.phase = "adapter";
      failed = "ADAPTER_REQUEST_FAILED";
      let stage = performance.now();
      const preference = attempt.report.preference;
      const adapter = await this.#request(attempt, gpu.requestAdapter(preference === "default" ? undefined : { powerPreference: preference }));
      this.#record(attempt, "adapter", performance.now() - stage);
      signal.throwIfAborted();
      if (!adapter) {
        this.#stop(attempt, "ADAPTER_UNAVAILABLE", "ADAPTER_MISSING");
        return this.#complete(attempt, start);
      }

      const adapterReport = adapterCapabilities(adapter);
      this.#update(attempt, { adapter: adapterReport });
      if (!supportsProbe(adapterReport)) {
        this.#stop(attempt, "PROBE_FAILED", "LIMIT_UNAVAILABLE");
        return this.#complete(attempt, start);
      }

      attempt.phase = "device";
      failed = "DEVICE_REQUEST_FAILED";
      this.#update(attempt, { state: "INITIALIZING" });
      stage = performance.now();
      const device = await this.#request(attempt, adapter.requestDevice(), (result, current) => {
        if (current) attempt.device = result;
        else result.destroy();
      });
      this.#record(attempt, "device", performance.now() - stage);
      signal.throwIfAborted();
      this.#monitor(attempt, device);
      const deviceReport = capabilities(device);
      this.#update(attempt, { device: deviceReport });
      if (!supportsProbe(deviceReport)) {
        this.#stop(attempt, "PROBE_FAILED", "LIMIT_UNAVAILABLE");
        return this.#complete(attempt, start);
      }

      attempt.phase = "probe";
      failed = "PROBE_EXECUTION";
      stage = performance.now();
      await probeDevice(device, signal, (phase, duration) => this.#record(attempt, phase, duration));
      this.#record(attempt, "probe", performance.now() - stage);
      signal.throwIfAborted();
      attempt.phase = "lifecycle";
      this.#update(attempt, { state: "READY", probe: "PASSED" });
    } catch (error) {
      if (!signal.aborted) {
        this.#stop(attempt, attempt.phase === "probe" ? "PROBE_FAILED" : "FAILED",
          error instanceof ProbeError ? error.code : failed);
      }
    } finally {
      clearTimeout(timer);
    }
    return this.#complete(attempt, start);
  }

  #complete(attempt: Attempt, start: number): GpuReport {
    this.#record(attempt, "total", performance.now() - start);
    return structuredClone(attempt.report);
  }
}

export function browserGpuRuntime(scope: GpuReport["scope"]): GpuRuntime {
  return new GpuRuntime({ scope, secure: () => globalThis.isSecureContext === true, gpu: () => globalThis.navigator?.gpu });
}
