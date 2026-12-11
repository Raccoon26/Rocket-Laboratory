import { CpuPool, CpuWorker } from "@rocket-laboratory/sim-worker/cpu";
import { mountDiagnosticPage } from "./diagnostic-page";

declare global {
  interface Window { cpuCheck: { CpuPool: typeof CpuPool; CpuWorker: typeof CpuWorker } }
}

window.cpuCheck = { CpuWorker, CpuPool };
mountDiagnosticPage("cpu");
