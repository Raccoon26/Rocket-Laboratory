import { createFacility, decodeSpaceport, encodeSpaceport, facilityKinds, spaceportLimits, spaceportPreset } from "./spaceport";
import type { Facility, FacilityKind, SpaceportDesign, SpaceportEnvironment } from "./spaceport";
import { vehicleDataValidation } from "./vehicle";
import type { VehicleResult, VisualVector } from "./vehicle";

type DraftFields = Pick<Facility, "position" | "heading" | "size" | "color" | "surface">;
export type SpaceportEdit =
  | { type: "name"; name: string; identifier: string }
  | { type: "environment"; value: SpaceportEnvironment }
  | { type: "preset"; terrain: SpaceportEnvironment["terrain"] }
  | { type: "references"; lightingId: string | null; cameraId: string | null }
  | { type: "add"; kind: FacilityKind; position?: VisualVector }
  | { type: "update"; id: string; fields: DraftFields }
  | { type: "translate"; ids: readonly string[]; delta: VisualVector; snap: boolean }
  | { type: "order"; id: string; direction: -1 | 1 }
  | { type: "remove" | "clone"; ids: readonly string[] }
  | { type: "visibility"; ids: readonly string[]; visible: boolean };

export interface SpaceportHistory {
  readonly current: SpaceportDesign;
  readonly past: readonly string[];
  readonly future: readonly string[];
}

export function startSpaceportHistory(current: SpaceportDesign): SpaceportHistory {
  return { current, past: [], future: [] };
}

export const facilityGridStep = 0.25;

export function spaceportHistorySize(history: SpaceportHistory) {
  return [...history.past, ...history.future].reduce((sum, snapshot) => sum + snapshot.length * 2, 0);
}

function bounded(history: SpaceportHistory, available: number): SpaceportHistory {
  if (!Number.isFinite(available)) available = spaceportLimits.historyBytes;
  const budget = Math.min(spaceportLimits.historyBytes, Math.max(0, available));
  const past = [...history.past];
  const future = [...history.future];
  let size = spaceportHistorySize(history);
  while (size > budget || past.length + future.length > spaceportLimits.historyEntries) {
    size -= (past.shift() ?? future.shift()!).length * 2;
  }
  return { ...history, past, future };
}

export function trimSpaceportHistory(history: SpaceportHistory, available: number) {
  return spaceportHistorySize(history) > available ? bounded(history, available) : history;
}

export function translateFacilities(design: SpaceportDesign, ids: readonly string[], delta: VisualVector, snap: boolean) {
  const selected = new Set(ids);
  const move = (value: number, index: number) => {
    const distance = delta[index]!;
    const next = value + distance;
    if (!distance || !snap) return next;
    return Math.round(next / facilityGridStep) * facilityGridStep;
  };
  return design.facilities.map(item => selected.has(item.id) ? { ...item, position: [
    move(item.position[0], 0), move(item.position[1], 1), move(item.position[2], 2),
  ] as const } : item);
}

function reject(code: "identifier" | "limit"): VehicleResult<never> {
  return { ok: false, issue: { code, path: "spaceport.facilities" } };
}

export function editSpaceport(history: SpaceportHistory, edit: SpaceportEdit,
  available: number = spaceportLimits.historyBytes): VehicleResult<SpaceportHistory> {
  const { current } = history;
  let value = current;
  if ("id" in edit && !current.facilities.some(item => item.id === edit.id)) return reject("identifier");
  if ("ids" in edit && edit.ids.some(id => !current.facilities.some(item => item.id === id))) return reject("identifier");
  const selection = "ids" in edit ? new Set(edit.ids) : new Set<string>();
  switch (edit.type) {
    case "name": value = { ...current, name: edit.name, identifier: edit.identifier }; break;
    case "environment": value = { ...current, environment: edit.value }; break;
    case "preset": value = { ...current, ...spaceportPreset(edit.terrain) }; break;
    case "references": value = { ...current, lightingId: edit.lightingId, cameraId: edit.cameraId }; break;
    case "add":
      if (!facilityKinds.includes(edit.kind)) return reject("identifier");
      if (current.facilities.length >= spaceportLimits.facilities) return reject("limit");
      value = { ...current, facilities: [...current.facilities, createFacility(edit.kind, edit.position)] };
      break;
    case "update": value = { ...current, facilities: current.facilities.map(item =>
      item.id === edit.id ? { ...item, ...edit.fields } : item) }; break;
    case "visibility": value = { ...current, facilities: current.facilities.map(item =>
      selection.has(item.id) ? { ...item, visible: edit.visible } : item) }; break;
    case "translate": value = { ...current, facilities: translateFacilities(current, edit.ids, edit.delta, edit.snap) }; break;
    case "remove": value = { ...current, facilities: current.facilities.filter(item => !selection.has(item.id)),
      lightingId: selection.has(current.lightingId ?? "") ? null : current.lightingId,
      cameraId: selection.has(current.cameraId ?? "") ? null : current.cameraId }; break;
    case "clone": {
      if (current.facilities.length + selection.size > spaceportLimits.facilities) return reject("limit");
      const copies = current.facilities.filter(item => selection.has(item.id)).map(item => ({ ...item, id: crypto.randomUUID() }));
      value = { ...current, facilities: [...current.facilities, ...copies] };
      break;
    }
    case "order": {
      const facilities = [...current.facilities];
      const index = facilities.findIndex(item => item.id === edit.id);
      const next = index + edit.direction;
      if (next < 0 || next >= facilities.length) return { ok: true, value: history };
      [facilities[index], facilities[next]] = [facilities[next]!, facilities[index]!];
      value = { ...current, facilities };
      break;
    }
  }
  const before = encodeSpaceport(current);
  if (!before.ok) return before;
  const after = encodeSpaceport(value);
  if (!after.ok) return after;
  if (before.value === after.value) return { ok: true, value: history };
  const document = withRevision(value, current.revision + 1);
  if (!document.ok) return document;
  return { ok: true, value: bounded({ current: document.value, past: [...history.past, before.value], future: [] }, available) };
}

function withRevision(value: SpaceportDesign, revision: number): VehicleResult<SpaceportDesign> {
  const candidate = { ...value, revision };
  const encoded = encodeSpaceport(candidate);
  return encoded.ok ? { ok: true, value: vehicleDataValidation.freeze(structuredClone(candidate)) } : encoded;
}

export function travelSpaceport(history: SpaceportHistory, direction: "undo" | "redo",
  available: number = spaceportLimits.historyBytes): VehicleResult<SpaceportHistory> {
  const undo = direction === "undo";
  const snapshots = undo ? history.past : history.future;
  const previous = snapshots.at(-1);
  if (previous === undefined) return { ok: true, value: history };
  const restored = decodeSpaceport(previous);
  if (!restored.ok) return restored;
  if (restored.value.id !== history.current.id) return reject("identifier");
  const before = encodeSpaceport(history.current);
  if (!before.ok) return before;
  const current = withRevision(restored.value, history.current.revision + 1);
  if (!current.ok) return current;
  return { ok: true, value: bounded({ current: current.value,
    past: undo ? snapshots.slice(0, -1) : [...history.past, before.value],
    future: undo ? [...history.future, before.value] : snapshots.slice(0, -1) }, available) };
}
