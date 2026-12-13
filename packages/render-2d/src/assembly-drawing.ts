import { vehicleViewLimits } from "@rocket-laboratory/contracts/vehicle-view";
import type { DisplayPart, VehiclePresentation } from "@rocket-laboratory/contracts/vehicle-view";
import type { Layer, View } from "@rocket-laboratory/contracts/render";
import { project } from "./projection";
import type { Camera, Point, Size } from "./projection";

export interface AssemblyLabels {
  readonly part: (id: string, name: string) => string;
  readonly scale: (units: number) => string;
}

interface ProjectedPart {
  readonly item: DisplayPart;
  readonly points: readonly Point[];
  readonly hull: readonly Point[];
  readonly outline: Path2D;
  readonly fill: Path2D;
  readonly wire?: Path2D;
  readonly center: Point;
  readonly bounds: { left: number; right: number; top: number; bottom: number };
}

export interface ProjectedAssembly {
  readonly shapes: readonly ProjectedPart[];
  readonly centers: ReadonlyMap<string, Point>;
  readonly sectionX: number;
}

export interface AssemblyDisplay {
  readonly view: VehiclePresentation;
  readonly projected: ProjectedAssembly;
  readonly selected: string | null;
  readonly selectedParts?: ReadonlySet<string>;
  readonly gridStep?: number;
  readonly labels: AssemblyLabels | null;
  readonly logos?: ReadonlyMap<string, CanvasImageSource>;
}

const depthAxis: Record<View, 0 | 1 | 2> = { side: 1, front: 0, top: 2 };

function silhouette(points: readonly Point[]): Point[] {
  const ordered = points.toSorted((a, b) => a.x - b.x || a.y - b.y);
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
  return [...edge(ordered), ...edge(ordered.toReversed())];
}

function trace(path: Path2D, points: readonly Point[]) {
  path.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length; i++) path.lineTo(points[i]!.x, points[i]!.y);
  path.closePath();
}

function facePath(points: readonly Point[], faces: readonly (readonly number[])[]) {
  const path = new Path2D();
  for (const face of faces) {
    const polygon = face.map(index => points[index]!);
    const area = polygon.reduce((sum, point, index) => {
      const next = polygon[(index + 1) % polygon.length]!;
      return sum + point.x * next.y - point.y * next.x;
    }, 0);
    if (area !== 0) trace(path, area > 0 ? polygon : polygon.reverse());
  }
  return path;
}

function wirePath(points: readonly Point[], faces: readonly (readonly number[])[]) {
  const path = new Path2D();
  const edges = new Set<number>();
  for (const face of faces) {
    for (let i = 0; i < face.length; i++) {
      const a = face[i]!;
      const b = face[(i + 1) % face.length]!;
      const key = Math.min(a, b) * points.length + Math.max(a, b);
      if (edges.has(key)) continue;
      edges.add(key);
      path.moveTo(points[a]!.x, points[a]!.y);
      path.lineTo(points[b]!.x, points[b]!.y);
      if (edges.size === vehicleViewLimits.edgesPerPart) return path;
    }
  }
  return path;
}

export function projectAssembly(display: VehiclePresentation, view: View, size: Size, camera: Camera): ProjectedAssembly {
  const axis = depthAxis[view];
  const direction = view === "side" ? -1 : 1;
  const depth = (part: DisplayPart) => part.source.position[axis] + part.offset[axis];
  const centers = new Map<string, Point>();
  const shapes: ProjectedPart[] = [];
  let cutLeft = Infinity;
  let cutRight = -Infinity;
  for (const item of display.parts.toSorted((a, b) => direction * (depth(a) - depth(b)))) {
    const part = item.source;
    const [dx, dy, dz] = item.offset;
    const center = project([part.position[0] + dx, part.position[1] + dy, part.position[2] + dz], view, size, camera);
    if (!center) continue;
    centers.set(part.id, center);
    if (!part.appearance) continue;
    const points = part.appearance.vertices.map(([x, y, z]) => project([x + dx, y + dy, z + dz], view, size, camera)!);
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    for (const { x, y } of points) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    if (item.affected && display.settings.mode === "cutaway") {
      cutLeft = Math.min(cutLeft, left);
      cutRight = Math.max(cutRight, right);
    }
    const hull = silhouette(points);
    if (hull.length < 3) continue;
    const outline = new Path2D();
    trace(outline, hull);
    const faces = part.appearance.faces;
    const wire = display.settings.mode === "wireframe" && item.affected;
    const fill = faces && !wire ? facePath(points, faces) : outline;
    shapes.push({ item, points, hull, outline, fill, center, bounds: { left, right, top, bottom },
      ...(wire && { wire: faces ? wirePath(points, faces) : outline }) });
  }
  const sectionX = Number.isFinite(cutLeft) ? cutLeft + (cutRight - cutLeft) * display.settings.section / 100 : 0;
  return { shapes, centers, sectionX };
}

