import { experimentCatalog } from "./experiment-catalog";
import { INPUT_BYTES, isExperimentProfile } from "./input-profiles";
import type { Accepted, InputSnapshot } from "./inputs";
import { propulsionClasses, propulsionLessons } from "./propulsion-catalog";
import type { PropulsionClass } from "./propulsion-catalog";
import { captureExperiment, vehicleDataValidation, vehicleLimits } from "./vehicle";
import type { ExperimentRecord, PhysicsProfile, VehicleDesign, VehicleReference, VehicleResult } from "./vehicle";
import type { EngineEducation } from "./engine-education";
import type { Terminal } from "./cpu";

export const scienceLinkVersion = 1;
export const scienceLinkLimits = { linkBytes: 12 * 1024, inputBytes: INPUT_BYTES, records: 16, recordBytes: 16 * 1024 } as const;

export interface ScienceOrigin {
  readonly partId: string;
  readonly lessonId: PropulsionClass;
  readonly lessonVersion: 1;
  readonly settingId?: string;
}

export interface ScienceLink {
  readonly id: string;
  readonly version: typeof scienceLinkVersion;
  readonly vehicle: VehicleReference;
  readonly origin: ScienceOrigin | null;
  readonly profile: PhysicsProfile;
  readonly verification: "LIMITED";
  readonly scope: string;
}

export interface ScienceLinks {
  readonly version: typeof scienceLinkVersion;
  readonly designId: string;
  readonly revision: number;
  readonly current: ScienceLink | null;
}

export interface LinkedRun {
  readonly id: string;
  readonly linkId: string;
  readonly linkRevision: number;
  readonly linkedVisualRevision: number;
  readonly record: ExperimentRecord;
}

const { checked, fail, record, list, id, integer, oneOf, checkUniqueMembers, freeze } = vehicleDataValidation;
const encoder = new TextEncoder();

export function emptyScienceLinks(design: VehicleDesign): ScienceLinks {
  return Object.freeze({ version: scienceLinkVersion, designId: design.designId, revision: 1, current: null });
}

function byteLimit(wire: string, max: number, path: string) {
  if (wire.length > max || encoder.encode(wire).byteLength > max) fail("limit", path);
}

function readApproval(value: unknown): Accepted {
  const path = "scienceLink.approved";
  const approved = record(value, path, ["snapshot", "verification", "warnings"]);
  const snapshot = record(approved.snapshot, path + ".snapshot", ["version", "profile", "modelId", "modelVersion", "fields"]);
  if (snapshot.version !== 1 || snapshot.modelVersion !== 1) return fail("version", path + ".snapshot");
  if (!isExperimentProfile(snapshot.profile)) return fail("identifier", path + ".profile");
  const catalog = experimentCatalog[snapshot.profile];
  if (catalog.modelId !== snapshot.modelId || catalog.modelVersion !== snapshot.modelVersion) return fail("identifier", path + ".modelId");
  const fields = list(snapshot.fields, 8, path + ".fields");
  const warnings = list(approved.warnings, 1, path + ".warnings");
  if (approved.verification !== "LIMITED" || warnings.length !== 1 || warnings[0] !== "LIMITED_SCOPE") {
    return fail("shape", path + ".verification");
  }
  if (fields.length !== catalog.fields.length) return fail("shape", path + ".fields");
  const expected = new Map(catalog.fields.map(field => [field.fieldId, field]));
  const used = new Set<string>();
  for (const raw of fields) {
    const field = record(raw, path + ".field", ["fieldId", "unit", "value"]);
    const key = id(field.fieldId, path + ".fieldId");
    const metadata = expected.get(key);
    if (!metadata) return fail("identifier", path + ".fieldId");
    if (used.has(key)) return fail("duplicate", path + ".fieldId");
    used.add(key);
    if (field.unit !== metadata.unit) return fail("shape", path + ".unit");
    if (typeof field.value !== "number" || !Number.isFinite(field.value)) return fail("numeric", path + ".value");
    const { min, minInclusive, max, maxInclusive } = metadata.range;
    if (field.value < min || (!minInclusive && field.value === min) || field.value > max || (!maxInclusive && field.value === max)) {
      return fail("numeric", path + ".value");
    }
  }
  byteLimit(JSON.stringify(snapshot), scienceLinkLimits.inputBytes, path + ".snapshot");
  return value as Accepted;
}

