import { surfaces } from "./component-shapes";
import type { Surface } from "./component-shapes";
import { rotateVisual } from "./vehicle-scene";
import type { AssemblyPart, AssemblyScene } from "./vehicle-scene";
import { vehicleDataValidation, vehicleLimits } from "./vehicle";
import type { VehicleResult, VisualVector } from "./vehicle";

export const spaceportVersion = 1;
export const spaceportLimits = { facilities: 48, documents: 1, bytes: 32 * 1024, historyEntries: 24, historyBytes: 128 * 1024,
  sharedHistoryBytes: 4 * 1024 * 1024, offset: 16, minSize: 0.1, maxSize: 8 } as const;

export const terrains = ["plain", "coast", "desert"] as const;
export const daylights = ["day", "night"] as const;
export const skies = ["clear", "cloudy", "fog", "rain", "snow"] as const;
export interface SpaceportEnvironment {
  readonly terrain: typeof terrains[number];
  readonly daylight: typeof daylights[number];
  readonly sky: typeof skies[number];
}

export const defaultSpaceportEnvironment = { terrain: "plain", daylight: "day", sky: "clear" } as const;
const source = "rocket-laboratory";
const license = "project-owner-review";

function prop<K extends string>(key: K, size: VisualVector, color: string, shape: "box" | "wedge") {
  return { key, assetId: "prop-" + key, size, color, shape, source, license,
    editable: ["position", "heading", "size", "color", "surface", "visible"] } as const;
}

export const facilityRegistry = {
  pad: prop("pad", [3.4, 3, 0.44], "#8595B0", "box"),
  tower: prop("tower", [0.7, 0.85, 3.7], "#A5B1BB", "box"),
  control: prop("control", [2.2, 1.5, 0.72], "#607A9F", "box"),
  building: prop("building", [1.6, 1.3, 0.55], "#947F6D", "box"),
  landing: prop("landing", [3.6, 3.6, 0.22], "#659A87", "box"),
  landingShip: prop("landingShip", [4, 1.6, 0.5], "#65829E", "wedge"),
  seaPlatform: prop("seaPlatform", [3.4, 2.6, 0.35], "#7B8B9B", "box"),
  runway: prop("runway", [6.5, 1.1, 0.12], "#586C83", "box"),
  catchTower: prop("catchTower", [0.9, 1.2, 3.1], "#AB796F", "box"),
  recoveryShip: prop("recoveryShip", [2.9, 1.25, 0.67], "#868CAE", "wedge"),
  lighting: prop("lighting", [0.28, 0.28, 1.8], "#D7B66D", "box"),
  camera: prop("camera", [0.35, 0.48, 0.68], "#80A5B7", "wedge"),
} as const;

export type FacilityKind = keyof typeof facilityRegistry;
export const facilityKinds = Object.keys(facilityRegistry) as FacilityKind[];

export interface Facility {
  readonly id: string;
  readonly kind: FacilityKind;
  readonly assetId: string;
  readonly position: VisualVector;
  readonly heading: number;
  readonly size: VisualVector;
  readonly color: string;
  readonly surface: Surface;
  readonly visible: boolean;
}

export interface SpaceportDesign {
  readonly version: typeof spaceportVersion;
  readonly id: string;
  readonly name: string;
  readonly identifier: string;
  readonly revision: number;
  readonly environment: SpaceportEnvironment;
  readonly facilities: readonly Facility[];
  readonly lightingId: string | null;
  readonly cameraId: string | null;
}

export interface SpaceportCapture {
  readonly design: SpaceportDesign;
  readonly scene: AssemblyScene;
  readonly pad: VisualVector | null;
}

const { checked, fail, record, list, id, label, numbers, integer, oneOf, checkUniqueMembers, freeze } = vehicleDataValidation;
const encoder = new TextEncoder();

function checkBytes(json: string) {
  if (json.length > spaceportLimits.bytes || encoder.encode(json).byteLength > spaceportLimits.bytes) fail("limit", "spaceport");
}

