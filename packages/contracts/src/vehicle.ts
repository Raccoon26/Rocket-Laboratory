import type { Accepted, InputSnapshot } from "./inputs";
import type { Terminal } from "./cpu";

export const VEHICLE_VERSION = 1;
export const vehicleLimits = { bytes: 65_536, nodes: 128, slots: 128, assets: 32, depth: 12,
  id: 64, name: 80, note: 256, offset: 16, size: 8, revision: 2 ** 32 - 1 } as const;

export type VisualVector = readonly [number, number, number];
export type VisualRotation = readonly [number, number, number, number];
export type PartKind = "group" | "body" | "cap" | "fin";
export type VisualShape = "box" | "wedge" | "oval";

export interface VisualPose {
  readonly offset: VisualVector;
  readonly orientation: VisualRotation;
}
export interface VehiclePart {
  readonly id: string;
  readonly parentId: string | null;
  readonly slotId: string | null;
  readonly kind: PartKind;
  readonly name: string;
  readonly order: number;
  readonly visible: boolean;
  readonly pose: VisualPose;
  readonly appearance?: {
    readonly shape: VisualShape;
    readonly size: VisualVector;
    readonly color: string;
    readonly surface: "matte" | "gloss";
    readonly assetId?: string;
    readonly logoId?: string;
  };
  readonly note?: string;
}
export interface VisualSlot {
  readonly id: string;
  readonly ownerId: string;
  readonly accepts: readonly PartKind[];
  readonly pose: VisualPose;
}
export interface VisualAsset {
  readonly id: string;
  readonly catalogKey: string;
  readonly kind: "appearance" | "logo";
}
export interface VehicleReference {
  readonly designId: string;
  readonly visualRevision: number;
}
export interface PhysicsProfile {
  readonly profileId: string;
  readonly approved: Accepted;
}
export interface ExperimentRecord {
  readonly vehicle: VehicleReference;
  readonly input: InputSnapshot;
  readonly outcome: Terminal;
}
export interface VehicleDesign extends VehicleReference {
  readonly version: typeof VEHICLE_VERSION;
  readonly name: string;
  readonly identifier: string;
  readonly source: string;
  readonly license: string;
  readonly visual: {
    readonly parts: readonly VehiclePart[];
    readonly slots: readonly VisualSlot[];
    readonly assets: readonly VisualAsset[];
  };
  readonly physicsProfileRef?: { readonly profileId: string; readonly modelId: string; readonly modelVersion: number };
  readonly reuseHistoryId?: string;
}

export type VehicleErrorCode = "invalidJson" | "version" | "shape" | "identifier" | "numeric" | "limit"
  | "duplicate" | "root" | "parent" | "cycle" | "slot" | "asset";
export type VehicleIssue = { readonly code: VehicleErrorCode; readonly path: string };
export type VehicleResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly issue: VehicleIssue };

class InvalidVehicle extends Error {
  constructor(readonly code: VehicleErrorCode, readonly path: string) { super(code); }
}
const fail = (code: VehicleErrorCode, path: string): never => { throw new InvalidVehicle(code, path); };
const partKinds: readonly PartKind[] = ["group", "body", "cap", "fin"];
const encoder = new TextEncoder();

