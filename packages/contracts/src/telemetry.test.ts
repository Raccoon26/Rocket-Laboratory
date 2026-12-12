import { expect, it } from "vitest";
import type { Snapshot } from "./cpu";
import { experimentCatalog } from "./experiment-catalog";
import type { InputSnapshot } from "./inputs";
import { acceptSample, alignedDifferences, alignmentOrigin, analysisRun, comparisonLimit, displayQuantity, graphPoints,
  historicalAnalysis, matchesAnalysis, points, quantity, runSamples, telemetryLimits } from "./telemetry";

const profile = experimentCatalog["constant-force"];
const input: InputSnapshot = { version: 1, profile: profile.profile, modelId: profile.modelId, modelVersion: profile.modelVersion,
  fields: profile.fields.map(field => ({ fieldId: field.fieldId, unit: field.unit, value: field.defaultValue })) };
const config = { fixture: "constant-force", method: "fixed", end: 0.75, step: 0.01, min: 0, max: 0, absolute: 0, relative: 0,
  attempts: 1000, rhs: 12000 } as const;
const makeRun = (key = "run-a") => analysisRun(key, "engine", input, config, null, 1700000000000);

function sample(seq = 0): Snapshot {
  return {
    science: { version: 1, stateId: "sample", bodyId: "particle", runId: "run-a", seq, frameId: "education-inertial",
      time: { version: 1, epochId: "education-epoch", scale: "simulation", seconds: seq / 100, outputSeq: seq, eventSeq: 0,
        validSeconds: { min: 0, max: 64, minInclusive: true, maxInclusive: true } }, position: [3, 4, 0], velocity: [3, 4, 0],
      units: { position: "m", velocity: "m/s" }, verification: "LIMITED",
      extensions: [{ modelId: input.modelId, entries: [{ key: "modelVersion", value: 1 }, { key: "kineticJ", value: 12.5 },
        { key: "workEnergyResidualJ", value: 0 }] }] },
    education: { modelId: input.modelId, modelVersion: 1, companion: null, componentErrors: null, workMs: 0, wireBytes: 800, memoryBytes: 65536 },
    values: [0, 0], attempts: seq, accepted: seq, rejected: 0, rhs: seq * 4, eventEvaluations: 0,
    maxAcceptedError: null, lastError: null, eventId: null, interpolated: false,
  };
}
it("keeps the source sample and rejects duplicate, reversed, foreign and nonfinite samples", () => {
  const original = sample(4);
  const before = JSON.stringify(original);
  const run = acceptSample(makeRun(), original, telemetryLimits.bytes);
  expect(run.samples).toEqual([original]);
  expect(JSON.stringify(original)).toBe(before);
  expect(acceptSample(run, original, 10000)).toBe(run);
  expect(acceptSample(run, sample(3), 10000)).toBe(run);
  expect(acceptSample(run, { ...sample(5), science: { ...sample(5).science, runId: "other" } }, 10000)).toBe(run);
  expect(acceptSample(run, { ...sample(5), science: { ...sample(5).science, position: [NaN, 0, 0] } }, 10000)).toBe(run);
});
it("preserves the last valid state on byte, sample and collection limits", () => {
  const initial = acceptSample(makeRun(), sample(), telemetryLimits.bytes);
  const limited = acceptSample(initial, sample(1), 0);
  expect(limited.limited).toBe(true);
  expect(limited.bytes).toBe(initial.bytes);
  expect(runSamples(limited).map(item => item.science.seq)).toEqual([0, 1]);
  const noSeries = acceptSample(initial, sample(2), 0, false);
  expect(noSeries.samples).toHaveLength(1);
  expect(noSeries.last?.science.seq).toBe(2);
  let full = makeRun();
  for (let i = 0; i <= telemetryLimits.samples; i++) full = acceptSample(full, sample(i), telemetryLimits.bytes);
  expect(full.samples).toHaveLength(telemetryLimits.samples);
  expect(full.last?.science.seq).toBe(telemetryLimits.samples);
  expect(full.limited).toBe(true);
});
it("preserves terminal-only records as one point and keeps gap markers on original output boundaries", () => {
  const drawn = acceptSample(acceptSample(makeRun(), sample(), 10000), sample(20), 10000);
  const history = historicalAnalysis("saved", { vehicle: { designId: "example", visualRevision: 1 }, input,
    outcome: { state: "CANCELLED", last: sample(20), error: null, forced: false } }, null);
  expect(history.samples).toHaveLength(0);
  expect(runSamples(history)).toHaveLength(1);
  expect(points(drawn, "speed", 0, "km/h", "science", "primary")).toMatchObject([
    { t: 0, seq: 0, gap: false, value: 18 }, { t: 0.2, seq: 20, gap: true, value: 18 },
  ]);
});
it("distinguishes omissions from zero and uses dimension-checked display conversions", () => {
  const raw = sample();
  expect(quantity(raw, "acceleration", "primary")).toBeNull();
  expect(quantity(raw, "speed", "companion")).toBeNull();
  expect(quantity(raw, "distance", "primary")).toEqual({ values: [5], source: "derived" });
  expect(quantity(raw, "residual", "primary")).toEqual({ values: [0], source: "extension" });
  expect(displayQuantity(12.5, "kinetic", "kJ")).toBe(0.0125);
  expect(displayQuantity(12.5, "kinetic", "K_delta")).toBeNull();
  expect(displayQuantity(1, "angularVelocity", "Hz")).toBeNull();
});
it("checks frame, model version and epoch before exact-time comparison", () => {
  const a = acceptSample(makeRun(), sample(20), 10000);
  const b = acceptSample(makeRun(), sample(20), 10000);
  expect(comparisonLimit(a, b, "relative", "primary")).toBeNull();
  expect(comparisonLimit(a, b, "event", "primary")).toBe("missingEvent");
  expect(alignmentOrigin(a, "relative")).toBe(0);
  expect(comparisonLimit(a, { ...b, input: { ...input, modelVersion: 2 } }, "science", "primary")).toBe("differentModel");
  const state = b.last!.science;
  for (const science of [{ ...state, frameId: "changed" }, { ...state, time: { ...state.time, epochId: "other" } }]) {
    expect(comparisonLimit(a, { ...b, last: { ...b.last!, science } }, "relative", "primary")).toBe("differentBasis");
  }
  const row = { t: 0, seq: 0, value: 1, gap: false, event: null };
  expect(alignedDifferences([row], [{ ...row, t: 1 }])).toEqual([]);
  expect(alignedDifferences([row], [{ ...row, value: 3 }])).toEqual([{ t: 0, difference: 2 }]);
});
it("keeps event points, gaps, extreme values and the final point in the drawing", () => {
  const rows = Array.from({ length: 256 }, (_, i) => ({ t: i, seq: i, value: i === 21 ? -100 : i === 33 ? 1000 : 0,
    gap: i === 61, event: i === 197 ? 1 : null }));
  const drawn = graphPoints(rows, 0, 255);
  expect(drawn.length).toBeLessThan(rows.length);
  expect(drawn.map(item => item.t)).toEqual(expect.arrayContaining([0, 21, 33, 60, 61, 197, 255]));
  expect(rows).toHaveLength(256);
  expect(matchesAnalysis("ＲＯＣＫＥＴ completed 2", ["Rocket 2", "COMPLETED"])).toBe(true);
  expect(matchesAnalysis("rocket failed", ["Rocket", "COMPLETED"])).toBe(false);
});

