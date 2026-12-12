import { expect, it } from "vitest";
import { defaultCamera } from "./camera";
import type { Snapshot } from "./cpu";
import { experimentCatalog } from "./experiment-catalog";
import { analysisCsv, analysisJson } from "./analysis-export";
import { cameraAt, cameraTrackLimit, fictionAt, fictionReplay, playback, playbackReducer, recordedSamples, scienceAt, scienceReplay,
  setCameraKey, stepReplay } from "./replay";
import type { CameraTrack } from "./replay";
import { captureLaunchVehicle, launchMoment, prepareLaunch, updateLaunch } from "./launch";
import { captureSpaceport, createSpaceport } from "./spaceport";
import { analysisRun } from "./telemetry";
import { emptyVehicleHistory, missionTotals, recordMission } from "./vehicle-history";
import type { VehicleResult } from "./vehicle";
import { vehicleFixture } from "./vehicle-fixtures";

const profile = experimentCatalog["constant-force"];
const input = { version: 1, profile: profile.profile, modelId: profile.modelId, modelVersion: profile.modelVersion,
  fields: profile.fields.map(field => ({ fieldId: field.fieldId, unit: field.unit, value: field.defaultValue })) };
const config = { fixture: "constant-force", method: "fixed", end: 0.75, step: 0.01, min: 0, max: 0, absolute: 0, relative: 0,
  attempts: 1000, rhs: 12000 } as const;
const base = analysisRun("independent-record", "engine", input, config, null, 1700000000000);
const sample = (seq: number, event: number | null = null): Snapshot => ({
  science: { version: 1, stateId: "sample", bodyId: "particle", runId: "independent-record", seq, frameId: "education-inertial",
    time: { version: 1, epochId: "education-epoch", scale: "simulation", seconds: 10 + seq, outputSeq: seq,
      eventSeq: event ?? 0, validSeconds: { min: 0, max: 64, minInclusive: true, maxInclusive: true } },
    position: [-1.25e-30, 4, 0], velocity: [-3, 4, 0], units: { position: "m", velocity: "m/s" }, verification: "LIMITED" },
  values: [0, 0], attempts: seq, accepted: seq, rejected: 0, rhs: 0, eventEvaluations: 0, maxAcceptedError: null,
  lastError: null, eventId: event, interpolated: false,
});

it("retains exact samples and leaves dropped or discontinuous output blank", () => {
  const samples = [sample(0), sample(1), sample(2, 1), sample(10, 1)];
  const run = { ...base, samples, last: structuredClone(samples[3]!) };
  const before = JSON.stringify(run);
  const replay = scienceReplay(run);
  expect(replay.range).toEqual([10, 20]);
  expect(replay.createdAt).toBe(base.createdAt);
  expect(recordedSamples(run)).toHaveLength(4);
  expect(scienceAt(replay, 10.5)).toEqual({ status: "held", sample: samples[0] });
  for (const at of [9, 11.5, 16, 21, NaN]) expect(scienceAt(replay, at)).toEqual({ status: "gap", sample: null });
  expect(scienceAt(replay, 20).sample).toBe(samples[3]);
  expect(stepReplay(replay.samples, 12, -1)).toBe(11);
  expect(stepReplay(replay.samples, 11.5, 1)).toBe(12);
  expect(JSON.stringify(run)).toBe(before);
});

it("limits a terminal-only record to a single distinct sample", () => {
  const last = sample(2);
  const record = scienceReplay({ ...base, last, terminal: { state: "FAILED", last, error: null, forced: false } });
  expect(record.range).toEqual([12, 12]);
  expect(scienceAt(record, 12).sample).toBe(last);
  expect(scienceAt(record, 10).sample).toBeNull();
  expect(playbackReducer(playback(record.range!), { type: "resume" }).status).toBe("stopped");
  expect(scienceReplay(base).range).toBeNull();
});