function contains(outline: readonly Point[], target: Point) {
  let inside = false;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!;
    const b = outline[(i + 1) % outline.length]!;
    if ((a.y > target.y) !== (b.y > target.y) &&
      target.x < (b.x - a.x) * (target.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function pickAssembly(projected: ProjectedAssembly, target: Point) {
  for (let i = projected.shapes.length - 1; i >= 0; i--) {
    const { item, points, hull } = projected.shapes[i]!;
    const faces = item.source.appearance?.faces;
    if (faces ? faces.some(face => contains(face.map(index => points[index]!), target)) : contains(hull, target)) return item.source.id;
  }
  return null;
}

function drawSurface(ctx: CanvasRenderingContext2D, shape: ProjectedPart, logos?: AssemblyDisplay["logos"]) {
  const appearance = shape.item.source.appearance!;
  const { left, right } = shape.bounds;
  ctx.fillStyle = appearance.color;
  if (appearance.surface === "metal" || appearance.surface === "ceramic" || appearance.surface === "reflective") {
    const sheen = ctx.createLinearGradient(left, 0, right, 0);
    sheen.addColorStop(0, appearance.color);
    sheen.addColorStop(0.45, { metal: "#B9C4CF", ceramic: "#F5E8D6", reflective: "#F3F6FC" }[appearance.surface]);
    sheen.addColorStop(1, appearance.color);
    ctx.fillStyle = sheen;
  }
  ctx.fill(shape.fill);
  ctx.strokeStyle = appearance.surface === "gloss" ? "#F3F6FC" : appearance.faces ? "#91A8C078" : "#283B53";
  ctx.stroke(shape.outline);
  if (appearance.logoId) {
    const { x, y } = shape.center;
    const image = logos?.get(appearance.logoId);
    if (image instanceof ImageBitmap && image.width > 0) {
      const side = Math.max(4, Math.min(40, (shape.bounds.right - shape.bounds.left) * 0.6,
        (shape.bounds.bottom - shape.bounds.top) * 0.6));
      const scale = side / Math.max(image.width, image.height);
      const width = image.width * scale, height = image.height * scale;
      ctx.save();
      ctx.clip(shape.outline);
      ctx.drawImage(image, x - width / 2, y - height / 2, width, height);
      ctx.restore();
      return;
    }
    ctx.fillStyle = "#182234";
    ctx.fillRect(x - 4, y - 4, 8, 8);
    ctx.strokeStyle = "#F3F6FC";
    ctx.strokeRect(x - 4, y - 4, 8, 8);
  }
}

function drawGuides(ctx: CanvasRenderingContext2D, display: AssemblyDisplay, accent: string) {
  const { mode, connections, spread } = display.view.settings;
  if (!connections || (mode !== "exploded" && mode !== "cutaway") || (mode === "exploded" && spread === 0)) return;
  const { centers } = display.projected;
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  for (const item of display.view.parts) {
    if (!item.affected || item.source.parentId === null) continue;
    const a = centers.get(item.source.id);
    const b = centers.get(item.source.parentId);
    if (!a || !b) continue;
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawAssembly(ctx: CanvasRenderingContext2D, display: AssemblyDisplay, size: Size, pan: Point, accent: string,
  text: (label: string, x: number, y: number, maxWidth: number) => void, visible: (layer: Layer) => boolean,
  placement?: (part: DisplayPart["source"]) => Point | null) {
  const { selected, selectedParts, labels } = display;
  const { mode, opacity } = display.view.settings;
  const { shapes, sectionX } = display.projected;
  const selectedPaths: Path2D[] = [];
  const showSelection = (selectedParts ? selectedParts.size > 0 : selected !== null) && visible("selection");
  const selectionBounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  const onScreen = ({ bounds }: ProjectedPart, offset: Point) => bounds.right + pan.x + offset.x >= 0
    && bounds.left + pan.x + offset.x <= size.width && bounds.bottom + pan.y + offset.y >= 0
    && bounds.top + pan.y + offset.y <= size.height;
  const origin = { x: 0, y: 0 };
  const inView = placement ? shapes : shapes.filter(shape => onScreen(shape, origin));
  ctx.save();
  ctx.translate(pan.x, pan.y);
  for (const shape of inView) {
    const { item, outline, wire, bounds } = shape;
    const part = item.source;
    const offset = placement ? placement(part) : null;
    if (placement && (offset === null || !onScreen(shape, offset))) continue;
    const shifted = offset && (offset.x !== 0 || offset.y !== 0);
    if (shifted) {
      ctx.save();
      ctx.translate(offset.x, offset.y);
    }
    if (wire) {
      ctx.strokeStyle = accent;
      ctx.stroke(wire);
    } else if (mode === "cutaway" && item.affected) {
      if (sectionX > bounds.left) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(-pan.x, -pan.y, Math.max(0, sectionX + pan.x), size.height);
        ctx.clip();
        drawSurface(ctx, shape, display.logos);
        ctx.restore();
      }
      ctx.save();
      ctx.strokeStyle = accent;
      ctx.setLineDash([4, 4]);
      ctx.stroke(outline);
      ctx.restore();
    } else if (mode === "transparent" && item.affected) {
      ctx.globalAlpha = opacity / 100;
      drawSurface(ctx, shape, display.logos);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = accent;
      ctx.stroke(outline);
    } else {
      drawSurface(ctx, shape, display.logos);
    }
    if (shifted) ctx.restore();
    if (showSelection && (selectedParts
      ? selectedParts.has(part.id) || part.ancestors.some(id => selectedParts.has(id))
      : selected && (part.id === selected || part.ancestors.includes(selected)))) {
      if (!shifted) selectedPaths.push(outline);
      selectionBounds.left = Math.min(selectionBounds.left, bounds.left + (offset?.x ?? 0));
      selectionBounds.right = Math.max(selectionBounds.right, bounds.right + (offset?.x ?? 0));
      selectionBounds.top = Math.min(selectionBounds.top, bounds.top + (offset?.y ?? 0));
      selectionBounds.bottom = Math.max(selectionBounds.bottom, bounds.bottom + (offset?.y ?? 0));
    }
  }
  drawGuides(ctx, display, accent);
  if (mode === "cutaway" && sectionX + pan.x > 0 && sectionX + pan.x < size.width && inView.some(shape => shape.item.affected)) {
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.moveTo(sectionX, 28 - pan.y);
    ctx.lineTo(sectionX, size.height - 26 - pan.y);
    ctx.stroke();
    ctx.restore();
  }
  const hasSelection = Number.isFinite(selectionBounds.left);
  if (hasSelection) {
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.68;
    for (const path of selectedPaths) ctx.stroke(path);
    ctx.globalAlpha = 1;
    const { left, right, top, bottom } = selectionBounds;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(left - 4, top - 4, right - left + 8, bottom - top + 8);
    ctx.fillStyle = accent;
    for (const x of [left - 4, right + 4]) for (const y of [top - 4, bottom + 4]) ctx.fillRect(x - 2, y - 2, 4, 4);
    ctx.restore();
  }
  ctx.restore();
  if (hasSelection && visible("labels") && labels && size.width >= 140) {
    const part = display.view.parts.find(item => item.source.id === selected)?.source;
    if (part) text(labels.part(part.id, part.name), 12, 20, size.width - 54);
  }
  if (mode === "exploded" && labels && visible("labels") && size.width >= 200) {
    for (const { item, center } of inView.filter(shape => shape.item.affected).slice(0, vehicleViewLimits.labels)) {
      const x = center.x + pan.x;
      const y = center.y + pan.y;
      const maxWidth = size.width - x - 8;
      if (maxWidth > 20 && y >= 35 && y < size.height - 35) {
        text(labels.part(item.source.id, item.source.name), x + 6, y - 6, maxWidth);
      }
    }
  }
}