export function sameExperimentInput(a: InputSnapshot, b: InputSnapshot) {
  return a.version === b.version && a.profile === b.profile && a.modelId === b.modelId && a.modelVersion === b.modelVersion
    && a.fields.length === b.fields.length && a.fields.every(value => {
      const other = b.fields.find(field => field.fieldId === value.fieldId);
      return other?.unit === value.unit && other.value === value.value;
    });
}

// The UI calls this after the CPU Worker returns Accepted. A saved link is revalidated on every run.
export function approvedPhysicsProfile(accepted: Accepted, previous?: PhysicsProfile): VehicleResult<PhysicsProfile> {
  return checked(() => {
    const value = readApproval(accepted);
    if (previous && sameExperimentInput(previous.approved.snapshot, value.snapshot)) return previous;
    return freeze({ profileId: "profile-" + globalThis.crypto.randomUUID(), approved: structuredClone(value) });
  });
}

function readOrigin(raw: unknown, design: VehicleDesign, education: EngineEducation, profile: PhysicsProfile) {
  const path = "scienceLink.origin";
  const source = record(raw, path, ["partId", "lessonId", "lessonVersion"], ["settingId"]);
  const partId = id(source.partId, path + ".partId");
  const lessonId = oneOf(source.lessonId, propulsionClasses, path + ".lessonId");
  const lesson = propulsionLessons[lessonId];
  if (source.lessonVersion !== lesson.version) return fail("version", path + ".lessonVersion");
  if (!design.visual.parts.some(part => part.id === partId && part.kind === "engine")) return fail("parent", path + ".partId");
  if (!lesson.relatedExperiments.some(key => key === profile.approved.snapshot.profile)) return fail("identifier", path + ".lessonId");
  if (Object.hasOwn(source, "settingId")) {
    const settingId = id(source.settingId, path + ".settingId");
    if (!education.engines.some(setting => setting.id === settingId && setting.partId === partId
      && setting.lesson.id === lessonId && setting.lesson.version === source.lessonVersion)) return fail("parent", path + ".settingId");
  }
}

function validateDocument(raw: unknown, design: VehicleDesign, education: EngineEducation): ScienceLinks {
  const path = "scienceLink";
  const value = record(raw, path, ["version", "designId", "revision", "current"]);
  if (value.version !== scienceLinkVersion) return fail("version", path + ".version");
  if (value.designId !== design.designId || education.designId !== design.designId) return fail("identifier", path + ".designId");
  integer(value.revision, 1, vehicleLimits.revision, path + ".revision");
  if (value.current === null) return value as unknown as ScienceLinks;
  const current = record(value.current, path + ".current", ["id", "version", "vehicle", "origin", "profile", "verification", "scope"]);
  id(current.id, path + ".id");
  if (current.version !== scienceLinkVersion) return fail("version", path + ".version");
  const vehicle = record(current.vehicle, path + ".vehicle", ["designId", "visualRevision"]);
  if (vehicle.designId !== design.designId) return fail("identifier", path + ".vehicle.designId");
  integer(vehicle.visualRevision, 1, design.visualRevision, path + ".vehicle.visualRevision");
  const physics = record(current.profile, path + ".profile", ["profileId", "approved"]);
  id(physics.profileId, path + ".profile.profileId");
  const approved = readApproval(physics.approved);
  if (!isExperimentProfile(approved.snapshot.profile)) return fail("identifier", path + ".profile");
  if (current.verification !== approved.verification || current.scope !== experimentCatalog[approved.snapshot.profile].scope) {
    return fail("shape", path + ".scope");
  }
  if (current.origin !== null) readOrigin(current.origin, design, education, physics as unknown as PhysicsProfile);
  return value as unknown as ScienceLinks;
}

