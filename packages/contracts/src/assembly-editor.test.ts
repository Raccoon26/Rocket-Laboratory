import { describe, expect, it } from "vitest";
import { assemblyHistoryLimits, assemblyHistorySize, axisRotation, branchIds, connectableSlots, defaultPlacement,
  editAssembly, emptyAssembly, recordAssembly, siblingOrder, startAssemblyHistory, travelAssembly, worldPlacementEdits } from "./assembly-editor";
import type { AssemblyEdit } from "./assembly-editor";
import { defaultAppearance } from "./component-shapes";
import { applyComponent, cloneVehicle, decodeVehicle, encodeVehicle, vehicleLimits } from "./vehicle";
import type { VehicleDesign, VehicleResult, VisualPose } from "./vehicle";
import { vehicleFixture } from "./vehicle-fixtures";
import { buildAssemblyScene } from "./vehicle-scene";

function ok<T>(result: VehicleResult<T>): T {
  if (!result.ok) throw new Error(result.issue.code + " " + result.issue.path);
  return result.value;
}

function sequentialIds() {
  let index = 0;
  return (type: "design" | "part" | "slot") => type + "-" + ++index;
}

function base() {
  const id = sequentialIds();
  const empty = ok(emptyAssembly("Blank model", id));
  return { id, empty, root: empty.visual.parts[0]!.id };
}

function addTo(design: VehicleDesign, parent: string, kind: "group" | "body" | "nozzle", id: ReturnType<typeof sequentialIds>) {
  const next = ok(editAssembly(design, { type: "add", parent, kind }, id));
  return { design: next.design, part: next.selection![0]! };
}

function largeDesign(count: number, complex = false, longNote = false): VehicleDesign {
  const fixture = vehicleFixture("catalog");
  const root = fixture.visual.parts[0]!;
  const sample = fixture.visual.parts.find(part => part.kind === (complex ? "nozzle" : "body"))!;
  const parts = Array.from({ length: count - 1 }, (_, index) => ({
    ...sample, id: "p" + index, name: "p" + index, slotId: "s" + index, order: index,
    ...(complex ? { appearance: { ...sample.appearance!,
      profile: { preset: "custom", mirrored: false, spread: 0.4, roundness: 0.65, widths: [0.3, 0.5, 0.91, 0.4, 0.6, 0.9] } } as const } : {}),
    ...(longNote ? { note: "돛".repeat(205) } : {}),
  }));
  return { ...fixture, visual: { parts: [root, ...parts], slots: parts.map(part => ({ id: part.slotId, ownerId: root.id,
    accepts: [part.kind], pose: defaultPlacement })), assets: [] } };
}

