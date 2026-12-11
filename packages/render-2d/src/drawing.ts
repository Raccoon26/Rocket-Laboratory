import type { Layer, RenderSettings, Vector3 } from "@rocket-laboratory/contracts/render";
import type { FrameDefinition } from "@rocket-laboratory/contracts/science";
import { gridPositions, project, qualities, scale, scaleLabel, viewAxes } from "./projection";
import type { Camera, Point, Size } from "./projection";
import type { SnapshotConsumer } from "./scene";
import { drawAssembly } from "./assembly-drawing";
import type { AssemblyDisplay } from "./assembly-drawing";
import { drawLaunch, drawSpaceportSky } from "./launch-drawing";
import type { SpaceportDrawing } from "./launch-drawing";
import type { LaunchDisplay } from "@rocket-laboratory/contracts/launch";

const palettes = {
  dark: { background: "#111827", grid: "#2E3D54", text: "#F3F6FC", axis: "#B7C5D9", primary: "#8CC4FF", secondary: "#74DAB3" },
  light: { background: "#F2F4F7", grid: "#CBD4E0", text: "#182234", axis: "#45556C", primary: "#13579B", secondary: "#0E6247" },
};
const positiveAxes = ["x", "y", "z"] as const;

function axisName(frame: FrameDefinition | null, index: 0 | 1 | 2): string {
  const axis = frame?.axes[index] ?? positiveAxes[index];
  return axis.startsWith("-") ? "−" + axis[1]!.toUpperCase() : "+" + axis.toUpperCase();
}

export interface DisplayLabels {
  readonly body: (index: number, count: number) => string;
  readonly time: (seconds: number) => string;
}

export function drawScene(ctx: CanvasRenderingContext2D, size: Size, camera: Camera, settings: RenderSettings,
  scene: SnapshotConsumer, selected: string | null, labels: DisplayLabels | null, assembly: AssemblyDisplay | null,
  launch?: { readonly display: LaunchDisplay; readonly anchor: Point; readonly site?: SpaceportDrawing }): void {
  const { view, theme, quality, hiddenLayers } = settings;
  const { width, height } = size;
  const colors = palettes[theme];
  const visible = (layer: Layer) => !hiddenLayers.includes(layer);
  const origin = project([0, 0, 0], view, size, camera)!;
  const viewportPoint = (point: Point | null) => point && point.x >= 10 && point.x <= width - 10
    && point.y >= 10 && point.y <= height - 10;
  const projectBody = (position: Vector3) => project(position, view, size, camera);

  function line(x: number, y: number, endX: number, endY: number, color: string) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
  }
  function text(label: string, x: number, y: number, maxWidth: number) {
    if (maxWidth <= 0 || ctx.measureText(label).width > maxWidth) return;
    ctx.fillStyle = colors.text;
    ctx.fillText(label, x, y);
  }
  ctx.font = "14px system-ui";
  ctx.lineWidth = 1;
  ctx.clearRect(0, 0, width, height);
  if (launch && assembly) {
    drawLaunch(ctx, size, camera, settings, assembly, launch.display, launch.anchor, text, visible, launch.site);
    return;
  }
  if (visible("background")) {
    if (settings.environment) drawSpaceportSky(ctx, size, settings.environment);
    else {
      ctx.fillStyle = colors.background;
      ctx.fillRect(0, 0, width, height);
    }
  }
  if (visible("grid")) {
    const spacing = assembly?.gridStep ? assembly.gridStep * camera.zoom : 0;
    const minimum = Math.max(12, Math.max(width, height) / 95);
    const step = spacing > 0 ? spacing * Math.max(1, Math.ceil(minimum / spacing))
      : scale(camera.zoom, qualities[quality].grid, true).pixels;
    ctx.strokeStyle = colors.grid;
    ctx.beginPath();
    for (const x of gridPositions(origin.x, step, width)) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
    for (const y of gridPositions(origin.y, step, height)) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
    ctx.stroke();
  }
  if (visible("environment") && viewportPoint(origin)) {
    ctx.strokeStyle = colors.axis;
    ctx.strokeRect(origin.x - 3, origin.y - 3, 6, 6);
  }

  const bodies = visible("objects") && !assembly ? scene.latest?.bodies.flatMap((body, index) => {
    const point = projectBody(body.position);
    return point && viewportPoint(point) ? [{ ...body, point, index }] : [];
  }) ?? [] : [];
  for (const { point, index, orientation } of bodies.toReversed()) {
    ctx.fillStyle = index === 0 ? colors.primary : colors.secondary;
    ctx.beginPath();
    if (index === 0) ctx.arc(point.x, point.y, 5, 0, Math.PI * 2);
    else ctx.rect(point.x - 4, point.y - 4, 8, 8);
    ctx.fill();
    if (orientation) {
      const [w, x, y, z] = orientation;
      const direction: Vector3 = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)];
      const [u, v] = viewAxes[view];
      line(point.x, point.y, point.x + 22 * direction[u], point.y - 22 * direction[v], colors.primary);
    }
  }

  if (visible("axes")) {
    const [u, v] = viewAxes[view];
    if (origin.y >= 0 && origin.y <= height) {
      line(0, origin.y, width, origin.y, colors.axis);
      text(axisName(scene.frame, u), width - 37, Math.max(18, origin.y - 5), 34);
    }
    if (origin.x >= 0 && origin.x <= width) {
      line(origin.x, 0, origin.x, height, colors.axis);
      text(axisName(scene.frame, v), Math.min(width - 37, origin.x + 6), 18, 34);
    }
  }

  if (assembly && visible("objects")) drawAssembly(ctx, assembly, size, camera, colors.primary, text, visible);

  if (visible("scale") && width >= 115 && height >= 65) {
    const bar = scale(camera.zoom, Math.min(100, width / 3), false);
    const x = 14;
    const y = height - 15;
    ctx.fillStyle = colors.background;
    ctx.fillRect(8, y - 27, 102, 36);
    line(x, y, x + bar.pixels, y, colors.axis);
    line(x, y - 3, x, y + 3, colors.axis);
    line(x + bar.pixels, y - 3, x + bar.pixels, y + 3, colors.axis);
    const label = assembly
      ? assembly.labels?.scale(bar.metres) ?? Number(bar.metres.toPrecision(3)) + " u"
      : scaleLabel(bar.metres);
    text(label, x, y - 7, width - x - 8);
  }

  if (visible("labels")) {
    const occupied: { x: number; y: number; width: number }[] = [];
    for (const { point, id, index } of bodies.slice(0, quality === "low" ? 1 : 8)) {
      const label = labels?.body(index, scene.latest?.bodies.length ?? 0) ?? id;
      const labelWidth = ctx.measureText(label).width;
      const x = Math.max(4, Math.min(point.x + 13, width - labelWidth - 6));
      const y = Math.max(36, point.y - 10);
      if (y > height - 53 || occupied.some(box =>
        Math.abs(y - box.y) < 16 && x < box.x + box.width + 4 && box.x < x + labelWidth + 4)) continue;
      text(label, x, y, width - x - 4);
      occupied.push({ x, y, width: labelWidth });
    }
  }
  if (visible("selection")) {
    const body = bodies.find(body => body.id === selected);
    if (body) {
      ctx.beginPath();
      ctx.strokeStyle = colors.primary;
      ctx.arc(body.point.x, body.point.y, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (!assembly && visible("diagnostics") && scene.latest && height >= 65) {
    const time = scene.latest.time.seconds;
    text(labels?.time(time) ?? Number(time.toPrecision(6)) + " s", 12, 20, width / 2);
  }
}