function serialize(value: unknown, design: VehicleDesign, education: EngineEducation) {
  const wire = JSON.stringify(validateDocument(value, design, education));
  byteLimit(wire, scienceLinkLimits.linkBytes, "scienceLink");
  return wire;
}

export function encodeScienceLinks(value: unknown, design: VehicleDesign, education: EngineEducation): VehicleResult<string> {
  return checked(() => serialize(value, design, education));
}

export function decodeScienceLinks(wire: string, design: VehicleDesign, education: EngineEducation): VehicleResult<ScienceLinks> {
  return checked(() => {
    if (typeof wire !== "string") return fail("invalidJson", "scienceLink");
    byteLimit(wire, scienceLinkLimits.linkBytes, "scienceLink");
    let raw: unknown;
    try { raw = JSON.parse(wire); } catch { return fail("invalidJson", "scienceLink"); }
    const value = validateDocument(raw, design, education);
    checkUniqueMembers(wire);
    return freeze(value);
  });
}

function changed(current: ScienceLinks, link: ScienceLink | null, design: VehicleDesign, education: EngineEducation) {
  const updated = { ...current, revision: current.revision + 1, current: link };
  const wire = serialize(updated, design, education);
  return freeze(JSON.parse(wire) as ScienceLinks);
}

export function editScienceLink(links: ScienceLinks, design: VehicleDesign, education: EngineEducation, profile: PhysicsProfile | null,
  origin: ScienceOrigin | null = null): VehicleResult<ScienceLinks> {
  return checked(() => {
    if (profile === null) return links.current ? changed(links, null, design, education) : links;
    const fields = record(profile, "scienceLink.profile", ["profileId", "approved"]);
    const approved = readApproval(fields.approved);
    const canonical = { profileId: id(fields.profileId, "scienceLink.profile.profileId"), approved };
    if (!isExperimentProfile(approved.snapshot.profile)) return fail("identifier", "scienceLink.profile");
    if (origin !== null) readOrigin(origin, design, education, canonical);
    const { designId, visualRevision } = design;
    const next: ScienceLink = { id: links.current?.id ?? "link-" + globalThis.crypto.randomUUID(), version: scienceLinkVersion,
      vehicle: { designId, visualRevision }, profile: canonical, origin, verification: approved.verification,
      scope: experimentCatalog[approved.snapshot.profile].scope };
    return JSON.stringify(links.current) === JSON.stringify(next) ? links : changed(links, next, design, education);
  });
}

export function reconcileScienceLinks(links: ScienceLinks, design: VehicleDesign, education: EngineEducation): VehicleResult<ScienceLinks> {
  const attached = links.current;
  if (!attached?.origin) return { ok: true, value: links };
  const origin = attached.origin;
  const valid = checked(() => readOrigin(origin, design, education, attached.profile));
  return valid.ok ? { ok: true, value: links }
    : checked(() => changed(links, { ...attached, origin: null }, design, education));
}

export function restoreScienceLinks(current: ScienceLinks, previous: ScienceLinks, design: VehicleDesign,
  education: EngineEducation): VehicleResult<ScienceLinks> {
  return checked(() => {
    validateDocument(previous, design, education);
    return JSON.stringify(previous.current) === JSON.stringify(current.current) ? current
      : changed(current, previous.current, design, education);
  });
}

export function captureLinkedRun(link: ScienceLink, linkRevision: number, vehicle: VehicleReference, terminal: Terminal): LinkedRun {
  return Object.freeze({ id: "record-" + globalThis.crypto.randomUUID(), linkId: link.id, linkRevision,
    linkedVisualRevision: link.vehicle.visualRevision, record: captureExperiment(vehicle, link.profile, terminal) });
}

export function retainLinkedRun(prior: readonly LinkedRun[], next: LinkedRun): VehicleResult<readonly LinkedRun[]> {
  return checked(() => {
    byteLimit(JSON.stringify(next), scienceLinkLimits.recordBytes, "scienceLink.record");
    return [...prior, next].slice(-scienceLinkLimits.records);
  });
}
