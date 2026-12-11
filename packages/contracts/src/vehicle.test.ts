import { describe, expect, it } from "vitest";
import { buildAssemblyScene } from "./vehicle-scene";
import { vehicleFixture } from "./vehicle-fixtures";
import { captureExperiment, cloneVehicle, decodeVehicle, encodeVehicle, reviseVehicle, vehicleId, vehicleLimits } from "./vehicle";
import type { VehicleDesign, VehicleErrorCode, VehiclePart, VehicleResult } from "./vehicle";
import type { Accepted } from "./inputs";
import type { Terminal } from "./cpu";

function success<T>(result: VehicleResult<T>): T {
  if (!result.ok) throw new Error(result.issue.code + " " + result.issue.path);
  return result.value;
}
const fixture = () => vehicleFixture("stack");
const setPart = (design: VehicleDesign, index: number, changes: Partial<VehiclePart>): VehicleDesign => ({
  ...design, visual: { ...design.visual, parts: design.visual.parts.map((part, i) => i === index ? { ...part, ...changes } : part) },
});
const ident = { offset: [0, 0, 0], orientation: [1, 0, 0, 0] } as const;

function deep(count: number, nesting: boolean): VehicleDesign {
  const parts = Array.from({ length: count }, (_, index): VehiclePart => ({
    id: "part-" + index, parentId: index === 0 ? null : "part-" + (nesting ? index - 1 : 0),
    slotId: index === 0 ? null : "slot-" + index, kind: "group", name: "Part " + index,
    order: index, visible: true, pose: ident,
  }));
  const slots = parts.slice(1).map(part => ({ id: part.slotId!, ownerId: part.parentId!, accepts: ["group"] as const, pose: ident }));
  return { ...fixture(), visual: { parts, slots, assets: [] } };
}

describe("vehicle v1 boundary", () => {
  it("round-trips source, license, order, metadata and references without changing or aliasing the source", () => {
    const example = fixture();
    const source: VehicleDesign = { ...example, name: '例 {A} "B"', visualRevision: 3,
      physicsProfileRef: { profileId: "lab", modelId: "education.particle", modelVersion: 1 },
      reuseHistoryId: "history" };
    const json = success(encodeVehicle(source));
    const restored = success(decodeVehicle(json));
    expect(restored).toEqual(source);
    expect(restored).not.toBe(source);
    expect(Object.isFrozen(restored.visual.parts[0]!.pose.orientation)).toBe(true);
    expect(Object.isFrozen(source)).toBe(false);
    expect(success(encodeVehicle(restored))).toBe(json);
  });

  it.each([
    ["invalidJson", "{"], ["version", '{"version":7,"designId":"a","name":"x","identifier":"","visualRevision":1,"source":"x","license":"x","visual":{}}'],
    ["duplicate", JSON.stringify(fixture()).replace('"version":1', '"version":1,"vers\\u0069on":1')],
  ] as const)("rejects %s on the JSON boundary", (code, input) => {
    expect(decodeVehicle(input)).toMatchObject({ ok: false, issue: { code } });
  });

  it.each([
    ["shape", (value: VehicleDesign) => ({ ...value, thrust: 0 })],
    ["shape", (value: VehicleDesign) => ({ ...value, identifier: undefined })],
    ["identifier", (value: VehicleDesign) => ({ ...value, designId: "two ids" })],
    ["shape", (value: VehicleDesign) => ({ ...value, name: "x\u202E" })],
    ["numeric", (value: VehicleDesign) => ({ ...value, visualRevision: 0 })],
    ["numeric", (value: VehicleDesign) => setPart(value, 1, { pose: { ...ident, offset: [Infinity, 0, 0] } })],
    ["numeric", (value: VehicleDesign) => setPart(value, 1, { pose: { ...ident, orientation: [0, 0, 0, 0] } })],
    ["duplicate", (value: VehicleDesign) => setPart(value, 2, { id: "body" })],
    ["root", (value: VehicleDesign) => setPart(value, 2, { parentId: null, slotId: null })],
    ["parent", (value: VehicleDesign) => setPart(value, 2, { parentId: "not-found" })],
    ["slot", (value: VehicleDesign) => setPart(value, 2, { slotId: "not-found" })],
    ["slot", (value: VehicleDesign) => setPart(value, 2, { slotId: "mount-left" })],
    ["duplicate", (value: VehicleDesign) => setPart(value, 4, { slotId: "mount-left" })],
    ["asset", (value: VehicleDesign) => setPart(value, 1, { appearance: { ...value.visual.parts[1]!.appearance!, logoId: "missing" } })],
    ["asset", (value: VehicleDesign) => ({ ...value, visual: { ...value.visual, assets: [
      { id: "logo", catalogKey: "https://example.com/a", kind: "logo" },
    ] } })],
  ] satisfies readonly (readonly [VehicleErrorCode, (value: VehicleDesign) => unknown])[])(
    "rejects invalid object fields as %s", (code, change) => {
      expect(encodeVehicle(change(fixture()))).toMatchObject({ ok: false, issue: { code, path: expect.any(String) } });
    },
  );

  it("rejects a circular component even if all its slot references exist", () => {
    const value = fixture();
    const cyclic = setPart(value, 1, { parentId: "cap", slotId: "loop" });
    const input = { ...cyclic, visual: { ...cyclic.visual, slots: [...cyclic.visual.slots,
      { id: "loop", ownerId: "cap", accepts: ["body"], pose: ident }] } };
    expect(encodeVehicle(input)).toMatchObject({ ok: false, issue: { code: "cycle" } });
  });

  it("enforces depth, component count, label length and decoded UTF-8 wire size", () => {
    expect(encodeVehicle(deep(vehicleLimits.nodes, false)).ok).toBe(true);
    expect(encodeVehicle(deep(vehicleLimits.nodes + 1, false))).toMatchObject({ ok: false, issue: { code: "limit" } });
    expect(encodeVehicle(deep(vehicleLimits.depth, true)).ok).toBe(true);
    expect(encodeVehicle(deep(vehicleLimits.depth + 1, true))).toMatchObject({ ok: false, issue: { code: "limit" } });
    expect(encodeVehicle({ ...fixture(), name: "a".repeat(vehicleLimits.name + 1) })).toMatchObject({ ok: false, issue: { code: "limit" } });
    const many = deep(vehicleLimits.nodes, false);
    const oversized = { ...many, visual: { ...many.visual, parts: many.visual.parts.map(part => ({ ...part, note: "字".repeat(200) })) } };
    expect(JSON.stringify(oversized).length).toBeLessThan(vehicleLimits.bytes);
    expect(encodeVehicle(oversized)).toMatchObject({ ok: false, issue: { code: "limit" } });
    expect(decodeVehicle(JSON.stringify(oversized))).toMatchObject({ ok: false, issue: { code: "limit" } });
  });
});

