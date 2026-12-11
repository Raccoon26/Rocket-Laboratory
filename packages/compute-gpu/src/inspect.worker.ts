import { inspect, isPreference } from "./inspect";
import { browserGpuRuntime } from "./runtime";

const port = self as unknown as DedicatedWorkerGlobalScope;
const runtime = browserGpuRuntime("dedicated-worker");

port.addEventListener("message", (event: MessageEvent<unknown>) => {
  const request = event.data;
  if (!request || typeof request !== "object" || !("version" in request) || request.version !== 1
    || !("preference" in request) || !isPreference(request.preference)
    || !("verifyRecovery" in request) || typeof request.verifyRecovery !== "boolean") {
    port.postMessage({ version: 1, kind: "error" });
    port.close();
    return;
  }
  void inspect(runtime, request.preference, request.verifyRecovery).then(
    (result) => port.postMessage({ version: 1, kind: "result", result }),
    () => port.postMessage({ version: 1, kind: "error" }),
  ).finally(() => port.close());
}, { once: true });
