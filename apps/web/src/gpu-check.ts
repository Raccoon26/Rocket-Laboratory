import type { PowerPreference } from "@rocket-laboratory/compute-gpu";
import { mountDiagnosticPage } from "./diagnostic-page";

const gpuCheck = {
  async window(preference: PowerPreference = "default", verifyRecovery = false) {
    const { inspectWebGpu } = await import("@rocket-laboratory/compute-gpu");
    return inspectWebGpu(preference, verifyRecovery);
  },
  async worker(preference: PowerPreference = "default", verifyRecovery = false) {
    const { inspectWebGpuWorker } = await import("@rocket-laboratory/compute-gpu");
    return inspectWebGpuWorker(preference, verifyRecovery);
  },
  async cpu() {
    const { CpuWorker } = await import("@rocket-laboratory/sim-worker/cpu");
    return new CpuWorker();
  },
  async cpuPool() {
    const { CpuPool } = await import("@rocket-laboratory/sim-worker/cpu");
    return new CpuPool();
  },
  async compute() {
    const { GpuComputeWorker, computeWithCpuFallback } = await import("@rocket-laboratory/compute-gpu/compute");
    return { worker: new GpuComputeWorker(), fallback: computeWithCpuFallback };
  },
  async manager(options: Parameters<typeof import("@rocket-laboratory/compute-manager").createBrowserComputeManager>[0]) {
    const { createBrowserComputeManager } = await import("@rocket-laboratory/compute-manager");
    return createBrowserComputeManager(options);
  },
};

declare global {
  interface Window { gpuCheck: typeof gpuCheck }
}
window.gpuCheck = gpuCheck;
mountDiagnosticPage("gpu");
