import { validEnvironmentSample } from "./environment";
import type { AtmosphereRow, EnvironmentSample, VirtualProfile } from "./environment";
import { fieldValueInSi, inputFieldContract } from "./science";
import type { Fault, InputField } from "./science";
import { convertUnit } from "./units";
import { EXPERIMENT_PROFILES } from "./input-profiles";

export { EXPERIMENT_PROFILES, INPUT_BYTES, isExperimentProfile } from "./input-profiles";
export type { ExperimentProfile } from "./input-profiles";
export const INPUT_REPLY_BYTES = 8192;
export const MAX_VIRTUAL_ROWS = 32;
export const MAX_NUMBER_TEXT = 96;
export const PROFILES = [
  ...EXPERIMENT_PROFILES,
  "geometric-atmosphere", "geopotential-atmosphere", "wgs84", "sphere", "earth-spin", "virtual-vacuum", "virtual-gas",
] as const;
export type Profile = typeof PROFILES[number];

export type InputValue = Readonly<{ fieldId: string; unit: string; value: number }>;
export type VirtualDetails = Readonly<Pick<VirtualProfile, "id" | "name" | "description" | "weather"> & { rows: readonly AtmosphereRow[] }>;
export type InputSnapshot = Readonly<{
  version: number; profile: Profile; modelId: string; modelVersion: number;
  fields: readonly InputValue[]; virtualDetails?: VirtualDetails;
}>;
export type Catalog = Readonly<{
  profile: Profile; modelId: string; modelVersion: number; verification: "LIMITED";
  purpose: string; scope: string; executable: boolean; fields: readonly InputField[];
  rowFields: readonly InputField[]; maxRows: number;
}>;
export type Accepted = Readonly<{ snapshot: InputSnapshot; verification: "LIMITED"; warnings: readonly ["LIMITED_SCOPE"] }>;
export type InputCommand = { kind: "catalog"; profile: Profile } | { kind: "validate" | "query"; snapshot: InputSnapshot };
export type InputReply = { kind: "catalog"; value: Catalog } | { kind: "accepted"; value: Accepted } | { kind: "sample"; value: EnvironmentSample };

function shape(value: unknown, ...keys: string[]): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const uint16 = (value: unknown): value is number => finite(value) && Number.isInteger(value) && value >= 0 && value <= 65535;
const text = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;
const id = (value: unknown): value is string => text(value, 64) && /^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(value) && !/\s/.test(value);
const profile = (value: unknown): value is Profile => typeof value === "string" && (PROFILES as readonly string[]).includes(value);

function virtual(value: unknown): boolean {
  return shape(value, "id", "name", "description", "weather", "rows") && text(value.id, 64)
    && text(value.name, 128) && text(value.description, 512)
    && (value.weather === "unspecified" || value.weather === "clearIllustration" || value.weather === "cloudyIllustration")
    && Array.isArray(value.rows) && value.rows.length <= MAX_VIRTUAL_ROWS
    && Array.from(value.rows).every(row => shape(row, "heightM", "temperatureK", "pressurePa", "densityKgPerM3")
      && [row.heightM, row.temperatureK, row.pressurePa, row.densityKgPerM3].every(finite));
}

export function validInputSnapshot(value: unknown): value is InputSnapshot {
  const core = ["version", "profile", "modelId", "modelVersion", "fields"];
  if (!shape(value, ...core) && !(shape(value, ...core, "virtualDetails") && virtual(value.virtualDetails))) return false;
  return uint16(value.version) && profile(value.profile) && id(value.modelId) && uint16(value.modelVersion)
    && Array.isArray(value.fields) && value.fields.length <= 8 && Array.from(value.fields).every(field =>
      shape(field, "fieldId", "unit", "value") && id(field.fieldId) && text(field.unit, 16) && finite(field.value));
}

export function validInputCommand(value: unknown): value is InputCommand {
  return (shape(value, "kind", "profile") && value.kind === "catalog" && profile(value.profile))
    || (shape(value, "kind", "snapshot") && (value.kind === "validate" || value.kind === "query") && validInputSnapshot(value.snapshot));
}

function fields(value: unknown, modelId: string, max: number): boolean {
  return Array.isArray(value) && value.length <= max && Array.from(value).every(raw => {
    const field = inputFieldContract.parse(raw);
    return field.ok && field.value.modelId === modelId && field.value.verification === "LIMITED";
  });
}