function record(value: unknown, path: string, keys: readonly string[], optional: readonly string[] = []) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return fail("shape", path);
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return fail("shape", path);
  const properties = Object.getOwnPropertyDescriptors(value);
  for (const key of Reflect.ownKeys(properties)) {
    if (typeof key !== "string" || (!keys.includes(key) && !optional.includes(key))) return fail("shape", path);
    const property = properties[key]!;
    if (!property.enumerable || !Object.hasOwn(property, "value")) return fail("shape", path + "." + key);
  }
  for (const key of keys) if (!Object.hasOwn(properties, key)) return fail("shape", path + "." + key);
  return value as Record<string, unknown>;
}
function list(value: unknown, maximum: number, path: string): readonly unknown[] {
  if (!Array.isArray(value)) return fail("shape", path);
  if (Object.getPrototypeOf(value) !== Array.prototype) return fail("shape", path);
  if (value.length > maximum) return fail("limit", path);
  if (Reflect.ownKeys(value).length !== value.length + 1) return fail("shape", path);
  for (let index = 0; index < value.length; index++) {
    const property = Object.getOwnPropertyDescriptor(value, index);
    if (!property?.enumerable || !Object.hasOwn(property, "value")) return fail("shape", path + "." + index);
  }
  return value;
}
function id(value: unknown, path: string): string {
  if (typeof value !== "string" || value.length > vehicleLimits.id || !/^[A-Za-z0-9][A-Za-z0-9._:-]*$/u.test(value)
    || /\s/u.test(value)) return fail("identifier", path);
  return value;
}
function label(value: unknown, maximum: number, path: string, empty = false) {
  if (typeof value !== "string" || /[\p{Cc}\p{Bidi_Control}\p{Cs}]/u.test(value) || (!empty && !value.trim())) return fail("shape", path);
  if (value.length > maximum) return fail("limit", path);
}
function integer(value: unknown, min: number, max: number, path: string) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) fail("numeric", path);
}
function oneOf<T extends string>(value: unknown, options: readonly T[], path: string): T {
  if (typeof value !== "string" || !options.includes(value as T)) return fail("shape", path);
  return value as T;
}
function numbers(value: unknown, length: number, min: number, max: number, path: string): number[] {
  const values = list(value, length, path);
  if (values.length !== length) return fail("shape", path);
  return values.map((number, index) => {
    if (typeof number !== "number" || !Number.isFinite(number) || number < min || number > max) {
      return fail("numeric", path + "." + index);
    }
    return number;
  });
}
function pose(value: unknown, path: string) {
  const data = record(value, path, ["offset", "orientation"]);
  numbers(data.offset, 3, -vehicleLimits.offset, vehicleLimits.offset, path + ".offset");
  const rotation = numbers(data.orientation, 4, -1, 1, path + ".orientation");
  if (Math.abs(Math.hypot(...rotation) - 1) > 1e-6) fail("numeric", path + ".orientation");
}
function readPart(value: unknown, index: number): VehiclePart {
  const path = "visual.parts." + index;
  const data = record(value, path, ["id", "parentId", "slotId", "kind", "name", "order", "visible", "pose"], ["appearance", "note"]);
  id(data.id, path + ".id");
  if (data.parentId !== null) id(data.parentId, path + ".parentId");
  if (data.slotId !== null) id(data.slotId, path + ".slotId");
  const kind = oneOf(data.kind, partKinds, path + ".kind");
  label(data.name, vehicleLimits.name, path + ".name");
  integer(data.order, 0, 255, path + ".order");
  if (typeof data.visible !== "boolean") fail("shape", path + ".visible");
  pose(data.pose, path + ".pose");
  if (Object.hasOwn(data, "note")) label(data.note, vehicleLimits.note, path + ".note", true);
  if (kind === "group") {
    if (Object.hasOwn(data, "appearance")) fail("shape", path + ".appearance");
  } else {
    const entry = path + ".appearance";
    const appearance = record(data.appearance, entry, ["shape", "size", "color", "surface"], ["assetId", "logoId"]);
    oneOf(appearance.shape, ["box", "wedge", "oval"], entry + ".shape");
    numbers(appearance.size, 3, 0.05, vehicleLimits.size, entry + ".size");
    if (typeof appearance.color !== "string" || !/^#[0-9A-Fa-f]{6}$/u.test(appearance.color) || appearance.color.length !== 7) {
      fail("shape", entry + ".color");
    }
    oneOf(appearance.surface, ["matte", "gloss"], entry + ".surface");
    for (const ref of ["assetId", "logoId"]) if (Object.hasOwn(appearance, ref)) id(appearance[ref], entry + "." + ref);
  }
  return data as unknown as VehiclePart;
}
function readSlot(value: unknown, index: number): VisualSlot {
  const path = "visual.slots." + index;
  const data = record(value, path, ["id", "ownerId", "accepts", "pose"]);
  id(data.id, path + ".id");
  id(data.ownerId, path + ".ownerId");
  const accepted = list(data.accepts, partKinds.length, path + ".accepts")
    .map(kind => oneOf(kind, partKinds, path + ".accepts"));
  if (!accepted.length) fail("slot", path + ".accepts");
  if (new Set(accepted).size !== accepted.length) fail("duplicate", path + ".accepts");
  pose(data.pose, path + ".pose");
  return data as unknown as VisualSlot;
}
function readAsset(value: unknown, index: number): VisualAsset {
  const path = "visual.assets." + index;
  const data = record(value, path, ["id", "catalogKey", "kind"]);
  id(data.id, path + ".id");
  // Catalog keys are opaque; exclude URI schemes, slash, and filesystem traversal.
  if (typeof data.catalogKey !== "string" || !/^[a-z][a-z0-9-]{0,63}$/u.test(data.catalogKey) || /\s/u.test(data.catalogKey)) {
    fail("asset", path + ".catalogKey");
  }
  oneOf(data.kind, ["appearance", "logo"], path + ".kind");
  return data as unknown as VisualAsset;
}
function byId<T extends { readonly id: string }>(items: readonly T[], path: string) {
  const entries = new Map<string, T>();
  items.forEach((item, index) => {
    if (entries.has(item.id)) fail("duplicate", path + "." + index + ".id");
    entries.set(item.id, item);
  });
  return entries;
}
function checkTree(parts: readonly VehiclePart[], slots: readonly VisualSlot[], assets: readonly VisualAsset[]) {
  const partMap = byId(parts, "visual.parts");
  const slotMap = byId(slots, "visual.slots");
  const assetMap = byId(assets, "visual.assets");
  const roots = parts.filter(part => part.parentId === null);
  if (roots.length !== 1 || roots[0]?.kind !== "group" || roots[0].slotId !== null) fail("root", "visual.parts");
  for (const slot of slots) if (!partMap.has(slot.ownerId)) fail("slot", "visual.slots." + slot.id + ".ownerId");
  const occupied = new Set<string>();
  for (const part of parts) {
    const path = "visual.parts." + part.id;
    if (part.parentId !== null && !partMap.has(part.parentId)) fail("parent", path + ".parentId");
    if (part.parentId !== null) {
      const slot = part.slotId === null ? undefined : slotMap.get(part.slotId);
      if (!slot || slot.ownerId !== part.parentId || !slot.accepts.includes(part.kind)) fail("slot", path + ".slotId");
      else if (occupied.has(slot.id)) fail("duplicate", path + ".slotId");
      else occupied.add(slot.id);
    }
    const { assetId, logoId } = part.appearance ?? {};
    if (assetId !== undefined && assetMap.get(assetId)?.kind !== "appearance") fail("asset", path + ".assetId");
    if (logoId !== undefined && assetMap.get(logoId)?.kind !== "logo") fail("asset", path + ".logoId");
  }
  const verifiedDepth = new Map<string, number>();
  for (const part of parts) {
    const ancestors = new Set<string>();
    let cursor: VehiclePart | undefined = part;
    while (cursor && !verifiedDepth.has(cursor.id)) {
      if (ancestors.has(cursor.id)) fail("cycle", "visual.parts." + cursor.id);
      ancestors.add(cursor.id);
      cursor = cursor.parentId === null ? undefined : partMap.get(cursor.parentId);
    }
    let depth = cursor ? verifiedDepth.get(cursor.id)! : 0;
    for (const key of [...ancestors].reverse()) {
      if (++depth > vehicleLimits.depth) fail("limit", "visual.parts." + key);
      verifiedDepth.set(key, depth);
    }
  }
}

