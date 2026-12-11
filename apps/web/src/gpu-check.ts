import type { PowerPreference } from "@rocket-laboratory/compute-gpu";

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
};

declare global {
  interface Window { gpuCheck: typeof gpuCheck }
}
window.gpuCheck = gpuCheck;