describe("visual assembly transactions", () => {
  it("creates independent valid roots, metadata and designs with preserved wire meaning", () => {
    const { empty, root, id } = base();
    expect(empty).toMatchObject({ version: 2, visualRevision: 1, visual: { parts: [{ id: root, parentId: null, kind: "group" }], slots: [] } });
    const changed = ok(editAssembly(empty, { type: "metadata", name: "My model", identifier: "D-4" }, id)).design;
    const cloned = ok(cloneVehicle(changed, "Copy"));
    expect(changed).toMatchObject({ name: "My model", identifier: "D-4", visualRevision: 2 });
    expect(cloned).toMatchObject({ name: "Copy", identifier: "D-4", visualRevision: 1 });
    expect(cloned.designId).not.toBe(changed.designId);
    expect(ok(decodeVehicle(ok(encodeVehicle(changed))))).toEqual(changed);

    const v1 = vehicleFixture("stack");
    const v1Edit = ok(editAssembly(v1, { type: "visibility", ids: ["lower-group"], visible: false })).design;
    expect(v1Edit.version).toBe(1);
    expect(v1Edit.visual.parts.find(part => part.id === "lower-body")!.visible).toBe(true);
    expect(buildAssemblyScene(v1Edit).parts.find(part => part.id === "lower-body")!.visible).toBe(false);
    const v2 = addTo(v1Edit, "root", "nozzle", id).design;
    expect(v2.version).toBe(2);
    expect(v2.visual.parts.slice(0, -1)).toEqual(v1Edit.visual.parts);
    expect(ok(decodeVehicle(ok(encodeVehicle(v2))))).toEqual(v2);
  });

  it("duplicates each selected branch once, remaps every owned slot and preserves the custom exterior", () => {
    const { root, empty, id } = base();
    const stage = addTo(empty, root, "group", id);
    const nozzle = addTo(stage.design, stage.part, "nozzle", id);
    const original = nozzle.design.visual.parts.find(part => part.id === nozzle.part)!;
    const appearance = { ...defaultAppearance("nozzle")!, color: "#abcdef", surface: "metal",
      profile: { preset: "custom", spread: 0.3, roundness: 0.7, mirrored: false, widths: [0.9, 0.3, 0.7] } } as const;
    const styled = ok(applyComponent(nozzle.design, nozzle.part, { ...original, appearance }));
    const named = ok(editAssembly(styled, { type: "rename", id: stage.part, name: "Display group" }, id)).design;
    const { design: copied, selection } = ok(editAssembly(named, { type: "duplicate", ids: [stage.part, nozzle.part] }, id));
    expect(selection).toHaveLength(1);
    expect(copied.visual.parts.length).toBe(named.visual.parts.length + 2);
    const child = copied.visual.parts.find(part => part.parentId === selection![0])!;
    expect(child.appearance).toEqual(appearance);
    expect(child.appearance).not.toBe(appearance);
    expect(child.id).not.toBe(nozzle.part);
    expect(copied.visual.parts.find(part => part.id === selection![0])!.name).toBe("Display group (2)");
    expect(copied.visual.slots.find(slot => slot.id === child.slotId)).toMatchObject({ ownerId: selection![0], accepts: ["nozzle"] });
    const removed = ok(editAssembly(copied, { type: "remove", ids: [...selection!, child.id] }, id)).design;
    expect(removed.visual.parts).toEqual(named.visual.parts);
    expect(removed.visual.slots.find(slot => slot.id === child.slotId)).toBeUndefined();
    expect(ok(encodeVehicle(removed))).toBeTypeOf("string");
  });

  it("maintains draw order, slot ownership, occupancy and world placement on detachment", () => {
    const { root, empty, id } = base();
    const stage1 = addTo(empty, root, "group", id);
    const stage2 = addTo(stage1.design, root, "group", id);
    const body = addTo(stage2.design, stage1.part, "body", id);
    const turn: VisualPose = { offset: [1, 0, -0.25], orientation: axisRotation(1, 80) };
    const rotated = ok(editAssembly(body.design, { type: "place", locations: new Map([[stage2.part, turn]]) }, id)).design;
    const before = buildAssemblyScene(rotated).parts.find(part => part.id === body.part)!.position;
    const detached = ok(editAssembly(rotated, { type: "parent", id: body.part, parent: root }, id)).design;
    const moved = ok(editAssembly(detached, { type: "parent", id: body.part, parent: stage2.part }, id)).design;
    const after = buildAssemblyScene(moved).parts.find(part => part.id === body.part)!.position;
    after.forEach((value, axis) => expect(value).toBeCloseTo(before[axis]!, 10));
    const custom = ok(editAssembly(moved, { type: "addSlot", owner: stage2.part, kind: "body", offset: [2, 0, 0] }, id)).design;
    const slot = connectableSlots(custom, body.part, stage2.part).at(-1)!;
    expect(connectableSlots(custom, body.part, stage1.part).some(item => item.id === slot.id)).toBe(false);
    const connected = ok(editAssembly(custom, { type: "parent", id: body.part, parent: stage2.part, slot: slot.id }, id)).design;
    expect(connected.visual.parts.find(part => part.id === body.part)).toMatchObject({ slotId: slot.id, pose: { offset: [0, 0, 0] } });
    expect(editAssembly(connected, { type: "removeSlot", id: slot.id }, id)).toMatchObject({ ok: false, issue: { code: "slot" } });
    const ordered = ok(editAssembly(connected, { type: "order", id: stage2.part, before: stage1.part }, id)).design;
    expect(siblingOrder(ordered.visual.parts, root).map(part => part.id)).toEqual([stage2.part, stage1.part]);
    expect(ok(editAssembly(ordered, { type: "order", id: stage2.part, before: stage1.part }, id)).design).toBe(ordered);
    expect([...branchIds(ordered.visual.parts, [stage2.part])]).toEqual([stage2.part, body.part]);
  });

  it("handles matching screen edits as one preview, transforms the children and mirrors branch positions", () => {
    const { root, empty, id } = base();
    const group = addTo(empty, root, "group", id);
    const body = addTo(group.design, group.part, "body", id);
    const positions = worldPlacementEdits(body.design, [group.part, body.part], () => [2, 0, 1]);
    expect([...positions.keys()]).toEqual([group.part]);
    const edit = { type: "place", locations: positions } as const;
    const preview = ok(editAssembly(body.design, edit, id, true)).design;
    expect(preview.visualRevision).toBe(body.design.visualRevision);
    const moved = ok(editAssembly(body.design, edit, id)).design;
    expect(moved.visualRevision).toBe(preview.visualRevision + 1);
    const copied = ok(editAssembly(moved, { type: "duplicate", ids: [group.part], reflect: true }, id));
    expect(buildAssemblyScene(copied.design).parts.find(part => part.id === copied.selection![0])!.position).toEqual([-2, 0, 1]);
  });

  it("preserves the valid design on cycle, foreign and occupied slots, ID collisions and invalid batch edits", () => {
    const v1 = vehicleFixture("stack");
    const before = ok(encodeVehicle(v1));
    const position = { ...defaultPlacement, offset: [0, 0, Infinity] } as const;
    const badRotation = { ...defaultPlacement, orientation: [1, 1, 0, 0] } as const;
    const rejects: [AssemblyEdit, string][] = [
      [{ type: "parent", id: "lower-group", parent: "lower-body" }, "cycle"],
      [{ type: "parent", id: "fin-left", parent: "lower-group", slot: "mount-right" }, "slot"],
      [{ type: "parent", id: "fin-left", parent: "body", slot: "mount-right" }, "slot"],
      [{ type: "place", locations: new Map([["cap", defaultPlacement], ["body", position]]) }, "numeric"],
      [{ type: "place", locations: new Map([["cap", badRotation]]) }, "numeric"],
      [{ type: "visibility", ids: ["body", "broken"], visible: false }, "identifier"],
      [{ type: "add", kind: "foreign" as "body", parent: "root" }, "shape"],
      [{ type: "remove", ids: ["root"] }, "root"],
      [{ type: "duplicate", ids: ["body"] }, "duplicate"],
    ];
    for (const [edit, code] of rejects) expect(editAssembly(v1, edit, () => "body")).toMatchObject({ ok: false, issue: { code } });
    expect(ok(encodeVehicle(v1))).toBe(before);
    const ceiling = { ...v1, visualRevision: vehicleLimits.revision };
    expect(editAssembly(ceiling, { type: "rename", name: "New", id: "body" })).toMatchObject({ ok: false, issue: { code: "numeric" } });
  });

  it("enforces node, slot, depth and byte limits before an edit can replace the document", () => {
    const max = largeDesign(128);
    expect(ok(encodeVehicle(max))).toBeTypeOf("string");
    expect(editAssembly(max, { type: "duplicate", ids: ["p0"] })).toMatchObject({ ok: false, issue: { code: "limit" } });
    const allSlots = { ...max, visual: { ...max.visual, slots: [...max.visual.slots,
      { id: "last", ownerId: "root", accepts: ["fin"] as const, pose: defaultPlacement }] } };
    expect(editAssembly(allSlots, { type: "addSlot", owner: "root", kind: "body", offset: [0, 0, 0] }))
      .toMatchObject({ ok: false, issue: { code: "limit" } });
    const { root, empty, id } = base();
    let design = empty, parent = root;
    for (let n = 1; n < vehicleLimits.depth; n++) ({ design, part: parent } = addTo(design, parent, "group", id));
    expect(editAssembly(design, { type: "add", parent, kind: "body" }, id)).toMatchObject({ ok: false, issue: { code: "limit" } });
    let large = largeDesign(2, true, true);
    for (let count = 3; count < 128; count++) {
      const next = largeDesign(count, true, true);
      if (!encodeVehicle(next).ok) break;
      large = next;
    }
    expect(large.visual.parts.length).toBeLessThan(128);
    const failed = editAssembly(large, { type: "duplicate", ids: ["p0", "p1"] }, id);
    expect(failed).toMatchObject({ ok: false, issue: { code: "limit", path: "$" } });
  });
});