describe("assembly scene and record isolation", () => {
  it("retains part IDs and composes attachments, orientation, order, and visibility", () => {
    const source = success(decodeVehicle(success(encodeVehicle(fixture()))));
    const root = { ...ident, orientation: [Math.SQRT1_2, 0, Math.SQRT1_2, 0] as const };
    const revised = success(reviseVehicle(source, { visual: {
      ...source.visual, parts: setPart(setPart(source, 0, { pose: root }), 5, { visible: false }).visual.parts.toReversed(),
    } }));
    const scene = buildAssemblyScene(revised);
    expect(scene.parts.map(part => part.id)).toEqual(["root", "body", "cap", "fin-left", "fin-right", "lower-group", "lower-body"]);
    expect(scene.parts.find(part => part.id === "cap")!.position).toEqual([expect.closeTo(1.75, 9), 0, expect.closeTo(0, 9)]);
    expect(scene.parts.find(part => part.id === "lower-body")).toMatchObject({ visible: false, ancestors: ["root", "lower-group"] });
    expect(buildAssemblyScene(source).parts.find(part => part.id === "lower-body")?.visible).toBe(true);
  });

  it("creates independent revisions and clones with independent design IDs while preserving historical science", () => {
    const source = { ...fixture(), reuseHistoryId: "history", physicsProfileRef: { profileId: "demo", modelId: "education.particle", modelVersion: 1 } };
    const approved: Accepted = { verification: "LIMITED", warnings: ["LIMITED_SCOPE"],
      snapshot: { version: 1, profile: "constant-force", modelId: "education.particle", modelVersion: 1,
        fields: [{ fieldId: "mass", value: 2, unit: "kg" }] } };
    const outcome: Terminal = { state: "COMPLETED", last: null, error: null, forced: false };
    const record = captureExperiment(source, { profileId: "demo", approved }, outcome);
    const renamed = success(reviseVehicle(source, { name: "New name" }));
    const copied = success(cloneVehicle(renamed, "Copy of " + source.name));
    expect(renamed).toMatchObject({ designId: source.designId, visualRevision: 2, physicsProfileRef: source.physicsProfileRef });
    expect(copied.designId).not.toBe(source.designId);
    expect(copied.visualRevision).toBe(1);
    expect(copied.reuseHistoryId).toBeUndefined();
    expect(copied.visual.parts.map(part => part.id)).toEqual(source.visual.parts.map(part => part.id));
    expect(record).toEqual({ vehicle: { designId: source.designId, visualRevision: 1 }, input: approved.snapshot, outcome });
    expect(record.input).not.toBe(approved.snapshot);
    expect(Object.isFrozen(record.input.fields[0])).toBe(true);
    expect(Object.isFrozen(outcome)).toBe(false);
    expect(new Set([vehicleId("part"), vehicleId("part"), vehicleId("slot")]).size).toBe(3);
    expect(reviseVehicle({ ...source, visualRevision: vehicleLimits.revision }, { name: "Overflow" }))
      .toMatchObject({ ok: false, issue: { code: "numeric", path: "visualRevision" } });
  });
});