it("controls scrub, rate, start, pause, resume, selected range, repeat and stop separately from source seconds", () => {
  let state = playback([10, 30]);
  state = playbackReducer(state, { type: "range", range: [12, 18] });
  state = playbackReducer(state, { type: "start" });
  state = playbackReducer(state, { type: "rate", rate: 4 });
  state = playbackReducer(state, { type: "tick", seconds: 0.5 });
  expect(state.at).toBe(14);
  state = playbackReducer(state, { type: "pause" });
  expect(playbackReducer(state, { type: "tick", seconds: 1 })).toBe(state);
  state = playbackReducer(state, { type: "resume" });
  state = playbackReducer(state, { type: "repeat", repeat: true });
  state = playbackReducer(state, { type: "tick", seconds: 2 });
  expect(state.at).toBe(16);
  state = playbackReducer(state, { type: "seek", seconds: 99 });
  expect(state.at).toBe(18);
  expect(state.status).toBe("paused");
  expect(playbackReducer(state, { type: "stop" })).toMatchObject({ at: 12, status: "stopped" });
});

it("keeps bounded camera cuts separate from the original camera and ignores a different frame", () => {
  const camera = defaultCamera("replay", "side", "education-inertial");
  const cut = { ...camera, mode: "cinematic", view: "front" } as const;
  let track: CameraTrack = [];
  for (let i = 0; i < cameraTrackLimit; i++) track = setCameraKey(track, i, cut, [0, 100]);
  expect(setCameraKey(track, 40, cut, [0, 100])).toBe(track);
  expect(cameraAt(track, -1, camera)).toBe(camera);
  expect(cameraAt(track, 10, camera)).toEqual(cut);
  expect(cameraAt(setCameraKey(track, 10, { ...cut, frame: "elsewhere" }, [0, 100]), 10, camera)).toBe(camera);
  expect(camera.view).toBe("side");
});

function value<T>(result: VehicleResult<T>) {
  if (!result.ok) throw new Error(result.issue.path);
  return result.value;
}
it("limits fictional rendering to retained cues and leaves mission counts, designs and facilities untouched", () => {
  const vehicle = value(captureLaunchVehicle(vehicleFixture("catalog")));
  const spaceport = value(captureSpaceport(createSpaceport("Snapshot", "plain")));
  const initialView = { view: "side", quality: "low", theme: "light", hiddenLayers: [] } as const;
  let session = prepareLaunch(vehicle, "spaceflight", { spaceport, initialView });
  session = updateLaunch(session, { type: "prepared", sessionId: session.id });
  session = updateLaunch(session, { type: "start", sessionId: session.id });
  session = updateLaunch(session, { type: "tick", elapsedMs: 5000, sessionId: session.id });
  session = updateLaunch(session, { type: "stop", sessionId: session.id });
  const journal = value(recordMission(emptyVehicleHistory(), session));
  const original = JSON.stringify(journal);
  const missions = journal.vehicles[0]!.missions;
  const record = fictionReplay(missions[0]!);
  expect(record.range).toEqual([0, 5]);
  expect(fictionAt(record, 4).at(-1)?.value.kind).toBe("departure");
  expect(fictionAt(record, 5).at(-1)?.value.kind).toBe("stopped");
  expect(fictionAt(record, 5.1)).toEqual([]);
  expect(launchMoment({ ...session, elapsedMs: 13000 }, true).flight).toBeUndefined();
  expect(missionTotals(missions)).toMatchObject({ missions: 1, launches: 1, recoveries: 0 });
  expect(JSON.stringify(journal)).toBe(original);
});

it("exports every original SI value, neutralizes textual formulas and preserves numeric negatives", () => {
  const first = sample(0), last = sample(2);
  const run = { ...base, id: ' \t=1+2,"試験"\n결과', samples: [first, last], last: structuredClone(last) };
  const csv = analysisCsv(run, { position: "km" });
  expect(csv).toContain("\uFEFFexperiment_id");
  expect(csv).toContain("\"' \t=1+2,\"\"試験\"\"\n결과\"");
  const converted = csv.match(/"position",0,-1\.25e-30,"m",([^,]+),"km"/)?.[1];
  expect(Number(converted) / (-1.25e-33)).toBeCloseTo(1, 14);
  expect(csv.split('"position",').length - 1).toBe(6);
  expect(JSON.parse(analysisJson(run))).toEqual({ format: "rocket-laboratory-analysis", version: 1, units: "SI", run });
});
