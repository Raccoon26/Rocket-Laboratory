import type { Layer, RenderSettings, View } from "@rocket-laboratory/contracts/render";
import type { AssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";
import { project } from "./projection";
import type { Camera, Point, Size } from "./projection";

export interface AssemblyLabels {
  readonly part: (id: string, name: string) => string;
  readonly scale: (units: number) => string;
}

export interface AssemblyDisplay {
  readonly scene: AssemblyScene;
  readonly selected: string | null;
  readonly labels: AssemblyLabels | null;
}

const depthAxis: Record<View, 0 | 1 | 2> = { side: 1, front: 0, top: 2 };

function silhouette(points: Point[]): Point[] {
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  function edge(sorted: readonly Point[]) {
    const hull: Point[] = [];
    for (const point of sorted) {
      while (hull.length >= 2 && cross(hull.at(-2)!, hull.at(-1)!, point) <= 0) hull.pop();
      hull.push(point);
    }
    hull.pop();
    return hull;
  }
  return [...edge(points), ...edge(points.toReversed())];
}

export function drawAssembly(ctx: CanvasRenderingContext2D, display: AssemblyDisplay, size: Size,
  camera: Camera, settings: RenderSettings, accent: string, text: (label: string, x: number, y: number, maxWidth: number) => void,
  visible: (layer: Layer) => boolean) {
  const { scene, selected, labels } = display;
  const axis = depthAxis[settings.view];
  const direction = settings.view === "side" ? -1 : 1;
  const shapes = scene.parts.filter(part => part.visible && part.appearance)
    .sort((a, b) => direction * (a.position[axis] - b.position[axis]));
  const selectedPaths: Point[][] = [];
  for (const part of shapes) {
    const appearance = part.appearance!;
    const projected = appearance.vertices.flatMap(vertex => project(vertex, settings.view, size, camera) ?? []);
    if (!projected.length || projected.every(point => point.x < 0) || projected.every(point => point.x > size.width)
      || projected.every(point => point.y < 0) || projected.every(point => point.y > size.height)) continue;
    const path = silhouette(projected);
    if (path.length < 3) continue;
    trace(ctx, path);
    ctx.fillStyle = appearance.color;
    ctx.fill();
    ctx.strokeStyle = appearance.surface === "gloss" ? "#F3F6FC" : "#283B53";
    ctx.stroke();
    if (selected && (part.id === selected || part.ancestors.includes(selected))) selectedPaths.push(path);
  }
  if (visible("selection") && selectedPaths.length) {
    ctx.save();
    ctx.lineWidth = 3;
    ctx.strokeStyle = accent;
    ctx.setLineDash([7, 3]);
    for (const path of selectedPaths) { trace(ctx, path); ctx.stroke(); }
    ctx.restore();
    if (visible("labels") && labels && size.width >= 140) {
      const part = scene.parts.find(item => item.id === selected);
      if (part) text(labels.part(part.id, part.name), 12, 20, size.width - 54);
    }
  }
}

function trace(ctx: CanvasRenderingContext2D, path: readonly Point[]) {
  ctx.beginPath();
  ctx.moveTo(path[0]!.x, path[0]!.y);
  for (const point of path.slice(1)) ctx.lineTo(point.x, point.y);
  ctx.closePath();
}
