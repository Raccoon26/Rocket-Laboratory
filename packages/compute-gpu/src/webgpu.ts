import { inspect } from "./inspect";
import type { Inspection } from "./inspect";
import { browserGpuRuntime } from "./runtime";
import type { PowerPreference } from "./runtime";

export type { GpuReport, PowerPreference } from "./runtime";
export type { Inspection } from "./inspect";
export type { AdapterCapabilities, GpuCapabilities, GpuLimits } from "./capabilities";

type TransportError = "WORKER_UNAVAILABLE" | "WORKER_TIMEOUT" | "WORKER_FAILED";
type WorkerInspection = { result: Inspection; fault: null } | { result: null; fault: TransportError };

let windowRequest: Promise<Inspection> | null = null;
let workerRequest: Promise<WorkerInspection> | null = null;
let windowRuntime: ReturnType<typeof browserGpuRuntime> | null = null;

export function inspectWebGpu(preference: PowerPreference = "default", verifyRecovery = false): Promise<Inspection> {
  if (!windowRequest) {
    windowRuntime ??= browserGpuRuntime("window");
    windowRequest = inspect(windowRuntime, preference, verifyRecovery).finally(() => { windowRequest = null; });
  }
  return windowRequest;
}

export function inspectWebGpuWorker(preference: PowerPreference = "default", verifyRecovery = false): Promise<WorkerInspection> {
  if (workerRequest) return workerRequest;
  if (typeof Worker !== "function") return Promise.resolve({ result: null, fault: "WORKER_UNAVAILABLE" });
  workerRequest = new Promise<WorkerInspection>((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL("./inspect.worker.ts", import.meta.url), { type: "module" });
    } catch {
      resolve({ result: null, fault: "WORKER_UNAVAILABLE" });
      return;
    }
    const finish = (result: WorkerInspection) => {
      clearTimeout(timeout);
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
      resolve(result);
    };
    const fail = () => finish({ result: null, fault: "WORKER_FAILED" });
    const timeout = setTimeout(() => finish({ result: null, fault: "WORKER_TIMEOUT" }), 18_000);
    worker.onmessage = ({ data }: MessageEvent<{ version: number; kind: string; result?: Inspection }>) => {
      if (data?.version === 1 && data.kind === "result" && data.result?.first.scope === "dedicated-worker") {
        finish({ result: data.result, fault: null });
      } else fail();
    };
    worker.onerror = worker.onmessageerror = fail;
    try { worker.postMessage({ version: 1, preference, verifyRecovery }); }
    catch { fail(); }
  }).finally(() => { workerRequest = null; });
  return workerRequest;
}