describe("bounded assembly history", () => {
  it("restores v1 and v2 with new revisions, preserves references, and discards the obsolete redo branch", () => {
    const original = { ...vehicleFixture("single"), physicsProfileRef: { profileId: "physics-a", modelId: "circular-orbit", modelVersion: 1 },
      reuseHistoryId: "history-a" };
    const initial = startAssemblyHistory(original);
    const edit = { type: "add", kind: "nozzle", parent: "root" } as const;
    const newer = ok(editAssembly(original, edit)).design;
    const added = ok(recordAssembly(initial, newer));
    const undone = ok(travelAssembly(added, "undo"));
    expect(undone.present).toEqual({ ...original, visualRevision: 3 });
    const redone = ok(travelAssembly(undone, "redo"));
    expect(redone.present).toEqual({ ...newer, visualRevision: 4 });
    expect(original.visualRevision).toBe(1);
    expect(newer.visualRevision).toBe(2);
    expect(added.present.physicsProfileRef).toEqual(original.physicsProfileRef);
    const branch = ok(recordAssembly(undone, ok(editAssembly(undone.present, { type: "rename", id: "body", name: "New" })).design));
    expect(branch.future).toEqual([]);
    expect(ok(travelAssembly(branch, "redo"))).toBe(branch);
    expect(recordAssembly(initial, { ...newer, designId: "foreign" })).toMatchObject({ ok: false, issue: { code: "identifier" } });
    expect(recordAssembly(initial, { ...newer, visualRevision: 1 })).toMatchObject({ ok: false, issue: { code: "numeric" } });
  });

  it("bounds entry count and retained UTF-8 bytes while moving large revisions between stacks", () => {
    let simple = startAssemblyHistory(vehicleFixture("single"));
    let detailed = startAssemblyHistory(largeDesign(128, true));
    for (let i = 0; i < 35; i++) {
      const next = { type: "metadata", name: "Change " + i, identifier: "" } as const;
      simple = ok(recordAssembly(simple, ok(editAssembly(simple.present, next)).design));
      detailed = ok(recordAssembly(detailed, ok(editAssembly(detailed.present, next)).design));
    }
    expect(simple.past).toHaveLength(assemblyHistoryLimits.entries);
    expect(detailed.past.length).toBeLessThan(assemblyHistoryLimits.entries);
    for (const direction of ["undo", "undo", "redo", "redo"] as const) {
      detailed = ok(travelAssembly(detailed, direction));
      expect(assemblyHistorySize(detailed)).toBeLessThanOrEqual(assemblyHistoryLimits.bytes);
      expect(detailed.past.length + detailed.future.length).toBeLessThanOrEqual(assemblyHistoryLimits.entries);
    }
    expect(detailed.present.name).toBe("Change 34");
  });
});
