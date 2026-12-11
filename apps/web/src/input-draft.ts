import { defaultQuantity, normalizeQuantity } from "@rocket-laboratory/contracts/inputs";
import type { Catalog, InputIssue, InputSnapshot, NumberFormat, Profile, QuantityDraft, VirtualDetails } from "@rocket-laboratory/contracts/inputs";
import type { InputField } from "@rocket-laboratory/contracts/science";
import { CpuRuntimeError } from "@rocket-laboratory/sim-worker/cpu";
import { fieldElementId } from "./quantity-input";

export type Details = Omit<VirtualDetails, "rows">;
export type Draft = { quantities: Record<string, QuantityDraft>; details: Details; rowCount: number };
export type Issues = Record<string, InputIssue>;
export const rowKey = (index: number, field: string) => "row-" + index + "-" + field;
export const isVirtual = (profile: Profile) => profile === "virtual-vacuum" || profile === "virtual-gas";

export function defaults(catalog: Catalog, decimal: NumberFormat): Draft {
  const quantities: Draft["quantities"] = {};
  for (const field of catalog.fields) quantities[field.fieldId] = defaultQuantity(field, decimal);
  for (const field of catalog.rowFields) quantities[rowKey(0, field.fieldId)] = defaultQuantity(field, decimal);
  return { quantities, rowCount: catalog.maxRows ? 1 : 0,
    details: { id: "virtual.lesson", name: "Lab", description: "", weather: "unspecified" } };
}

export function collect(catalog: Catalog, draft: Draft, decimal: NumberFormat): { snapshot: InputSnapshot; issues: Issues } {
  const issues: Issues = {};
  function read(field: InputField, key: string) {
    const value = normalizeQuantity(field, draft.quantities[key]!, decimal);
    if (value.ok) return value.value;
    issues[key] = value.issue;
    return { fieldId: field.fieldId, value: 0, unit: field.unit };
  }
  const fields = catalog.fields.map(field => read(field, field.fieldId));
  const rows = Array.from({ length: draft.rowCount }, (_, index) => {
    const [heightM, temperatureK, pressurePa, densityKgPerM3] = catalog.rowFields.map(field =>
      read(field, rowKey(index, field.fieldId)).value);
    return { heightM: heightM!, temperatureK: temperatureK!, pressurePa: pressurePa!, densityKgPerM3: densityKgPerM3! };
  });
  const base = { version: 1, profile: catalog.profile, modelId: catalog.modelId, modelVersion: catalog.modelVersion, fields };
  return { snapshot: isVirtual(catalog.profile) ? { ...base, virtualDetails: { ...draft.details, rows } } : base, issues };
}

export function workerIssue(error: unknown, catalog: Catalog | null): Issues {
  if (!(error instanceof CpuRuntimeError)) return { connection: {} };
  const fault = error.details.fault;
  const field = fault.field ?? "model";
  const row = /^rows\.(\d+)\.(height|temperature|pressure|density|idealGas)$/.exec(field);
  if (row) {
    return { [rowKey(Number(row[1]), "row-" + (row[2] === "idealGas" ? "pressure" : row[2]))]: { fault } };
  }
  if (field === "profile.id") return { "profile-id": { fault } };
  if (field === "profile.name") return { "profile-name": { fault } };
  if (field === "profile.description") return { "profile-description": { fault } };
  if (field === "profile.vacuumWeather") return { "profile-weather": { fault } };
  if (field === "orbit.periapsis" || field.startsWith("separation")) {
    const floor = catalog?.fields.find(candidate => candidate.fieldId.endsWith(".min-separation"));
    if (floor) return { [floor.fieldId]: { fault } };
  }
  return { [field]: { fault } };
}

export function focusInput(key: string) {
  const element = document.getElementById(fieldElementId(key));
  const section = element?.closest("details");
  if (section) section.open = true;
  element?.focus();
  return Boolean(element);
}
