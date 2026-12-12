import { launchEffectBudget } from "@rocket-laboratory/contracts/launch";
import type { LaunchDisplay } from "@rocket-laboratory/contracts/launch";
import type { RecoveryDisplay } from "@rocket-laboratory/contracts/recovery";
import type { Layer, RenderSettings } from "@rocket-laboratory/contracts/render";
import { drawAssembly } from "./assembly-drawing";
import type { AssemblyDisplay } from "./assembly-drawing";
import type { SpaceportDrawing } from "./launch-drawing";
import type { Camera, Point, Size } from "./projection";

const origin = { x: 0, y: 0 };
const colors = {
  dark: { sky: "#263b55", haze: "#7193a8", land: "#394b44", water: "#244f68", accent: "#d1eafa" },
  light: { sky: "#5680a5", haze: "#c8dfea", land: "#6b876e", water: "#4084a0", accent: "#204563" },
};

export function recoveryOffset(size: Size, recovery: RecoveryDisplay, reduce: boolean): Point {
  const { scenario, descent, transport } = recovery;
  const distance = 1 - descent;
  const motion = reduce ? (transport > 0 ? 1 : 0) : transport;
  const x = scenario === "transport" ? size.width * motion * 0.27 : scenario === "runway" ? -size.width * distance * 0.28
    : scenario === "tower-capture" ? -size.width * distance * 0.14 : 0;
  const y = scenario === "reentry" ? -size.height * 0.17 : -size.height * distance * (scenario === "runway" ? 0.17 : 0.33);
  return { x, y };
}

export function drawRecovery(ctx: CanvasRenderingContext2D, size: Size, camera: Camera, settings: RenderSettings,
  assembly: AssemblyDisplay, display: LaunchDisplay, recovery: RecoveryDisplay, anchor: Point,
  label: (value: string, x: number, y: number, maxWidth: number) => void, visible: (layer: Layer) => boolean, site?: SpaceportDrawing) {
  const { scenario, reentry, contact } = recovery;
  const palette = colors[settings.theme];
  const sea = scenario === "deck" || scenario === "splash" || scenario === "transport";
  const air = reentry || scenario === "reentry";
  const transport = scenario === "transport";
  const runway = scenario === "runway";
  const tower = scenario === "tower-capture";
  const chute = scenario === "parachute-return";
  const reduce = display.effects === "reduced";
  const budget = launchEffectBudget(settings.quality, display.effects);
  const { width, height } = size;
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, air ? "#24263f" : palette.sky);
  sky.addColorStop(1, air ? "#a87079" : palette.haze);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  const ground = Math.max(0, Math.min(height, anchor.y + (tower ? height * 0.16 : 0)));
  if (!air) {
    ctx.fillStyle = sea ? palette.water : palette.land;
    ctx.fillRect(0, ground, width, height - ground);
  }
  const scale = Math.min(width, height);
  const { x: across, y: down } = recoveryOffset(size, recovery, reduce);
  const point = { x: anchor.x + across, y: anchor.y + down };
  const gear = reduce && recovery.gear > 0 ? 1 : recovery.gear;

  if (!air && site) {
    const targetId = recovery.capture?.facility?.id;
    const pan = transport ? { x: site.pan.x + across, y: site.pan.y } : site.pan;
    drawAssembly(ctx, site.assembly, size, pan, palette.accent, label, visible,
      transport ? part => part.id === targetId ? origin : null : undefined);
  }
  if (budget && (reentry || sea)) {
    drawDecorations(ctx, size, point, ground, budget, reentry, scenario === "splash" && contact, reduce ? 0 : display.moment.sceneMs);
  }
  const pan = { x: camera.x + across, y: camera.y + down };
  const attached = { x: 0, y: -scale * gear * 0.13 };
  const shiftedGear = { x: -scale * gear * 0.025, y: 0 };
  const hook = { x: scale * gear * 0.03, y: -scale * gear * 0.05 };
  drawAssembly(ctx, assembly, size, pan, palette.accent, label, visible, part => {
    if (part.kind === "parachute" && chute) return gear > 0 ? attached : null;
    if (part.kind === "drag-device" && (chute || sea)) return gear > 0 ? shiftedGear : null;
    if ((part.kind === "landing-leg" || part.kind === "landing-gear" || part.kind === "float") && !air && !transport) {
      return gear > 0 ? shiftedGear : null;
    }
    if (part.kind === "recovery-hook" && tower) return gear > 0 ? hook : null;
    if ((part.kind === "grid-fin" && !runway && !air) || (part.kind === "wing" && runway)) return shiftedGear;
    return origin;
  });

  if (chute && gear > 0) {
    ctx.strokeStyle = palette.accent;
    const deployed = assembly.projected.shapes.find(shape => shape.item.source.kind === "parachute");
    const canopy = deployed ? { x: deployed.center.x + pan.x + attached.x, y: deployed.center.y + pan.y + attached.y }
      : { x: point.x, y: point.y - scale * (0.13 + gear * 0.2) };
    const span = scale * gear * 0.1;
    ctx.beginPath();
    ctx.moveTo(canopy.x - span, canopy.y);
    ctx.lineTo(point.x, point.y - scale * 0.13);
    ctx.lineTo(canopy.x + span, canopy.y);
    ctx.stroke();
    if (!deployed) {
      ctx.fillStyle = "#e7a777";
      ctx.beginPath();
      ctx.ellipse(canopy.x, canopy.y, span, Math.max(1, span * 0.45), 0, Math.PI, 2 * Math.PI);
      ctx.fill();
    }
  }
  if (gear > 0 && !chute && !recovery.capture?.equipmentId) {
    ctx.fillStyle = palette.accent;
    const width = Math.max(3, scale * 0.035 * gear);
    ctx.fillRect(point.x - width, point.y - 4, width * 2, 4);
  }
}

function drawDecorations(ctx: CanvasRenderingContext2D, size: Size, point: Point, ground: number, budget: number,
  reentry: boolean, splash: boolean, sceneMs: number) {
  ctx.save();
  ctx.fillStyle = reentry ? "#ffb184" : "#c0e2ef";
  ctx.globalAlpha = 0.42;
  for (let index = 0; index < budget; index++) {
    const age = (index / budget + sceneMs / 1300) % 1;
    const spread = (index % 7 - 3) * (7 + age * 8);
    if (reentry) ctx.fillRect(point.x + spread, point.y + age * 38, 4, 2);
    else if (splash) ctx.fillRect(point.x + spread, ground - age * 18, 5, 2);
    else ctx.fillRect((index * 113 + sceneMs * 0.02) % size.width, ground + age * (size.height - ground), 10, 1);
  }
  ctx.restore();
}