function validate(value: unknown): SpaceportDesign {
  const data = record(value, "spaceport", ["version", "id", "name", "identifier", "revision", "environment", "facilities", "lightingId", "cameraId"]);
  if (data.version !== spaceportVersion) fail("version", "spaceport.version");
  id(data.id, "spaceport.id");
  label(data.name, 80, "spaceport.name");
  label(data.identifier, 32, "spaceport.identifier", true);
  integer(data.revision, 1, vehicleLimits.revision, "spaceport.revision");
  const env = record(data.environment, "spaceport.environment", ["terrain", "daylight", "sky"]);
  oneOf(env.terrain, terrains, "spaceport.terrain");
  oneOf(env.daylight, daylights, "spaceport.daylight");
  oneOf(env.sky, skies, "spaceport.sky");
  const facilities = list(data.facilities, spaceportLimits.facilities, "spaceport.facilities");
  const kinds = new Map<string, FacilityKind>();
  for (const [index, value] of facilities.entries()) {
    const path = "spaceport.facilities." + index;
    const item = record(value, path, ["id", "kind", "assetId", "position", "heading", "size", "color", "surface", "visible"]);
    const facilityId = id(item.id, path + ".id");
    if (kinds.has(facilityId)) fail("duplicate", path + ".id");
    const kind = oneOf(item.kind, facilityKinds, path + ".kind");
    kinds.set(facilityId, kind);
    if (item.assetId !== facilityRegistry[kind].assetId) fail("identifier", path + ".assetId");
    numbers(item.position, 3, -spaceportLimits.offset, spaceportLimits.offset, path + ".position");
    numbers([item.heading], 1, -180, 180, path + ".heading");
    numbers(item.size, 3, spaceportLimits.minSize, spaceportLimits.maxSize, path + ".size");
    if (typeof item.color !== "string" || !/^#[\dA-F]{6}$/iu.test(item.color)) fail("shape", path + ".color");
    oneOf(item.surface, surfaces, path + ".surface");
    if (typeof item.visible !== "boolean") fail("shape", path + ".visible");
  }
  for (const [key, kind] of [["lightingId", "lighting"], ["cameraId", "camera"]] as const) {
    if (data[key] !== null && kinds.get(id(data[key], "spaceport." + key)) !== kind) fail("identifier", "spaceport." + key);
  }
  return data as unknown as SpaceportDesign;
}

export function encodeSpaceport(value: SpaceportDesign): VehicleResult<string> {
  return checked(() => {
    const json = JSON.stringify(validate(value));
    checkBytes(json);
    return json;
  });
}

export function decodeSpaceport(json: string): VehicleResult<SpaceportDesign> {
  return checked(() => {
    if (typeof json !== "string") return fail("invalidJson", "spaceport");
    checkBytes(json);
    let value: unknown;
    try { value = JSON.parse(json); } catch { return fail("invalidJson", "spaceport"); }
    checkUniqueMembers(json);
    return freeze(validate(value));
  });
}

export function createFacility(kind: FacilityKind, position: VisualVector = [0, 0, 0]): Facility {
  const { assetId, size, color } = facilityRegistry[kind];
  return { id: crypto.randomUUID(), kind, assetId, position, heading: 0, size, color, surface: "matte", visible: true };
}

export function spaceportPreset(terrain: SpaceportEnvironment["terrain"]) {
  const facilities = [createFacility("pad", [0, 0, 0.22]), createFacility("tower", [-2.4, 0.55, 1.85]),
    createFacility("control", [3.7, 1.6, 0.36]), createFacility("lighting", [-1.9, -2.1, 0.9])];
  if (terrain === "coast") facilities.push(createFacility("seaPlatform", [6, -3, 0.175]));
  if (terrain === "desert") facilities.push(createFacility("runway", [5.4, -2.3, 0.06]));
  return { environment: { ...defaultSpaceportEnvironment, terrain }, facilities,
    lightingId: facilities[3]!.id, cameraId: null };
}

export function createSpaceport(name: string, preset?: SpaceportEnvironment["terrain"]): SpaceportDesign {
  const display = preset ? spaceportPreset(preset) : { environment: defaultSpaceportEnvironment, facilities: [], lightingId: null, cameraId: null };
  return freeze({ version: spaceportVersion, id: crypto.randomUUID(), revision: 1, name, identifier: "", ...display });
}

const box: readonly VisualVector[] = [-0.5, 0.5].flatMap(x =>
  [-0.5, 0.5].flatMap(y => [-0.5, 0.5].map(z => [x, y, z] as const)));
const wedge: readonly VisualVector[] = [-0.5, 0.5].flatMap(z => [
  [-0.5, -0.5, z], [0.5, -0.5, z], [0.5, 0.25, z], [0, 0.5, z], [-0.5, 0.25, z],
]);

function displayPart(item: Facility): AssemblyPart {
  const angle = item.heading * Math.PI / 360;
  const geometry = facilityRegistry[item.kind].shape === "wedge" ? wedge : box;
  const vertices = geometry.map(([x, y, z]) => {
    const moved = rotateVisual([x * item.size[0], y * item.size[1], z * item.size[2]], [Math.cos(angle), 0, 0, Math.sin(angle)]);
    return [moved[0] + item.position[0], moved[1] + item.position[1], moved[2] + item.position[2]] as const;
  });
  return { id: item.id, parentId: null, ancestors: [], kind: "body", name: item.kind,
    visible: item.visible, position: item.position, appearance: { vertices, color: item.color, surface: item.surface } };
}

export function buildSpaceportScene(design: SpaceportDesign): SpaceportCapture {
  const pad = design.facilities.find(item => item.kind === "pad" && item.visible);
  return { design, scene: { designId: design.id, visualRevision: design.revision, parts: design.facilities.map(displayPart) },
    pad: pad ? [pad.position[0], pad.position[1], pad.position[2] + pad.size[2] / 2] : null };
}

export function captureSpaceport(design: SpaceportDesign, requiresPad = true): VehicleResult<SpaceportCapture> {
  const wire = encodeSpaceport(design);
  if (!wire.ok) return wire;
  const copy = decodeSpaceport(wire.value);
  if (!copy.ok) return copy;
  const captured = buildSpaceportScene(copy.value);
  return captured.pad || !requiresPad ? { ok: true, value: freeze(captured) }
    : { ok: false, issue: { code: "shape", path: "spaceport.pad" } };
}