export function validInputReply(value: unknown): value is InputReply {
  if (!shape(value, "kind", "value")) return false;
  const data = value.value;
  if (value.kind === "sample") return validEnvironmentSample(data);
  if (value.kind === "accepted") {
    return shape(data, "snapshot", "verification", "warnings") && data.verification === "LIMITED"
      && validInputSnapshot(data.snapshot) && data.snapshot.version === 1 && data.snapshot.modelVersion === 1
      && Array.isArray(data.warnings) && data.warnings.length === 1 && data.warnings[0] === "LIMITED_SCOPE";
  }
  return value.kind === "catalog"
    && shape(data, "profile", "modelId", "modelVersion", "verification", "purpose", "scope", "executable", "fields", "rowFields", "maxRows")
    && profile(data.profile) && id(data.modelId) && data.modelVersion === 1 && data.verification === "LIMITED"
    && text(data.purpose, 256) && text(data.scope, 256) && typeof data.executable === "boolean"
    && fields(data.fields, data.modelId, 8) && fields(data.rowFields, data.modelId, 4)
    && data.maxRows === (data.profile === "virtual-gas" ? MAX_VIRTUAL_ROWS : 0);
}

export type NumberIssue = "missing" | "incomplete" | "syntax" | "length" | "overflow" | "underflow" | "nonfinite";
type NumberResult = { ok: true; value: number } | { ok: false; issue: NumberIssue };
export type NumberFormat = "." | ",";

export function decimalFor(locale: string): NumberFormat {
  return new Intl.NumberFormat(locale, { useGrouping: false }).formatToParts(1.1)
    .find(part => part.type === "decimal")?.value === "," ? "," : ".";
}

function normalizeWidth(raw: string): string {
  return raw.replace(/[０-９Ｅｅ．，＋－]/g, char => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/−/g, "-");
}

export function parseNumber(raw: string, decimal: NumberFormat): NumberResult {
  if (raw.length > MAX_NUMBER_TEXT) return { ok: false, issue: "length" };
  let token = normalizeWidth(raw.trim());
  if (token === "") return { ok: false, issue: "missing" };
  if (/^[+-]?(?:nan|infinity)$/i.test(token)) return { ok: false, issue: "nonfinite" };
  if (token.includes(decimal === "." ? "," : ".")) return { ok: false, issue: "syntax" };
  if (decimal === ",") token = token.replaceAll(",", ".");
  if (/^[+-]?\.?$/.test(token) || /^[+-]?(?:\d+\.?\d*|\.\d+)[eE][+-]?$/.test(token)) {
    return { ok: false, issue: "incomplete" };
  }
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(token)) return { ok: false, issue: "syntax" };
  const value = Number(token);
  if (!Number.isFinite(value)) return { ok: false, issue: "overflow" };
  if (value === 0 && /[1-9]/.test(token.split(/[eE]/, 1)[0]!)) return { ok: false, issue: "underflow" };
  return { ok: true, value: value === 0 ? 0 : value };
}

export type QuantityDraft = Readonly<{ text: string; unit: string; retainedSi?: number }>;
export type InputIssue = Readonly<{ number?: NumberIssue; fault?: Fault }>;

function displayNumber(value: number, decimal: NumberFormat): string {
  return value.toString().replace(".", decimal);
}

export function normalizeQuantity(field: InputField, draft: QuantityDraft, decimal: NumberFormat):
  { ok: true; value: InputValue } | { ok: false; issue: InputIssue } {
  const usingRetained = draft.retainedSi !== undefined;
  const number = usingRetained ? { ok: true as const, value: draft.retainedSi! } : parseNumber(draft.text, decimal);
  if (!number.ok) return { ok: false, issue: { number: number.issue } };
  if (draft.unit !== field.unit && !field.displayUnits.includes(draft.unit)) {
    return { ok: false, issue: { fault: { code: "INVALID_UNIT", field: field.fieldId } } };
  }
  const result = fieldValueInSi(field, number.value, usingRetained ? field.unit : draft.unit);
  if (!result.ok) return { ok: false, issue: { fault: { ...result.error, field: field.fieldId } } };
  return { ok: true, value: { fieldId: field.fieldId, value: result.value, unit: field.unit } };
}

export function displayQuantity(field: InputField, si: number, unit: string, decimal: NumberFormat): QuantityDraft | null {
  if (unit !== field.unit && !field.displayUnits.includes(unit)) return null;
  const display = convertUnit(si, field.unit, unit);
  return display.ok ? { unit, text: displayNumber(display.value, decimal), retainedSi: si } : null;
}

export function defaultQuantity(field: InputField, decimal: NumberFormat): QuantityDraft {
  const unit = field.displayUnits[0] ?? field.unit;
  return displayQuantity(field, field.defaultValue, unit, decimal)
    ?? { unit: field.unit, text: displayNumber(field.defaultValue, decimal), retainedSi: field.defaultValue };
}
