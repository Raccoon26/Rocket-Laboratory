import { CPU_VERSION, cpuResponse, validConfig } from "./cpu";
import type { RunConfig, Snapshot, Terminal } from "./cpu";
import { isExperimentProfile } from "./input-profiles";
import type { InputSnapshot } from "./inputs";
import { convertUnit } from "./units";
import type { ExperimentRecord, VehicleReference } from "./vehicle";

export const telemetryLimits = { runs: 8, samples: 256, sampleBytes: 4096, bytes: 1024 * 1024,
  metadataBytes: 32768, pageRows: 24, pixels: 921600 } as const;
const encoder = new TextEncoder();
const bytes = (value: unknown) => encoder.encode(JSON.stringify(value)).byteLength;

export interface AnalysisRun {
  readonly version: 1;
  readonly source: "education-worker";
  readonly id: string;
  readonly runId: string | null;
  readonly engine: string | null;
  readonly createdAt: number | null;
  readonly vehicle: VehicleReference | null;
  readonly input: InputSnapshot;
  readonly config: RunConfig | null;
  readonly samples: readonly Snapshot[];
  readonly last: Snapshot | null;
  readonly terminal: Terminal | null;
  readonly interrupted: boolean;
  readonly limited: boolean;
  readonly bytes: number;
}

export function analysisRun(runId: string, engine: string, input: InputSnapshot, config: RunConfig,
  vehicle: VehicleReference | null, createdAt: number): AnalysisRun {
  if (!validConfig(config) || !isExperimentProfile(input.profile) || config.fixture !== input.profile) throw new RangeError("Analysis input");
  return { version: 1, source: "education-worker", id: runId, runId, engine, createdAt, input, config, vehicle,
    samples: [], last: null, terminal: null, interrupted: false, limited: false, bytes: telemetryLimits.metadataBytes };
}

export function historicalAnalysis(id: string, record: ExperimentRecord, createdAt: number | null): AnalysisRun {
  const last = record.outcome.last;
  return { version: 1, source: "education-worker", id, runId: last?.science.runId ?? null, engine: null, createdAt,
    input: record.input, config: null, vehicle: record.vehicle, samples: [], last, terminal: record.outcome,
    interrupted: false, limited: false, bytes: 0 };
}

export function sameBasis(a: Snapshot["science"], b: Snapshot["science"]) {
  return a.frameId === b.frameId && a.time.scale === b.time.scale && a.time.epochId === b.time.epochId
    && a.bodyId === b.bodyId && a.units.position === b.units.position && a.units.velocity === b.units.velocity
    && a.units.angle === b.units.angle && a.units.angularVelocity === b.units.angularVelocity;
}

export function acceptSample(run: AnalysisRun, value: Snapshot, allowance: number, collect = true): AnalysisRun {
  if (!run.runId || run.terminal || run.interrupted || !cpuResponse({ protocolVersion: CPU_VERSION, runId: run.runId,
    commandId: "c1", seq: 1, body: { kind: "snapshot", state: "RUNNING", last: value } })) return run;
  if (value.education?.modelId !== run.input.modelId || value.education.modelVersion !== run.input.modelVersion) return run;
  const previous = run.last?.science;
  const state = value.science;
  if (previous && (!sameBasis(previous, state) || state.time.outputSeq <= previous.time.outputSeq
    || state.time.seconds <= previous.time.seconds || state.time.eventSeq < previous.time.eventSeq)) return run;
  if (!collect) return { ...run, last: value };
  const size = bytes(value) + 1;
  if (run.limited || size > telemetryLimits.sampleBytes || allowance < size || run.samples.length >= telemetryLimits.samples) {
    return { ...run, last: value, limited: true };
  }
  return { ...run, last: value, samples: [...run.samples, value], bytes: run.bytes + size };
}

export const runSamples = (run: AnalysisRun) => run.last && run.last !== run.samples.at(-1) ? [...run.samples, run.last] : run.samples;

export const metrics = {
  position: ["m", "cm", "km"], velocity: ["m/s", "km/h"], speed: ["m/s", "km/h"], distance: ["m", "cm", "km"],
  orientation: ["1"], angularVelocity: ["rad/s", "deg/s"], acceleration: ["m/s^2"], kinetic: ["J", "kJ"],
  rotationEnergy: ["J", "kJ"], potential: ["J", "kJ"], energy: ["J", "kJ"], momentum: ["kg·m/s"],
  angularMomentum: ["kg·m²/s"], separation: ["m", "cm", "km"], mass: ["kg", "g"], totalMass: ["kg", "g"],
  work: ["J", "kJ"], residual: ["J", "kJ"], normError: ["1"], semiMajor: ["m", "km"], eccentricity: ["1"],
  period: ["s", "ms", "min"], arealRate: ["m²/s"],
} as const;
export type Metric = keyof typeof metrics;
type Quantity = { readonly values: readonly number[]; readonly source: "state" | "extension" | "derived" };

