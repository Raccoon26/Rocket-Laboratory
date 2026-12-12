import { validateCamera } from "./camera";
import type { CameraIntent } from "./camera";
import type { Snapshot } from "./cpu";
import type { LaunchEvent } from "./launch";
import { runSamples, sameBasis } from "./telemetry";
import type { AnalysisRun } from "./telemetry";
import type { VehicleReference } from "./vehicle";
import type { MissionRecord } from "./vehicle-history";

export const replayRates = [0.25, 0.5, 1, 1.5, 2, 4] as const;
export const cameraTrackLimit = 32;
export type ReplayRate = typeof replayRates[number];
export type ReplayRange = readonly [start: number, end: number];
export interface ReplayMarker<T> { readonly at: number; readonly sequence: number; readonly value: T }
export interface ReplayRecord {
  readonly id: string;
  readonly vehicle: VehicleReference | null;
  readonly createdAt: number | null;
  readonly range: ReplayRange | null;
}
export type ScienceReplay = ReplayRecord & { readonly source: "education-worker"; readonly samples: readonly ReplayMarker<Snapshot>[] };
export type FictionReplay = ReplayRecord & { readonly source: "fictional-scene"; readonly events: readonly ReplayMarker<LaunchEvent>[] };

export function recordedSamples(run: AnalysisRun): readonly Snapshot[] {
  // A restored file can contain a copy of the same final sample in both fields.
  return runSamples(run).filter((sample, index, items) => index === 0 ||
    sample.science.time.outputSeq !== items[index - 1]?.science.time.outputSeq);
}

export function scienceReplay(run: AnalysisRun): ScienceReplay {
  const samples = recordedSamples(run).map(value => ({
    at: value.science.time.seconds, sequence: value.science.time.outputSeq, value,
  }));
  return { source: run.source, id: run.id, vehicle: run.vehicle, createdAt: run.createdAt, samples,
    range: samples.length ? [samples[0]!.at, samples.at(-1)!.at] : null };
}

export function fictionReplay(mission: MissionRecord): FictionReplay {
  const events = mission.events.map(value => ({ at: value.sceneMs / 1000, sequence: value.sequence, value }));
  return { source: mission.source, id: mission.id, vehicle: mission.vehicle, createdAt: mission.createdAt, events,
    range: events.length ? [events[0]!.at, events.at(-1)!.at] : null };
}

function upperBound<T>(items: readonly ReplayMarker<T>[], at: number) {
  let low = 0, high = items.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (items[mid]!.at <= at) low = mid + 1;
    else high = mid;
  }
  return low;
}

export function scienceAt(record: ScienceReplay, at: number) {
  const i = upperBound(record.samples, at);
  const before = record.samples[i - 1], after = record.samples[i];
  if (!before || !Number.isFinite(at)) return { status: "gap", sample: null } as const;
  if (before.at === at) return { status: "exact", sample: before.value } as const;
  if (!after || after.sequence !== before.sequence + 1 || after.value.eventId !== null || !sameBasis(before.value.science, after.value.science) ||
    after.value.science.time.eventSeq !== before.value.science.time.eventSeq) return { status: "gap", sample: null } as const;
  return { status: "held", sample: before.value } as const;
}

export function fictionAt(record: FictionReplay, at: number) {
  return record.range && at >= record.range[0] && at <= record.range[1]
    ? record.events.slice(0, upperBound(record.events, at)) : [];
}

export function stepReplay<T>(items: readonly ReplayMarker<T>[], at: number, direction: -1 | 1) {
  const index = upperBound(items, at);
  if (direction > 0) return items[index]?.at ?? at;
  let previous = index - 1;
  while (previous >= 0 && items[previous]!.at >= at) previous--;
  return items[previous]?.at ?? at;
}

export interface Playback {
  readonly at: number;
  readonly range: ReplayRange;
  readonly status: "paused" | "playing" | "stopped";
  readonly rate: ReplayRate;
  readonly repeat: boolean;
}

export const playback = (range: ReplayRange): Playback =>
  ({ at: range[0], range, status: "stopped", rate: 1, repeat: false });

export type PlaybackAction = { readonly type: "start" | "pause" | "resume" | "stop" } |
  { readonly type: "seek" | "tick"; readonly seconds: number } |
  { readonly type: "range"; readonly range: ReplayRange } | { readonly type: "rate"; readonly rate: ReplayRate } |
  { readonly type: "repeat"; readonly repeat: boolean };

export function playbackReducer(state: Playback, action: PlaybackAction): Playback {
  const [start, end] = state.range;
  switch (action.type) {
    case "start": return { ...state, at: start, status: end > start ? "playing" : "stopped" };
    case "resume": return { ...state, at: state.at === end ? start : state.at, status: end > start ? "playing" : "stopped" };
    case "pause": return { ...state, status: "paused" };
    case "stop": return { ...state, at: start, status: "stopped" };
    case "seek": return Number.isFinite(action.seconds) ?
      { ...state, at: Math.max(start, Math.min(end, action.seconds)), status: "paused" } : state;
    case "range": {
      const [low, high] = action.range;
      return Number.isFinite(low) && Number.isFinite(high) && low <= high
        ? { ...state, range: action.range, at: Math.max(low, Math.min(high, state.at)), status: "paused" } : state;
    }
    case "rate": return { ...state, rate: action.rate };
    case "repeat": return { ...state, repeat: action.repeat };
    case "tick": {
      if (state.status !== "playing" || !Number.isFinite(action.seconds) || action.seconds <= 0) return state;
      const at = state.at + action.seconds * state.rate;
      if (at < end) return { ...state, at };
      if (state.repeat && end > start) return { ...state, at: start + (at - start) % (end - start) };
      return { ...state, at: end, status: "paused" };
    }
  }
}

export type CameraTrack = readonly ReplayMarker<CameraIntent>[];
export function setCameraKey(track: CameraTrack, position: number, intent: CameraIntent, range: ReplayRange): CameraTrack {
  const result = validateCamera(intent);
  if (!result.ok || !Number.isFinite(position) || position < range[0] || position > range[1]) return track;
  if (track.length >= cameraTrackLimit && !track.some(key => key.at === position)) return track;
  return [...track.filter(key => key.at !== position), { at: position, sequence: 0, value: result.value }]
    .sort((a, b) => a.at - b.at);
}

export function cameraAt(track: CameraTrack, position: number, base: CameraIntent): CameraIntent {
  const key = track[upperBound(track, position) - 1];
  return key?.value.frame === base.frame ? key.value : base;
}
