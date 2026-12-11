import { GpuCompute } from "./compute";
import { ComputeError, squaredNorm } from "./kernels";
import { browserGpuRuntime } from "./runtime";
import type { WorkerReply } from "./compute-client";

const port = self as unknown as DedicatedWorkerGlobalScope;
const compute = new GpuCompute(browserGpuRuntime("dedicated-worker"));
let seen = 0;
let active: { id: number; abort: AbortController } | null = null;
let closing = false;

function reply(data: WorkerReply, transfer: Transferable[] = []): void { port.postMessage(data, transfer); }

port.onmessage = ({ data }: MessageEvent<unknown>) => {
  if (!data || typeof data !== "object" || !("v" in data) || data.v !== 1 || !("kind" in data) || closing) return;
  if (data.kind === "close") {
    closing = true;
    active?.abort.abort();
    compute.dispose();
    if (!active) {
      reply({ v: 1, kind: "closed" });
      port.close();
    }
    return;
  }
  if (!("id" in data) || typeof data.id !== "number" || !Number.isSafeInteger(data.id)) return;
  const id = data.id;
  if (data.kind === "cancel") {
    if (active?.id === id) active.abort.abort();
    return;
  }
  if ((data.kind !== "run" && data.kind !== "prepare") || id <= seen) return;
  seen = id;
  const error = (code: ComputeError["code"]) => reply({ v: 1, kind: "failure", id, code });
  if (active) { error("BUSY"); return; }
  if (!("recover" in data) || typeof data.recover !== "boolean") { error("INVALID_INPUT"); return; }
  const recover = data.recover;
  const abort = new AbortController();
  let job: Promise<() => void>;
  if (data.kind === "prepare") {
    job = compute.prepare(recover, abort.signal).then((report) => () => reply({ v: 1, kind: "ready", id, report }));
  } else {
    if (!("kernel" in data) || data.kernel !== squaredNorm) { error("UNREGISTERED_KERNEL"); return; }
    if (!("input" in data) || !(data.input instanceof ArrayBuffer)) { error("INVALID_INPUT"); return; }
    const generation = "generation" in data ? data.generation : undefined;
    if (generation !== undefined && (typeof generation !== "number" || !Number.isSafeInteger(generation) || generation < 1)) {
      error("INVALID_INPUT");
      return;
    }
    job = compute.run(data.kernel, data.input, recover, abort.signal, generation).then(
      (result) => () => reply({ v: 1, kind: "result", id, result }, [result.values.buffer]),
    );
  }
  active = { id, abort };
  void job.then(
    (send) => {
      if (closing || abort.signal.aborted) error(closing ? "DISPOSED" : "CANCELLED");
      else send();
    },
    (failure: unknown) => error(closing ? "DISPOSED" : failure instanceof ComputeError ? failure.code : "WORKER_FAILURE"),
  ).finally(() => {
    active = null;
    if (closing) {
      reply({ v: 1, kind: "closed" });
      port.close();
    }
  });
};
