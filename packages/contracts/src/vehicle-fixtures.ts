import type { PartKind, VehicleDesign, VehiclePart, VisualSlot, VisualVector } from "./vehicle";

export const vehicleExamples = ["single", "stack"] as const;
export type VehicleExample = typeof vehicleExamples[number];

const orientation = [1, 0, 0, 0] as const;
const origin = { offset: [0, 0, 0], orientation } as const;

function part(id: string, parentId: string | null, slotId: string | null, kind: PartKind, order: number,
  appearance?: VehiclePart["appearance"]): VehiclePart {
  return { id, parentId, slotId, kind, name: id, order, pose: origin, visible: true, ...(appearance ? { appearance } : {}) };
}

function slot(id: string, ownerId: string, accepts: PartKind, offset: VisualVector): VisualSlot {
  return { id, ownerId, accepts: [accepts], pose: { offset, orientation } };
}

export function vehicleFixture(example: VehicleExample): VehicleDesign {
  const body = { shape: "box", size: [1.8, 1.2, 2.5], surface: "matte", color: "#557BA5" } as const;
  const rootParts = [
    part("root", null, null, "group", 0),
    part("body", "root", "mount-body", "body", 0, body),
    part("cap", "body", "mount-cap", "cap", 0, { shape: "wedge", color: "#DAADB3", size: [1.7, 1.1, 1.1], surface: "matte" }),
    part("fin-left", "body", "mount-left", "fin", 1, { shape: "wedge", color: "#6EB49E", size: [0.7, 0.45, 0.8], surface: "gloss" }),
    part("fin-right", "body", "mount-right", "fin", 2, { shape: "wedge", color: "#6EB49E", size: [0.7, 0.45, 0.8], surface: "gloss" }),
  ];
  const mounts = [
    slot("mount-body", "root", "body", [0, 0, 0]),
    slot("mount-cap", "body", "cap", [0, 0, 1.75]),
    slot("mount-left", "body", "fin", [-1.16, 0, -0.7]),
    slot("mount-right", "body", "fin", [1.16, 0, -0.7]),
  ];
  if (example === "stack") {
    rootParts.push(part("lower-group", "root", "mount-group", "group", 1),
      part("lower-body", "lower-group", "mount-lower", "body", 0,
        { ...body, shape: "oval", color: "#A88ABA", size: [1.7, 1.2, 1.9] }));
    mounts.push(slot("mount-group", "root", "group", [0, 0, -2.1]),
      slot("mount-lower", "lower-group", "body", [0, 0, 0]));
  }
  return { version: 1, designId: "sample-" + example, name: example, identifier: "",
    visualRevision: 1, source: "Rocket Laboratory", license: "workspace-example",
    visual: { parts: rootParts, slots: mounts, assets: [] } };
}
