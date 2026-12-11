import type { VehicleDesign, VehiclePart, VehicleReference, VisualPose, VisualRotation, VisualVector } from "./vehicle";
import type { Surface } from "./component-shapes";
import { outlineMesh } from "./outline-mesh";

export interface AssemblyPart {
  readonly id: string;
  readonly parentId: string | null;
  readonly ancestors: readonly string[];
  readonly kind: VehiclePart["kind"];
  readonly name: string;
  readonly visible: boolean;
  readonly position: VisualVector;
  readonly appearance?: {
    readonly vertices: readonly VisualVector[];
    readonly faces?: readonly (readonly number[])[];
    readonly color: string;
    readonly surface: Surface;
    readonly logoId?: string;
  };
}

export interface AssemblyScene extends VehicleReference {
  readonly parts: readonly AssemblyPart[];
}

const identity: VisualPose = { offset: [0, 0, 0], orientation: [1, 0, 0, 0] };
const box: readonly VisualVector[] = [-0.5, 0.5].flatMap(x =>
  [-0.5, 0.5].flatMap(y => [-0.5, 0.5].map(z => [x, y, z] as const)));
const wedge: readonly VisualVector[] = [-0.5, 0.5].flatMap(y => [
  [-0.5, y, -0.5], [0.5, y, -0.5], [0, y, 0.5],
]);
const oval: readonly VisualVector[] = [-Math.PI / 4, 0, Math.PI / 4].flatMap(latitude =>
  Array.from({ length: 8 }, (_, index) => {
    const longitude = index * Math.PI / 4;
    const radius = 0.5 * Math.cos(latitude);
    return [radius * Math.cos(longitude), radius * Math.sin(longitude), 0.5 * Math.sin(latitude)] as const;
  })).concat([[0, 0, -0.5], [0, 0, 0.5]]);
const shapes = { box, wedge, oval };

function add(a: VisualVector, b: VisualVector): VisualVector {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function rotateVisual([vx, vy, vz]: VisualVector, [w, x, y, z]: VisualRotation): VisualVector {
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [vx + w * tx + y * tz - z * ty, vy + w * ty + z * tx - x * tz, vz + w * tz + x * ty - y * tx];
}

export function composeVisual(parent: VisualPose, local: VisualPose): VisualPose {
  const [a, b, c, d] = parent.orientation;
  const [w, x, y, z] = local.orientation;
  const ww = a * w - b * x - c * y - d * z;
  const xx = a * x + b * w + c * z - d * y;
  const yy = a * y - b * z + c * w + d * x;
  const zz = a * z + b * y - c * x + d * w;
  const norm = Math.hypot(ww, xx, yy, zz);
  return { offset: add(parent.offset, rotateVisual(local.offset, parent.orientation)),
    orientation: [ww / norm, xx / norm, yy / norm, zz / norm] };
}

// Consume a validated VehicleDesign. All geometry is computed in display units and read-only for the renderer.
export function buildAssemblyScene(design: VehicleDesign): AssemblyScene {
  const children = new Map<string | null, VehiclePart[]>();
  const slots = new Map(design.visual.slots.map(slot => [slot.id, slot]));
  for (const part of design.visual.parts) {
    let siblings = children.get(part.parentId);
    if (!siblings) children.set(part.parentId, siblings = []);
    siblings.push(part);
  }
  const parts: AssemblyPart[] = [];
  function visit(parentId: string | null, parentPose: VisualPose, ancestors: readonly string[], parentVisible: boolean) {
    for (const part of (children.get(parentId) ?? []).sort((a, b) => a.order - b.order)) {
      const anchor = part.slotId === null ? parentPose : composeVisual(parentPose, slots.get(part.slotId)!.pose);
      const pose = composeVisual(anchor, part.pose);
      const visible = parentVisible && part.visible;
      const item = { id: part.id, name: part.name, kind: part.kind, parentId, ancestors, visible, position: pose.offset };
      if (part.appearance) {
        const { shape, size: [x, y, z], color, surface, profile, logoId } = part.appearance;
        const mesh = profile ? outlineMesh(profile, [x, y, z])
          : { vertices: shapes[shape].map(([a, b, c]) => [a * x, b * y, c * z] as const) };
        const vertices = mesh.vertices.map(vertex => add(pose.offset, rotateVisual(vertex, pose.orientation)));
        parts.push({ ...item, appearance: { ...mesh, vertices, color, surface, ...(logoId ? { logoId } : {}) } });
      } else parts.push(item);
      visit(part.id, pose, [...ancestors, part.id], visible);
    }
  }
  visit(null, identity, [], true);
  return { designId: design.designId, visualRevision: design.visualRevision, parts };
}