function checkVehicle(value: unknown): VehicleDesign {
  const path = "$";
  const data = record(value, path, ["version", "designId", "name", "identifier", "visualRevision", "source", "license", "visual"],
    ["physicsProfileRef", "reuseHistoryId"]);
  if (data.version !== VEHICLE_VERSION) fail("version", "version");
  id(data.designId, "designId");
  label(data.name, vehicleLimits.name, "name");
  label(data.identifier, vehicleLimits.name, "identifier", true);
  label(data.source, vehicleLimits.note, "source");
  label(data.license, vehicleLimits.name, "license");
  integer(data.visualRevision, 1, vehicleLimits.revision, "visualRevision");
  if (Object.hasOwn(data, "reuseHistoryId")) id(data.reuseHistoryId, "reuseHistoryId");
  if (Object.hasOwn(data, "physicsProfileRef")) {
    const ref = record(data.physicsProfileRef, "physicsProfileRef", ["profileId", "modelId", "modelVersion"]);
    id(ref.profileId, "physicsProfileRef.profileId");
    id(ref.modelId, "physicsProfileRef.modelId");
    integer(ref.modelVersion, 1, 65535, "physicsProfileRef.modelVersion");
  }
  const visual = record(data.visual, "visual", ["parts", "slots", "assets"]);
  const parts = list(visual.parts, vehicleLimits.nodes, "visual.parts").map(readPart);
  const slots = list(visual.slots, vehicleLimits.slots, "visual.slots").map(readSlot);
  const assets = list(visual.assets, vehicleLimits.assets, "visual.assets").map(readAsset);
  checkTree(parts, slots, assets);
  return data as unknown as VehicleDesign;
}

