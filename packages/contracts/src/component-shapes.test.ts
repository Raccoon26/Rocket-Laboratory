import { describe, expect, it } from "vitest";
import { componentKinds, componentRegistry, defaultAppearance, presetProfile, profileLimits, surfaces } from "./component-shapes";
import { outlineMesh } from "./outline-mesh";
import { buildAssemblyScene } from "./vehicle-scene";
import { vehicleFixture } from "./vehicle-fixtures";
import { applyComponent, captureExperiment, decodeVehicle, encodeVehicle, previewComponent, upgradeVehicle } from "./vehicle";
import type { ComponentEdit, VehicleDesign, VehiclePart, VehicleResult, VisualAppearance } from "./vehicle";

function extract<T>(response: VehicleResult<T>): T {
  if (!response.ok) throw new Error(response.issue.code + " " + response.issue.path);
  return response.value;
}
const fixture = () => vehicleFixture("catalog");
const find = (design: VehicleDesign, id: string) => design.visual.parts.find(part => part.id === id)!;
const roundTrip = (design: VehicleDesign) => extract(decodeVehicle(extract(encodeVehicle(design))));
function editOf(part: VehiclePart, appearance: VisualAppearance): ComponentEdit {
  return { name: part.name, visible: part.visible, pose: part.pose, appearance };
}

describe("component registration and v1 compatibility", () => {
  it("registers the full fixture with round-trippable defaults, metadata and declared controls", () => {
    const design = roundTrip(fixture());
    expect(componentKinds).toHaveLength(24);
    expect(new Set(design.visual.parts.map(part => part.kind))).toEqual(new Set(componentKinds));
    for (const part of design.visual.parts) {
      const entry = componentRegistry[part.kind];
      expect(entry.nameKey).toBe("part." + part.kind);
      expect(entry.source).toBe(design.source);
      expect(entry.license).toBe(design.license);
      expect(entry.descriptionKey).toBe("about." + entry.category);
      expect(part.appearance).toEqual(defaultAppearance(part.kind));
      if (!part.appearance) expect(entry.fields).toEqual(["name", "visible"]);
      else {
        expect(entry.presets).toContain("custom");
        expect(entry.presets).toContain(entry.defaultPreset);
        expect(entry.fields).toContain("size");
      }
    }
  });

  it("compares legacy geometry with the explicit, revision-neutral format upgrade", () => {
    const source = vehicleFixture("stack");
    expect(roundTrip(source)).toEqual(source);
    const upgraded = extract(upgradeVehicle(source));
    expect(upgraded).toEqual({ ...source, version: 2 });
    expect(buildAssemblyScene(upgraded)).toEqual(buildAssemblyScene(source));
    expect(source.version).toBe(1);
    expect(encodeVehicle({ ...fixture(), version: 1 })).toMatchObject({ ok: false, issue: { code: "shape" } });
    expect(encodeVehicle({ ...source, version: 3 })).toMatchObject({ ok: false, issue: { code: "version" } });
  });

  it("supports the bounded simple, cone, bell, spike and custom exterior meshes", () => {
    for (const preset of ["cone", "bell", "spike", "custom"] as const) {
      const source = fixture();
      const original = find(source, "nozzle");
      const applied = extract(applyComponent(source, "nozzle", editOf(original, { ...original.appearance!, profile: presetProfile(preset) })));
      const scene = buildAssemblyScene(roundTrip(applied));
      const paint = scene.parts.find(part => part.id === "nozzle")!.appearance!;
      expect(paint.faces?.length).toBeGreaterThan(2);
      expect(paint.vertices.length).toBeLessThanOrEqual(4 * ((profileLimits.maxPoints - 1) * profileLimits.subdivisions + 1));
      expect(paint.vertices.flat().every(Number.isFinite)).toBe(true);
    }
    const max = outlineMesh({ ...presetProfile("custom"), widths: [0.6, 0.3, 1, 0.4, 0.7, 0.8] }, [1, 2, 3]);
    expect(max.vertices).toHaveLength(64);
    expect(max.faces).toHaveLength(34);
    expect(max.faces.flat().every(index => index >= 0 && index < max.vertices.length)).toBe(true);
    const mirror = outlineMesh({ ...presetProfile("bell"), mirrored: false }, [1, 1, 1]);
    expect(Math.abs(Math.min(...mirror.vertices.map(([x]) => x)))).toBeLessThan(Math.max(...mirror.vertices.map(([x]) => x)));
  });
});

