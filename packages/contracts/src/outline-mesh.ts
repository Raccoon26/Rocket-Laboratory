import { profileLimits } from "./component-shapes";
import type { DecorativeProfile } from "./component-shapes";
import type { VisualVector } from "./vehicle";

export interface OutlineMesh {
  readonly vertices: readonly VisualVector[];
  readonly faces: readonly (readonly number[])[];
}

// These are flat, closed display silhouettes for illustrated parts.
const exteriorWidths = {
  cone: [1.02, 0.79, 0.55],
  bell: [1.06, 0.92, 0.62, 0.62],
  spike: [0.32, 0.94, 0.69, 0.34],
} as const;

export function outlineMesh(profile: DecorativeProfile, size: VisualVector): OutlineMesh {
  const widths = profile.preset === "custom" ? profile.widths! : exteriorWidths[profile.preset];
  const intervals = (widths.length - 1) * profileLimits.subdivisions;
  const right: VisualVector[] = [];
  const left: VisualVector[] = [];
  const [width, depth, height] = size;
  for (let index = 0; index <= intervals; index++) {
    const progress = index / intervals;
    const segment = Math.min(widths.length - 2, Math.floor(index / profileLimits.subdivisions));
    const fraction = index / profileLimits.subdivisions - segment;
    const smooth = fraction * fraction * (3 - 2 * fraction);
    const blend = fraction + (smooth - fraction) * profile.roundness;
    const radius = widths[segment]! + (widths[segment + 1]! - widths[segment]!) * blend;
    const illustrated = Math.min(profileLimits.maxWidth, radius + profile.spread * (1 - progress) * 0.32);
    const x = illustrated * width / 2;
    const z = (progress - 0.5) * height;
    right.push([x, -depth / 2, z]);
    left.push([-x * (profile.mirrored ? 1 : 0.64), -depth / 2, z]);
  }
  const front = [...right, ...left.reverse()];
  const edge = front.length;
  const end = front.map(([x, , z]) => [x, depth / 2, z] as const);
  const faces = [front.map((_, i) => i), end.map((_, i) => edge + i).reverse()];
  for (let i = 0; i < edge; i++) {
    const next = (i + 1) % edge;
    faces.push([i, edge + i, edge + next, next]);
  }
  return { vertices: [...front, ...end], faces };
}