export function quantity(snapshot: Snapshot, metric: Metric, body: "primary" | "companion"): Quantity | null {
  const state = body === "primary" ? snapshot.science : snapshot.education?.companion;
  if (!state) return null;
  const extensions = state.extensions?.find(item => item.modelId === snapshot.education?.modelId)?.entries;
  const entry = (key: string) => extensions?.find(item => item.key === key)?.value;
  const fields = (keys: readonly string[]): Quantity | null => {
    const values = keys.map(entry);
    return values.every((x): x is number => typeof x === "number" && Number.isFinite(x)) ? { values, source: "extension" } : null;
  };
  const vector = (prefix: string) => fields(["X", "Y", "Z"].map(axis => prefix + axis));
  const fromState = (values?: readonly number[]): Quantity | null => values ? { values, source: "state" } : null;
  switch (metric) {
    case "position": return fromState(state.position);
    case "velocity": return fromState(state.velocity);
    case "speed": return { values: [Math.hypot(...state.velocity)], source: "derived" };
    case "distance": return { values: [Math.hypot(...state.position)], source: "derived" };
    case "orientation": return fromState(state.rotation?.orientation);
    case "angularVelocity": return fromState(state.rotation?.angularVelocity);
    case "acceleration": return vector("acceleration");
    case "momentum": return vector("momentum");
    case "angularMomentum": return vector("angularMomentum");
    default: return fields([scalarFields[metric]]);
  }
}

const scalarFields = {
  kinetic: "kineticJ", rotationEnergy: "rotationalKineticJ", potential: "potentialJ", energy: "energyJ",
  separation: "separationM", mass: "massKg", totalMass: "totalMassKg", work: "netWorkJ", residual: "workEnergyResidualJ",
  normError: "rawQuaternionNormError", semiMajor: "semiMajorM", eccentricity: "eccentricity", period: "periodS", arealRate: "arealRateM2PerS",
} as const;

export function displayQuantity(value: number, metric: Metric, unit: string): number | null {
  const choices: readonly string[] = metrics[metric];
  if (!choices.includes(unit) || !Number.isFinite(value)) return null;
  if (unit === choices[0]) return value;
  const converted = convertUnit(value, choices[0]!, unit);
  return converted.ok ? converted.value : null;
}

export type Alignment = "science" | "relative" | "event";
export function alignmentOrigin(run: AnalysisRun, alignment: Alignment): number | null {
  if (alignment === "science") return 0;
  if (!run.last) return null;
  if (alignment === "relative") return run.last.science.time.validSeconds.min;
  return runSamples(run).find(item => item.eventId !== null)?.science.time.seconds ?? null;
}

export function comparisonLimit(a: AnalysisRun, b: AnalysisRun, alignment: Alignment, body: "primary" | "companion") {
  if (a.input.modelId !== b.input.modelId || a.input.modelVersion !== b.input.modelVersion) return "differentModel";
  const x = body === "primary" ? a.last?.science : a.last?.education?.companion;
  const y = body === "primary" ? b.last?.science : b.last?.education?.companion;
  if (!x || !y) return "missing";
  if (!sameBasis(x, y)) return "differentBasis";
  if (alignmentOrigin(a, alignment) === null || alignmentOrigin(b, alignment) === null) return "missingEvent";
  if (alignment === "event") {
    const event = (run: AnalysisRun) => runSamples(run).find(sample => sample.eventId !== null)?.eventId;
    if (event(a) !== event(b)) return "missingEvent";
  }
  return null;
}

export interface PlotPoint {
  readonly t: number;
  readonly value: number;
  readonly seq: number;
  readonly gap: boolean;
  readonly event: number | null;
}
export function points(run: AnalysisRun, metric: Metric, component: number, unit: string, alignment: Alignment,
  body: "primary" | "companion"): PlotPoint[] {
  const origin = alignmentOrigin(run, alignment);
  if (origin === null) return [];
  const res: PlotPoint[] = [];
  for (const sample of runSamples(run)) {
    const measured = quantity(sample, metric, body)?.values[component];
    const value = measured === undefined ? null : displayQuantity(measured, metric, unit);
    if (value === null) continue;
    const seq = sample.science.time.outputSeq;
    res.push({ t: sample.science.time.seconds - origin, value, seq, event: sample.eventId,
      gap: seq !== (res.at(-1)?.seq ?? -1) + 1 });
  }
  return res;
}

export function graphPoints(points: readonly PlotPoint[], low: number, high: number): readonly PlotPoint[] {
  const visible = points.filter(x => x.t >= low && x.t <= high);
  if (visible.length <= 96) return visible;
  const keep = new Set([0, visible.length - 1]);
  for (let i = 0; i < visible.length; i++) {
    if (visible[i]!.event !== null || visible[i]!.gap || visible[i + 1]?.gap) keep.add(i);
  }
  const stride = Math.ceil(visible.length / 32);
  for (let i = 0; i < visible.length; i += stride) {
    let min = i, max = i;
    for (let j = i + 1; j < Math.min(i + stride, visible.length); j++) {
      if (visible[j]!.value < visible[min]!.value) min = j;
      if (visible[j]!.value > visible[max]!.value) max = j;
    }
    keep.add(min);
    keep.add(max);
  }
  return visible.filter((_, i) => keep.has(i));
}

export function alignedDifferences(a: readonly PlotPoint[], b: readonly PlotPoint[]) {
  const lookup = new Map(b.map(point => [point.t, point.value]));
  return a.flatMap(point => {
    const peer = lookup.get(point.t);
    const difference = peer === undefined ? NaN : peer - point.value;
    return Number.isFinite(difference) ? [{ t: point.t, difference }] : [];
  });
}

export function matchesAnalysis(query: string, fields: readonly (string | number | null | undefined)[]) {
  const index = fields.filter(field => field != null).join(" ").normalize("NFKC").toLocaleLowerCase();
  return query.trim().normalize("NFKC").toLocaleLowerCase().split(/\s+/).every(term => index.includes(term));
}
