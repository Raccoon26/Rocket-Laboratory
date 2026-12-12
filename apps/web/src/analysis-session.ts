import { useSyncExternalStore } from "react";
import { acceptSample, telemetryLimits } from "@rocket-laboratory/contracts/telemetry";
import type { AnalysisRun } from "@rocket-laboratory/contracts/telemetry";
import type { Snapshot, Terminal } from "@rocket-laboratory/contracts/cpu";

type State = { readonly runs: readonly AnalysisRun[]; readonly refused: boolean; readonly bytes: number };
let state: State = { runs: [], refused: false, bytes: 0 };
const subscribers = new Set<() => void>();
const read = () => state;
function subscribe(listener: () => void) {
  subscribers.add(listener);
  return () => { subscribers.delete(listener); };
}
function publish(next: State) {
  state = next;
  for (const subscriber of subscribers) subscriber();
}
export function useAnalysisRecords() { return useSyncExternalStore(subscribe, read); }
export function restoreAnalysisRecords(runs: readonly AnalysisRun[]) {
  publish({ runs, refused: false, bytes: runs.reduce((total, run) => total + run.bytes, 0) });
}

export function loadAnalysisRecord(run: AnalysisRun) {
  if (state.runs.some(item => item.id === run.id || item.runId !== null && item.runId === run.runId)) return false;
  if (state.runs.length >= telemetryLimits.runs || state.bytes + run.bytes > telemetryLimits.bytes) return false;
  publish({ ...state, runs: [...state.runs, run], bytes: state.bytes + run.bytes });
  return true;
}

export function openAnalysisRun(run: AnalysisRun) {
  if (state.runs.length >= telemetryLimits.runs || state.bytes + run.bytes > telemetryLimits.bytes) {
    publish({ ...state, refused: true });
    return null;
  }
  publish({ ...state, runs: [...state.runs, run], bytes: state.bytes + run.bytes });
  return run.id;
}

function revise(id: string | null, update: (before: AnalysisRun) => AnalysisRun) {
  const before = state.runs.find(run => run.id === id);
  if (!before || before.terminal || before.interrupted) return;
  const after = update(before);
  if (after !== before) publish({ ...state, runs: state.runs.map(run => run === before ? after : run),
    bytes: state.bytes + after.bytes - before.bytes });
}

export function observeAnalysisSample(id: string | null, sample: Snapshot, collect: boolean) {
  revise(id, run => acceptSample(run, sample, telemetryLimits.bytes - state.bytes, collect));
}

export function closeAnalysisRun(id: string | null, terminal: Terminal | null) {
  revise(id, run => ({ ...run, terminal, interrupted: terminal === null }));
}
