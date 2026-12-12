import type { Quality, Vector3, View } from "./render";
import type { LaunchPhase } from "./launch";
import type { FacilityKind } from "./spaceport";
import type { PartKind } from "./vehicle";
import { vehicleDataValidation } from "./vehicle";
import type { VehicleResult } from "./vehicle";

export const cameraVersion = 1;
export const cameraModes = ["ground", "pad", "rocket", "side", "front", "top", "engine", "mounted", "stage", "payload",
  "body-system", "orbit", "free", "deck", "landing", "ship", "tower", "facility-camera", "detached", "auto", "cinematic"] as const;
export type CameraMode = typeof cameraModes[number];
export const cameraLimits = { views: 4, presets: 12, presetBytes: 8192, name: 40, minZoom: 0.2, maxZoom: 8, pan: 2400,
  pixels: { low: 921_600, standard: 4_147_200, high: 8_388_608 } } as const;
type RefKind = "vehicle" | "part" | "facility" | "body";
export interface CameraRef { readonly kind: RefKind; readonly id: string }
export interface CameraIntent {
  readonly version: typeof cameraVersion;
  readonly id: string;
  readonly mode: CameraMode;
  readonly projection: "orthographic" | "perspective";
  readonly view: View;
  readonly frame: string;
  readonly target: CameraRef | null;
  readonly zoom: number;
  readonly pan: readonly [number, number];
  readonly auto: boolean;
}
export interface CameraPreset { readonly name: string; readonly intent: CameraIntent }
export type CameraTarget = CameraRef & {
  readonly position: Vector3;
  readonly partKind?: PartKind;
  readonly facilityKind?: FacilityKind;
  readonly detached?: boolean;
  readonly name?: string;
};
export interface CameraContext {
  readonly frame: string;
  readonly targets: readonly CameraTarget[];
  readonly phase?: LaunchPhase;
  readonly focusedFacility?: string;
  readonly orbitalRecord?: boolean;
  readonly reducedMotion?: boolean;
}
export interface CameraPlan {
  readonly view: View;
  readonly zoom: number;
  readonly pan: CameraIntent["pan"];
  readonly anchor?: CameraTarget;
  readonly fit?: readonly Vector3[];
  readonly notice?: "targetMissing" | "orbitMissing" | "planar" | "motionLimited";
  readonly mode: CameraMode;
}
const { checked, fail, record, oneOf, id, numbers, label } = vehicleDataValidation;
const views = ["side", "front", "top"] as const;
const refs = ["vehicle", "part", "facility", "body"] as const;

export function defaultCamera(id: string, view: View, frame: string): CameraIntent {
  return { version: cameraVersion, id, frame, mode: "free", view, projection: "orthographic", target: null, zoom: 1, pan: [0, 0], auto: true };
}

export function validateCamera(value: unknown, context?: CameraContext): VehicleResult<CameraIntent> {
  return checked(() => {
    const source = record(value, "camera", ["version", "id", "mode", "projection", "view", "frame", "target", "zoom", "pan", "auto"]);
    if (source.version !== cameraVersion) return fail("version", "camera");
    id(source.id, "camera.id");
    oneOf(source.mode, cameraModes, "camera.mode");
    oneOf(source.projection, ["orthographic", "perspective"], "camera.projection");
    oneOf(source.view, views, "camera.view");
    id(source.frame, "camera.frame");
    numbers([source.zoom], 1, cameraLimits.minZoom, cameraLimits.maxZoom, "camera.zoom");
    numbers(source.pan, 2, -cameraLimits.pan, cameraLimits.pan, "camera.pan");
    if (typeof source.auto !== "boolean") return fail("shape", "camera.auto");
    if (source.target !== null) {
      const target = record(source.target, "camera.target", ["id", "kind"]);
      id(target.id, "camera.target.id");
      oneOf(target.kind, refs, "camera.target.kind");
      if (context && !context.targets.some(item => item.kind === target.kind && item.id === target.id)) return fail("identifier", "camera.target");
    }
    if (context && context.frame !== source.frame) return fail("identifier", "camera.frame");
    const intent = source as unknown as CameraIntent;
    return Object.freeze({ ...intent, target: intent.target && Object.freeze({ ...intent.target }), pan: Object.freeze([...intent.pan] as const) });
  });
}

export function saveCameraPreset(presets: readonly CameraPreset[], intent: CameraIntent, name: string, presetId?: string) {
  return checked(() => {
    label(name, cameraLimits.name, "camera.name");
    if (presetId !== undefined && !presets.some(item => item.intent.id === presetId)) return fail("identifier", "camera.preset");
    if (presetId === undefined && presets.length >= cameraLimits.presets) return fail("limit", "camera.presets");
    const result = validateCamera({ ...intent, id: presetId ?? crypto.randomUUID() });
    if (!result.ok) return fail(result.issue.code, result.issue.path);
    const entry = Object.freeze({ intent: result.value, name });
    const next = presetId === undefined ? [...presets, entry] : presets.map(item => item.intent.id === presetId ? entry : item);
    if (new TextEncoder().encode(JSON.stringify(next)).length > cameraLimits.presetBytes) return fail("limit", "camera.presets");
    return { presets: Object.freeze(next), id: entry.intent.id };
  });
}