function checked<T>(action: () => T): VehicleResult<T> {
  try { return { ok: true, value: action() }; }
  catch (error) {
    if (error instanceof InvalidVehicle) return { ok: false, issue: { code: error.code, path: error.path } };
    throw error;
  }
}

function checkBytes(json: string) {
  if (json.length > vehicleLimits.bytes || encoder.encode(json).byteLength > vehicleLimits.bytes) fail("limit", "$");
}
function checkUniqueMembers(json: string) {
  // JSON.parse checks syntax first. Match complete strings so quoted punctuation is not structural.
  const stack: Set<string>[] = [];
  for (const [token, member] of json.matchAll(/("(?:[^"\\]|\\.)*")\s*:|"(?:[^"\\]|\\.)*"|[{}]/gsu)) {
    if (token === "{") stack.push(new Set());
    else if (token === "}") stack.pop();
    else if (member !== undefined) {
      const key = JSON.parse(member) as string;
      const members = stack.at(-1)!;
      if (members.has(key)) fail("duplicate", "$");
      members.add(key);
    }
  }
}
function freeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

export function decodeVehicle(json: string): VehicleResult<VehicleDesign> {
  return checked(() => {
    if (typeof json !== "string") return fail("invalidJson", "$");
    checkBytes(json);
    let value: unknown;
    try { value = JSON.parse(json); } catch { return fail("invalidJson", "$"); }
    const design = checkVehicle(value);
    checkUniqueMembers(json);
    return freeze(design);
  });
}

export function encodeVehicle(value: unknown): VehicleResult<string> {
  return checked(() => {
    const design = checkVehicle(value);
    const json = JSON.stringify(design);
    checkBytes(json);
    return json;
  });
}

export function vehicleId(kind: "design" | "part" | "slot"): string {
  return kind + "-" + globalThis.crypto.randomUUID();
}

function copyVehicle(value: VehicleDesign): VehicleResult<VehicleDesign> {
  const json = encodeVehicle(value);
  return json.ok ? decodeVehicle(json.value) : json;
}

export function reviseVehicle(design: VehicleDesign, changes: Partial<Pick<VehicleDesign, "name" | "identifier" | "visual">>): VehicleResult<VehicleDesign> {
  const { name = design.name, identifier = design.identifier, visual = design.visual } = changes;
  return copyVehicle({ ...design, name, identifier, visual, visualRevision: design.visualRevision + 1 });
}

export function cloneVehicle(design: VehicleDesign, name: string): VehicleResult<VehicleDesign> {
  const copy = { ...design, name, designId: vehicleId("design"), visualRevision: 1 };
  delete copy.reuseHistoryId;
  return copyVehicle(copy);
}

export function captureExperiment(design: VehicleReference, profile: PhysicsProfile, outcome: Terminal): ExperimentRecord {
  return freeze(structuredClone({ vehicle: { designId: design.designId, visualRevision: design.visualRevision },
    input: profile.approved.snapshot, outcome }));
}
