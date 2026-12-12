import type { RunConfig, Snapshot } from "@rocket-laboratory/contracts/cpu";
import type { FrameDefinition } from "@rocket-laboratory/contracts/science";
import type { RenderSnapshot } from "@rocket-laboratory/contracts/render";
import { EXPERIMENT_PROFILES } from "@rocket-laboratory/contracts/inputs";
import type { Accepted, ExperimentProfile, InputSnapshot } from "@rocket-laboratory/contracts/inputs";
import { sameExperimentInput } from "@rocket-laboratory/contracts/science-link";
import { CpuRuntimeError, CpuWorker } from "@rocket-laboratory/sim-worker/cpu";

export const experiments = EXPERIMENT_PROFILES;
export type Experiment = ExperimentProfile;

export interface ExperimentControls {
  pause(): Promise<void>;
  resume(): Promise<void>;
  cancel(): Promise<void>;
}

async function validate(cpu: CpuWorker, snapshot: InputSnapshot): Promise<Accepted> {
  const { value } = await cpu.queryInputs({ kind: "validate", snapshot });
  if (value.kind !== "accepted") throw new Error("exampleInputs");
  return value.value;
}

export async function validateExperimentInput(snapshot: InputSnapshot, signal: AbortSignal): Promise<Accepted> {
  const cpu = new CpuWorker();
  const terminate = () => cpu.terminate();
  signal.throwIfAborted();
  signal.addEventListener("abort", terminate, { once: true });
  try {
    await cpu.initialize();
    signal.throwIfAborted();
    return await validate(cpu, snapshot);
  } finally {
    signal.removeEventListener("abort", terminate);
    cpu.terminate();
  }
}

export const educationFrame = {
  version: 1, frameId: "education-inertial", originId: "education-origin",
  axes: ["x", "y", "z"], handedness: "right", positionUnit: "m",
} as const satisfies FrameDefinition;

export function renderSnapshot(state: Snapshot): RenderSnapshot {
  const companion = state.education?.companion;
  return { states: companion ? [state.science, companion] : [state.science], eventId: state.eventId };
}

import { holdOfflineActivity } from "./offline-activity";

export async function runExperiment(fixture: Experiment, signal: AbortSignal,
  begin: (runId: string, engine: string, input: InputSnapshot, config: RunConfig) => void, update: (snapshot: Snapshot) => void,
  options?: { input?: InputSnapshot; controls?: (controls: ExperimentControls | null) => void; collect?: boolean }) {
  const cpu = new CpuWorker();
  const terminate = () => cpu.terminate();
  let candidate = options?.input ? structuredClone(options.input) : null;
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
  const endActivity = holdOfflineActivity();
  signal.addEventListener("abort", terminate, { once: true });
  try {
    const capabilities = await cpu.initialize();
    if (!candidate) {
      const { value: catalog } = await cpu.queryInputs({ kind: "catalog", profile: fixture });
      if (catalog.kind !== "catalog" || !catalog.value.executable) throw new Error("exampleUnavailable");
      const { modelId, modelVersion, fields } = catalog.value;
      candidate = { version: 1, profile: fixture, modelId, modelVersion,
        fields: fields.map(field => ({ fieldId: field.fieldId, unit: field.unit, value: field.defaultValue })) };
    }
    if (candidate.profile !== fixture) throw new Error("exampleInputs");
    const accepted = await validate(cpu, candidate);
    if (options?.input && !sameExperimentInput(candidate, accepted.snapshot)) throw new Error("exampleInputs");
    signal.throwIfAborted();
    const config = {
      fixture, input: accepted.snapshot, end: fixture.endsWith("-orbit") ? 2 * Math.PI : 0.75,
      method: "fixed", step: 0.01, min: 0, max: 0, absolute: 0, relative: 0, attempts: 1000, rhs: 12000,
    } satisfies RunConfig;
    begin(cpu.runId, capabilities.engine, accepted.snapshot, config);
    active = true;
    const result = cpu.run(config, options?.collect ? snapshot => { if (active && !signal.aborted) update(snapshot); } : undefined);
    options?.controls?.({ pause: () => cpu.pause(), resume: () => cpu.resume(), cancel: () => cpu.cancel() });
    if (!options?.collect) poll = setTimeout(() => void sample(), 40);
    const terminal = await result;
    active = false;
    signal.throwIfAborted();
    if (terminal.last) update(terminal.last);
    return { terminal, input: accepted.snapshot };
  } finally {
    endActivity();
    active = false;
    clearTimeout(poll);
    signal.removeEventListener("abort", terminate);
    cpu.terminate();
    options?.controls?.(null);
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
