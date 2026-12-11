import type { GpuReport, PowerPreference } from "./runtime";
import type { GpuRuntime } from "./runtime";

export type Inspection = {
  readonly first: GpuReport;
  readonly closed: GpuReport;
  readonly recovered: GpuReport | null;
};

export function isPreference(value: unknown): value is PowerPreference {
  return value === "default" || value === "low-power" || value === "high-performance";
}

export async function inspect(runtime: GpuRuntime, preference: PowerPreference, verifyRecovery: boolean): Promise<Inspection> {
  const start = runtime.report.state === "UNINITIALIZED" ? runtime.initialize(preference) : runtime.recover(preference);
  let closed: GpuReport;
  let first: GpuReport;
  try {
    first = await start;
  } finally {
    closed = runtime.dispose();
  }
  let recovered: GpuReport | null = null;
  if (verifyRecovery && first.state === "READY") {
    try { recovered = await runtime.recover(preference); }
    finally { runtime.dispose(); }
  }
  return { first, closed, recovered };
}