describe("appearance transactions and failure boundaries", () => {
  it("preserves the last confirmed revision, references, and captured science when applying a visual edit", () => {
    const source = roundTrip({ ...fixture(), physicsProfileRef: { profileId: "frozen", modelId: "education.particle", modelVersion: 1 } });
    const input = { version: 1, profile: "constant-force", modelId: "education.particle", modelVersion: 1,
      fields: [{ fieldId: "mass", unit: "kg", value: 2 }] } as const;
    const profile = { profileId: "frozen", approved: { snapshot: input, verification: "LIMITED", warnings: ["LIMITED_SCOPE"] } } as const;
    const outcome = { state: "COMPLETED", last: null, error: null, forced: false } as const;
    const record = captureExperiment(source, profile, outcome);
    const nozzle = find(source, "nozzle");
    const original = extract(encodeVehicle(source));
    const edit = { ...editOf(nozzle, { ...nozzle.appearance!, size: [1.6, 0.7, 2], color: "#aabbcc", surface: "ceramic",
      logoId: "demo-badge", profile: presetProfile("custom") }), name: "Shape B", visible: false };
    const preview = extract(previewComponent(source, "nozzle", edit));
    expect(preview.visualRevision).toBe(source.visualRevision);
    expect(find(preview, "nozzle").name).toBe("Shape B");
    expect(extract(encodeVehicle(source))).toBe(original);
    const confirmed = roundTrip(extract(applyComponent(source, "nozzle", edit)));
    expect(confirmed.visualRevision).toBe(source.visualRevision + 1);
    expect(confirmed.designId).toBe(source.designId);
    expect(confirmed.physicsProfileRef).toEqual(source.physicsProfileRef);
    expect(find(confirmed, "nozzle")).toMatchObject({ id: nozzle.id, parentId: nozzle.parentId, slotId: nozzle.slotId,
      name: edit.name, visible: false, appearance: edit.appearance });
    expect(find(confirmed, "engine")).toEqual(find(source, "engine"));
    expect(record).toEqual({ vehicle: { designId: source.designId, visualRevision: 1 }, input, outcome });
    expect(profile.approved.snapshot).toEqual(input);
    expect(extract(applyComponent(confirmed, "nozzle", edit))).toBe(confirmed);
  });

  it("round-trips each declared surface and rejects unsupported, oversized and executable inputs", () => {
    const design = roundTrip(fixture());
    const part = find(design, "nozzle");
    const appearance = part.appearance!;
    for (const surface of surfaces) {
      const confirmed = roundTrip(extract(applyComponent(design, part.id, editOf(part, { ...appearance, surface }))));
      expect(find(confirmed, part.id).appearance?.surface).toBe(surface);
    }
    const custom = presetProfile("custom");
    const bad: unknown[] = [
      { ...appearance, script: "alert(1)" }, { ...appearance, color: "#aabbcc;url(test)" },
      { ...appearance, logoId: "https://other.test" }, { ...appearance, logoId: "missing" },
      { ...appearance, size: [0, 1, 1] }, { ...appearance, size: [1, 1, Infinity] },
      { ...appearance, profile: { ...custom, preset: "turbo" } }, { ...appearance, profile: { ...custom, spread: NaN } },
      { ...appearance, profile: { ...custom, roundness: 2 } },
      { ...appearance, profile: { ...custom, widths: [1, 1] } },
      { ...appearance, profile: { ...custom, widths: [1, 1, -1] } },
      { ...appearance, profile: { ...custom, widths: Array.from({ length: 7 }, () => 1) } },
      { ...appearance, profile: { ...presetProfile("cone"), widths: [1, 1, 1] } },
    ];
    for (const value of bad) expect(applyComponent(design, part.id, editOf(part, value as VisualAppearance)).ok).toBe(false);
    expect(applyComponent(design, "missing", editOf(part, appearance))).toMatchObject({ ok: false, issue: { code: "identifier" } });
    const wing = find(design, "wing");
    expect(applyComponent(design, wing.id, editOf(wing, appearance))).toMatchObject({ ok: false, issue: { code: "shape" } });
    expect(design.visualRevision).toBe(1);
  });
});