export function removeCameraPreset(presets: readonly CameraPreset[], id: string) {
  return Object.freeze(presets.filter(item => item.intent.id !== id));
}

const facilities: Partial<Record<CameraMode, readonly FacilityKind[]>> = {
  pad: ["pad"], deck: ["seaPlatform", "landingShip"], landing: ["landing"], ship: ["recoveryShip"], tower: ["catchTower"],
  "facility-camera": ["camera"],
};

export function cameraTargets(mode: CameraMode, targets: readonly CameraTarget[]) {
  const kinds = facilities[mode];
  if (kinds) return targets.filter(target => target.facilityKind !== undefined && kinds.includes(target.facilityKind));
  switch (mode) {
    case "rocket": return targets.filter(target => target.kind === "vehicle" || target.kind === "body");
    case "engine": return targets.filter(target => target.partKind === "engine" || target.partKind === "nozzle");
    case "stage": return targets.filter(target => target.partKind === "group" || target.partKind === "stage-coupler");
    case "payload": return targets.filter(target => target.partKind === "payload" || target.partKind === "satellite" || target.partKind === "probe");
    case "mounted": return targets.filter(target => target.kind === "part");
    case "detached": return targets.filter(target => target.detached === true);
    default: return [];
  }
}

function autoMode(mode: "auto" | "cinematic", phase: LaunchPhase | undefined) {
  switch (phase) {
    case "ignition": case "countdown": return mode === "cinematic" ? "pad" : "ground";
    case "departure": case "ascending": case "atmosphere": case "space": case "reentry": case "recovery-approach":
      return "rocket";
    case "booster-separated": case "stage-separated": case "fairing-separated":
      return mode === "cinematic" ? "detached" : "rocket";
    case "payload-visible": case "panels-deployed": return mode === "cinematic" ? "payload" : "rocket";
    case "recovery-contact": case "recovery-secured": case "recovery-transport": return "landing";
    default: return "ground";
  }
}

export function resolveCamera(intent: CameraIntent, context: CameraContext): CameraPlan {
  const base = { view: intent.view, zoom: intent.zoom, pan: intent.pan, mode: intent.mode };
  const automatic = intent.mode === "auto" || intent.mode === "cinematic";
  if (intent.frame !== context.frame) return { ...base, mode: "free", notice: "targetMissing" };
  if (automatic && !intent.auto) return { ...base, mode: "free" };
  if (automatic && context.reducedMotion) return { ...base, mode: "ground", notice: "motionLimited" };
  const mode = automatic ? autoMode(intent.mode as "auto" | "cinematic", context.phase) : intent.mode;
  const planar = intent.projection === "perspective" || mode === "mounted" ? "planar" as const : undefined;
  if (mode === "body-system" || mode === "orbit") {
    const bodies = context.targets.filter(target => target.kind === "body");
    if (!context.orbitalRecord || bodies.length < 2) return { ...base, mode: "free", notice: "orbitMissing" };
    return { ...base, mode, view: mode === "orbit" ? "top" : base.view, fit: bodies.map(body => body.position), ...(planar && { notice: planar }) };
  }
  if (mode === "ground" || mode === "side" || mode === "front" || mode === "top" || mode === "free") {
    return { ...base, mode, view: mode === "ground" ? "side" : mode === "free" ? intent.view : mode, ...(planar && { notice: planar }) };
  }
  const candidates = cameraTargets(mode, context.targets);
  const station = automatic && context.focusedFacility && mode === "landing"
    ? context.targets.find(target => target.kind === "facility" && target.id === context.focusedFacility) : undefined;
  const anchor = intent.target ? candidates.find(target => target.kind === intent.target?.kind && target.id === intent.target.id)
    : station || candidates[0];
  if (!anchor) return { ...base, mode: "free", notice: "targetMissing" };
  const close = mode === "pad" || mode === "engine" || mode === "payload" || mode === "detached";
  return { ...base, mode, ...(planar && { notice: planar }), anchor, zoom: intent.zoom * (close ? 1.5 : 1) };
}

export function visibleCameraCount(count: number, quality: Quality, narrow: boolean) {
  if (narrow || quality === "low") return 1;
  return Number.isInteger(count) ? Math.max(1, Math.min(cameraLimits.views, count)) : 1;
}

export function cameraPixels(quality: Quality, count: number) {
  return Math.floor(cameraLimits.pixels[quality] / visibleCameraCount(count, quality, false));
}