it.skipIf(process.env.RL_DEV13_TIMING !== "1")("measures small, medium and maximum in-memory analysis workloads", () => {
  const results = [];
  for (const count of [16, 96, telemetryLimits.samples]) {
    let run = makeRun();
    const durations = [];
    for (let i = 0; i < count; i++) {
      const data = sample(i);
      const start = performance.now();
      run = acceptSample(run, data, telemetryLimits.bytes - run.bytes);
      durations.push(performance.now() - start);
    }
    expect(run.samples).toHaveLength(count);
    const begin = performance.now();
    const series = points(run, "speed", 0, "km/h", "science", "primary");
    const seriesMs = performance.now() - begin;
    const reduce = performance.now();
    const plotted = graphPoints(series, 0, 64).length;
    const reduceMs = performance.now() - reduce;
    const compare = performance.now();
    expect(alignedDifferences(series, series)).toHaveLength(count);
    const compareMs = performance.now() - compare;
    const convert = performance.now();
    let magnitudes = 0;
    for (let i = 0; i < 1000; i++) magnitudes += displayQuantity(i + 1, "speed", "km/h") ?? 0;
    const convertMs = (performance.now() - convert) / 1000;
    expect(magnitudes).toBeGreaterThan(0);
    const sort = durations.toSorted((a, b) => a - b);
    results.push({ count, bytes: run.bytes, size: Buffer.byteLength(JSON.stringify(run.samples)), plotted,
      addMean: durations.reduce((sum, ms) => sum + ms, 0) / count, addP95: sort[Math.ceil(count * 0.95) - 1],
      seriesMs, compareMs, reduceMs, convertMs });
  }
  console.log("dev13-contract", JSON.stringify(results));
});
