import type { RunConfig, Snapshot } from "@rocket-laboratory/contracts/cpu";
import type { FrameDefinition } from "@rocket-laboratory/contracts/science";
import type { RenderSnapshot } from "@rocket-laboratory/contracts/render";
import { CpuRuntimeError, CpuWorker } from "@rocket-laboratory/sim-worker/cpu";

export const experiments = ["constant-force", "linear-damping", "free-rotor", "gravity-pair",
  "circular-orbit", "elliptic-orbit"] as const;
export type Experiment = typeof experiments[number];

export const educationFrame = {
  version: 1, frameId: "education-inertial", originId: "education-origin",
  axes: ["x", "y", "z"], handedness: "right", positionUnit: "m",
} as const satisfies FrameDefinition;

export function renderSnapshot(state: Snapshot): RenderSnapshot {
  const companion = state.education?.companion;
  return { states: companion ? [state.science, companion] : [state.science], eventId: state.eventId };
}

export async function runExperiment(fixture: Experiment, signal: AbortSignal,
  begin: (runId: string) => void, update: (snapshot: Snapshot) => void) {
  const cpu = new CpuWorker();
  const terminate = () => cpu.terminate();
  let poll: ReturnType<typeof setTimeout> | undefined;
  let active = false;

  async function sample() {
    if (!active || signal.aborted) return;
    try {
      const latest = await cpu.poll();
      if (active && !signal.aborted && latest) update(latest);
    } catch {
      // The terminal Worker result is the source of execution errors and the last valid state.
    }
    if (active && !signal.aborted) poll = setTimeout(() => void sample(), 40);
  }

  signal.throwIfAborted();
  signal.addEventListener("abort", terminate, { once: true });
  try {
    await cpu.initialize();
    const { value: catalog } = await cpu.queryInputs({ kind: "catalog", profile: fixture });
    if (catalog.kind !== "catalog" || !catalog.value.executable) throw new Error("exampleUnavailable");
    const { modelId, modelVersion, fields } = catalog.value;
    const { value: accepted } = await cpu.queryInputs({ kind: "validate", snapshot: {
      version: 1, profile: fixture, modelId, modelVersion,
      fields: fields.map(field => ({ fieldId: field.fieldId, unit: field.unit, value: field.defaultValue })),
    } });
    if (accepted.kind !== "accepted") throw new Error("exampleInputs");
    signal.throwIfAborted();
    begin(cpu.runId);
    const config = {
      fixture, input: accepted.value.snapshot, end: fixture.endsWith("-orbit") ? 2 * Math.PI : 0.75,
      method: "fixed", step: 0.01, min: 0, max: 0, absolute: 0, relative: 0, attempts: 1000, rhs: 12000,
    } satisfies RunConfig;
    active = true;
    const result = cpu.run(config);
    poll = setTimeout(() => void sample(), 40);
    const terminal = await result;
    active = false;
    signal.throwIfAborted();
    if (terminal.last) update(terminal.last);
    return { terminal, input: accepted.value.snapshot };
  } finally {
    active = false;
    clearTimeout(poll);
    signal.removeEventListener("abort", terminate);
    cpu.terminate();
  }
}

export function experimentError(error: unknown): {
  key: "exampleUnavailable" | "exampleInputs" | "experimentError";
  code?: string;
} {
  if (error instanceof CpuRuntimeError) return { key: "experimentError", code: error.details.fault.code };
  const reason = error instanceof Error ? error.message : "";
  return { key: reason === "exampleUnavailable" || reason === "exampleInputs" ? reason : "experimentError" };
}
