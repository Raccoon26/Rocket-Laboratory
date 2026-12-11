import type { RunConfig, Snapshot } from "@rocket-laboratory/contracts/cpu";
import type { FrameDefinition } from "@rocket-laboratory/contracts/science";
import type { RenderSnapshot } from "@rocket-laboratory/contracts/render";
import { CpuRuntimeError, CpuWorker } from "@rocket-laboratory/sim-worker/cpu";

export const experiments = {
  "constant-force": "질점 운동",
  "linear-damping": "감쇠 운동",
  "free-rotor": "자유 회전 강체",
  "gravity-pair": "가상 두 물체",
  "circular-orbit": "원운동",
  "elliptic-orbit": "타원운동",
} as const;
export type Experiment = keyof typeof experiments;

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
    if (catalog.kind !== "catalog" || !catalog.value.executable) throw new Error("교육 모델을 실행할 수 없습니다.");
    const { modelId, modelVersion, fields } = catalog.value;
    const { value: accepted } = await cpu.queryInputs({ kind: "validate", snapshot: {
      version: 1, profile: fixture, modelId, modelVersion,
      fields: fields.map(field => ({ fieldId: field.fieldId, unit: field.unit, value: field.defaultValue })),
    } });
    if (accepted.kind !== "accepted") throw new Error("교육 입력 검증에 실패했습니다.");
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

export function experimentError(error: unknown): string {
  if (error instanceof CpuRuntimeError) return error.details.kind + " · " + error.details.fault.code;
  return error instanceof Error ? error.message : "교육 실험 실행 오류";
}
