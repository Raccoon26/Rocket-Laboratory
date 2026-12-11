import { enginePresets, fuelClasses, fuelPresets, propulsionClasses, propulsionLessons } from "./propulsion-catalog";
import type { FuelClass, PropulsionClass } from "./propulsion-catalog";
import { vehicleDataValidation, vehicleLimits } from "./vehicle";
import type { VehicleDesign, VehicleResult } from "./vehicle";

export const engineEducationVersion = 1;
export const engineEducationLimits = {
  engines: vehicleLimits.nodes - 1,
  name: 80,
  description: 400,
  customLabel: 80,
  bytes: 48 * 1024,
} as const;

interface VersionedReference<Id extends string> {
  readonly id: Id;
  readonly version: number;
}

export interface EngineEducationInput {
  readonly preset: PropulsionClass;
  readonly fuel: FuelClass | null;
  readonly name: string;
  readonly description: string;
  readonly customMethod: string;
  readonly customFuel: string;
}

export interface EngineEducationSetting {
  readonly id: string;
  readonly version: typeof engineEducationVersion;
  readonly designId: string;
  readonly partId: string;
  readonly preset: VersionedReference<PropulsionClass>;
  readonly fuel: VersionedReference<FuelClass> | null;
  readonly lesson: VersionedReference<PropulsionClass>;
  readonly name: string;
  readonly description: string;
  readonly customMethod: string;
  readonly customFuel: string;
}

export interface EngineEducation {
  readonly version: typeof engineEducationVersion;
  readonly designId: string;
  readonly educationRevision: number;
  readonly engines: readonly EngineEducationSetting[];
}

const plainText = /[<>\p{Cc}\p{Bidi_Control}\p{Cs}]/u;
const documentPath = "education";
const { checked, fail, record, list, id, integer, oneOf, checkUniqueMembers, freeze } = vehicleDataValidation;
const utf8 = new TextEncoder();
const newSettingId = () => "education-" + globalThis.crypto.randomUUID();
const emptyEngines: readonly EngineEducationSetting[] = Object.freeze([]);

function copySetting(entry: EngineEducationSetting) {
  return { ...entry, preset: { ...entry.preset }, fuel: entry.fuel && { ...entry.fuel }, lesson: { ...entry.lesson } };
}

export function emptyEngineEducation(design: VehicleDesign): EngineEducation {
  return Object.freeze({ version: engineEducationVersion, designId: design.designId, educationRevision: 1, engines: emptyEngines });
}

function textField(value: unknown, max: number, path: string, multiline = false): string {
  if (typeof value !== "string" || plainText.test(multiline ? value.replaceAll("\n", "") : value)) return fail("shape", path);
  if (value.length > max) return fail("limit", path);
  return value;
}

function boundJson(json: string) {
  if (json.length > engineEducationLimits.bytes || utf8.encode(json).byteLength > engineEducationLimits.bytes) {
    fail("limit", documentPath);
  }
}

function readReference<Id extends string>(value: unknown, ids: readonly Id[], path: string, versionOf: (id: Id) => number): Id {
  const fields = record(value, path, ["id", "version"]);
  const key = oneOf(fields.id, ids, path + ".id");
  if (fields.version !== versionOf(key)) return fail("version", path + ".version");
  return key;
}

function textFields(fields: Record<string, unknown>, preset: PropulsionClass, fuel: FuelClass | null, path: string) {
  const name = textField(fields.name, engineEducationLimits.name, path + ".name");
  const description = textField(fields.description, engineEducationLimits.description, path + ".description", true);
  const customMethod = textField(fields.customMethod, engineEducationLimits.customLabel, path + ".customMethod");
  const customFuel = textField(fields.customFuel, engineEducationLimits.customLabel, path + ".customFuel");
  if (preset === "custom" ? !customMethod.trim() : customMethod !== "") fail("shape", path + ".customMethod");
  if (fuel === "custom" ? !customFuel.trim() : customFuel !== "") fail("shape", path + ".customFuel");
  return { name, description, customMethod, customFuel };
}
const names = ["name", "description", "customMethod", "customFuel"] as const;

function readEducation(value: unknown, design: VehicleDesign): EngineEducation {
  const fields = record(value, documentPath, ["version", "designId", "educationRevision", "engines"]);
  if (fields.version !== engineEducationVersion) fail("version", documentPath + ".version");
  if (id(fields.designId, documentPath + ".designId") !== design.designId) fail("identifier", documentPath + ".designId");
  integer(fields.educationRevision, 1, vehicleLimits.revision, documentPath + ".educationRevision");
  const engineParts = new Set(design.visual.parts.filter(part => part.kind === "engine").map(part => part.id));
  const seenParts = new Set<string>();
  const seenSettings = new Set<string>();
  for (const [index, setting] of list(fields.engines, engineEducationLimits.engines, documentPath + ".engines").entries()) {
    const path = documentPath + ".engines." + index;
    const entry = record(setting, path, ["id", "version", "designId", "partId", "preset", "fuel", "lesson", ...names]);
    const settingId = id(entry.id, path + ".id");
    const partId = id(entry.partId, path + ".partId");
    if (entry.version !== engineEducationVersion) fail("version", path + ".version");
    if (entry.designId !== design.designId) fail("identifier", path + ".designId");
    if (!engineParts.has(partId)) fail("parent", path + ".partId");
    if (seenParts.has(partId) || seenSettings.has(settingId)) fail("duplicate", path);
    seenParts.add(partId);
    seenSettings.add(settingId);
    const preset = readReference(entry.preset, propulsionClasses, path + ".preset", key => enginePresets[key].version);
    const fuel = entry.fuel === null ? null : readReference(entry.fuel, fuelClasses, path + ".fuel", key => fuelPresets[key].version);
    const lesson = readReference(entry.lesson, propulsionClasses, path + ".lesson", key => propulsionLessons[key].version);
    if (lesson !== enginePresets[preset].lessonId) fail("identifier", path + ".lesson.id");
    textFields(entry, preset, fuel, path);
  }
  return fields as unknown as EngineEducation;
}

