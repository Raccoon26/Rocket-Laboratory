import { expect, it } from "vitest";
import { startAssemblyHistory, recordScienceLink } from "./assembly-editor";
import { experimentCatalog } from "./experiment-catalog";
import { approvedPhysicsProfile } from "./science-link";
import type { ExperimentProfile } from "./inputs";
import { vehicleFixture } from "./vehicle-fixtures";
import { buildAssemblyScene } from "./vehicle-scene";
import { defaultVehicleView, presentationFor, quantityViewInput, vehicleViewLimits, vehicleViewModes } from "./vehicle-view";
import type { VehicleViewMode } from "./vehicle-view";
import type { VehicleResult } from "./vehicle";

function ok<T>(result: VehicleResult<T>) {
  if (!result.ok) throw new Error(result.issue.path + " " + result.issue.code);
  return result.value;
}

it("registers all six visual modes and the separate quantity sources", () => {
  expect(Object.entries(vehicleViewModes).map(([key, mode]) => [key, mode.source])).toEqual([
    ["exterior", "appearance"], ["transparent", "appearance"], ["cutaway", "appearance"], ["exploded", "appearance"],
    ["wireframe", "appearance"], ["component", "appearance"], ["mass", "approved-input"], ["force", "approved-input"],
    ["thermal", "environment-review"],
  ]);
});

it.each(["single", "catalog"] as const)("keeps the %s assembly and geometry references unchanged in all views", example => {
  const design = vehicleFixture(example);
  const scene = buildAssemblyScene(design);
  const serialized = JSON.stringify({ design, scene });
  const parts = new Map(scene.parts.map(part => [part.id, part]));
  for (const mode of Object.keys(vehicleViewModes) as VehicleViewMode[]) {
    const prepared = presentationFor(scene, { ...defaultVehicleView, mode }, new Set(["root"]));
    expect(prepared.vehicle).toEqual({ designId: design.designId, visualRevision: design.visualRevision });
    expect(prepared.parts.length > 0).toBe(vehicleViewModes[mode].visual);
    for (const item of prepared.parts) expect(item.source).toBe(parts.get(item.source.id));
  }
  expect(JSON.stringify({ design, scene })).toBe(serialized);
});

it("respects visibility, group selection, bounded settings and spread restoration", () => {
  const design = vehicleFixture("stack");
  const scene = buildAssemblyScene({ ...design, visual: { ...design.visual, parts: design.visual.parts.map(part =>
    part.id === "fin-left" ? { ...part, visible: false } : part) } });
  const selection = new Set(["body", "missing"]);
  const isolated = presentationFor(scene, { ...defaultVehicleView, mode: "component" }, selection);
  expect(isolated.selected).toEqual(["body"]);
  expect(isolated.parts.map(part => part.source.id)).toEqual(["body", "cap", "fin-right"]);
  const separated = presentationFor(scene, { ...defaultVehicleView, mode: "exploded", scope: "selected", spread: 999,
    opacity: -12, section: Infinity }, selection);
  expect(separated.settings).toMatchObject({ spread: 100, opacity: 10, section: 50 });
  for (const item of separated.parts) {
    expect(item.offset.some(offset => offset !== 0)).toBe(item.affected && Boolean(item.source.appearance));
    expect(item.offset.every(offset => Math.abs(offset) <= vehicleViewLimits.offset)).toBe(true);
  }
  const reset = presentationFor(scene, { ...defaultVehicleView, mode: "exploded", spread: 0 }, selection);
  expect(reset.parts.every(part => part.offset.every(value => value === 0))).toBe(true);
  expect(presentationFor(scene, { ...defaultVehicleView, mode: "component" }, new Set(["missing"])).parts).toEqual([]);
});

it("allows only the approved registered scalar fields into science views", () => {
  function link(profile: ExperimentProfile) {
    const catalog = experimentCatalog[profile];
    const fields = catalog.fields.map(field => ({ fieldId: field.fieldId, value: field.defaultValue, unit: field.unit }));
    const input = ok(approvedPhysicsProfile({ snapshot: { profile, version: 1, modelVersion: 1, modelId: catalog.modelId, fields },
      verification: "LIMITED", warnings: ["LIMITED_SCOPE"] }));
    return ok(recordScienceLink(startAssemblyHistory(vehicleFixture("catalog")), input)).science.current;
  }
  const push = link("constant-force");
  expect(quantityViewInput("mass", push)).toMatchObject({ fields: [{ value: 2, unit: "kg" }], modelVersion: 1, verification: "LIMITED" });
  expect(quantityViewInput("force", push)).toMatchObject({ fields: [{ value: 6, unit: "N" }] });
  expect(quantityViewInput("force", link("linear-damping"))).toBeNull();
  expect(quantityViewInput("thermal", push)).toBeNull();
  expect(quantityViewInput("mass", link("free-rotor"))).toBeNull();
  expect(quantityViewInput("mass", link("gravity-pair"))?.fields).toHaveLength(1);
  expect(quantityViewInput("mass", null)).toBeNull();
});