function serialize(value: unknown, design: VehicleDesign): string {
  const json = JSON.stringify(readEducation(value, design));
  boundJson(json);
  return json;
}

export function encodeEngineEducation(value: unknown, design: VehicleDesign): VehicleResult<string> {
  return checked(() => serialize(value, design));
}

export function decodeEngineEducation(json: string, design: VehicleDesign): VehicleResult<EngineEducation> {
  return checked(() => {
    if (typeof json !== "string") return fail("invalidJson", documentPath);
    boundJson(json);
    let value: unknown;
    try { value = JSON.parse(json); } catch { return fail("invalidJson", documentPath); }
    const education = readEducation(value, design);
    checkUniqueMembers(json);
    return freeze(education);
  });
}

function commit(value: EngineEducation, design: VehicleDesign): EngineEducation {
  serialize(value, design);
  return freeze(value);
}

export function editEngineEducation(education: EngineEducation, design: VehicleDesign, partId: string,
  input: EngineEducationInput | null, createId = newSettingId): VehicleResult<EngineEducation> {
  return checked(() => {
    if (education.designId !== design.designId) return fail("identifier", documentPath + ".designId");
    if (!design.visual.parts.some(part => part.id === partId && part.kind === "engine")) return fail("parent", documentPath + ".partId");
    const original = education.engines.find(entry => entry.partId === partId);
    if (input === null) {
      if (!original) return education;
      return commit({ ...education, educationRevision: education.educationRevision + 1,
        engines: education.engines.filter(entry => entry !== original) }, design);
    }
    const fields = record(input, documentPath, ["preset", "fuel", ...names]);
    const presetId = oneOf(fields.preset, propulsionClasses, documentPath + ".preset");
    const fuelId = fields.fuel === null ? null : oneOf(fields.fuel, fuelClasses, documentPath + ".fuel");
    const text = textFields(fields, presetId, fuelId, documentPath);
    const preset = enginePresets[presetId];
    const lesson = propulsionLessons[preset.lessonId];
    const setting: EngineEducationSetting = { id: original?.id ?? createId(), version: engineEducationVersion, designId: design.designId,
      partId, preset: { id: presetId, version: preset.version }, fuel: fuelId === null ? null : { id: fuelId, version: fuelPresets[fuelId].version },
      lesson: { id: preset.lessonId, version: lesson.version }, ...text };
    if (original?.preset.id === presetId && (original.fuel?.id ?? null) === fuelId
      && names.every(key => original[key] === text[key])) return education;
    const engines = original ? education.engines.map(entry => entry === original ? setting : entry) : [...education.engines, setting];
    return commit({ ...education, engines, educationRevision: education.educationRevision + 1 }, design);
  });
}

export function reconcileEngineEducation(education: EngineEducation, design: VehicleDesign,
  copies: ReadonlyMap<string, string> | undefined, createId = newSettingId): VehicleResult<EngineEducation> {
  return checked(() => {
    if (education.designId !== design.designId) return fail("identifier", documentPath + ".designId");
    if (!education.engines.length) return education;
    const engineParts = new Set(design.visual.parts.filter(part => part.kind === "engine").map(part => part.id));
    const engines = education.engines.filter(entry => engineParts.has(entry.partId));
    for (const entry of education.engines) {
      const copy = copies?.get(entry.partId);
      if (copy === undefined) continue;
      if (!engineParts.has(copy)) return fail("parent", documentPath + ".partId");
      engines.push({ ...copySetting(entry), id: createId(), partId: copy });
    }
    if (engines.length === education.engines.length && engines.every((entry, index) => entry === education.engines[index])) return education;
    return commit({ ...education, engines, educationRevision: education.educationRevision + 1 }, design);
  });
}

export function cloneEngineEducation(education: EngineEducation, clone: VehicleDesign,
  createId = newSettingId): VehicleResult<EngineEducation> {
  return checked(() => {
    if (education.designId === clone.designId) return fail("identifier", documentPath + ".designId");
    const engines = education.engines.map(entry => ({ ...copySetting(entry), id: createId(), designId: clone.designId }));
    return commit({ ...emptyEngineEducation(clone), engines }, clone);
  });
}

export function restoreEngineEducation(current: EngineEducation, previous: EngineEducation,
  design: VehicleDesign): VehicleResult<EngineEducation> {
  return checked(() => {
    if (previous.designId !== current.designId || current.designId !== design.designId) return fail("identifier", documentPath + ".designId");
    readEducation(previous, design);
    if (JSON.stringify(previous.engines) === JSON.stringify(current.engines)) return current;
    return commit({ ...previous, educationRevision: current.educationRevision + 1 }, design);
  });
}
