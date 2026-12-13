import { launchEffectBudget } from "@rocket-laboratory/contracts/launch";
import type { LaunchDisplay } from "@rocket-laboratory/contracts/launch";
import type { SpaceportEnvironment } from "@rocket-laboratory/contracts/spaceport";
import type { Layer, RenderSettings } from "@rocket-laboratory/contracts/render";
import { drawAssembly } from "./assembly-drawing";
import type { AssemblyDisplay } from "./assembly-drawing";
import { hidePayload, stageFlight } from "./flight-drawing";
import { drawRecovery } from "./recovery-drawing";
import type { Camera, Point, Size } from "./projection";

const palettes = {
  dark: { sky: "#182946", haze: "#375463", ground: "#273548", deck: "#818baf", tower: "#adbed9", accent: "#a6d4fb" },
  light: { sky: "#d3e6ff", haze: "#e7eff8", ground: "#7181a2", deck: "#667598", tower: "#455674", accent: "#224c83" },
};

export interface SpaceportDrawing {
  readonly assembly: AssemblyDisplay;
  readonly pan: Point;
}

export function drawSpaceportSky(ctx: CanvasRenderingContext2D, size: Size, environment: SpaceportEnvironment) {
  const sky = ctx.createLinearGradient(0, 0, 0, size.height);
  const low = { plain: "#577b74", coast: "#4d839f", desert: "#aa8a68" }[environment.terrain];
  sky.addColorStop(0, environment.daylight === "night" ? "#172540" : environment.sky === "clear" ? "#83acd1" : "#8b9fb3");
  sky.addColorStop(1, environment.daylight === "night" ? "#384962" : low);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, size.width, size.height);
}

export function drawHills(ctx: CanvasRenderingContext2D, width: number, horizon: number, rise: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  ctx.lineTo(0, horizon - rise * 0.37);
  ctx.lineTo(width * 0.17, horizon - rise * 0.72);
  ctx.lineTo(width * 0.27, horizon - rise * 0.5);
  ctx.lineTo(width * 0.41, horizon - rise);
  ctx.lineTo(width * 0.56, horizon - rise * 0.32);
  ctx.lineTo(width * 0.71, horizon - rise * 0.57);
  ctx.lineTo(width * 0.88, horizon - rise * 0.79);
  ctx.lineTo(width, horizon - rise * 0.41);
  ctx.lineTo(width, horizon);
  ctx.closePath();
  ctx.fill();
}

export function drawLaunch(ctx: CanvasRenderingContext2D, size: Size, camera: Camera, settings: RenderSettings,
  assembly: AssemblyDisplay, display: LaunchDisplay, anchor: Point,
  label: (value: string, x: number, y: number, maxWidth: number) => void, visible: (layer: Layer) => boolean,
  site?: SpaceportDrawing) {
  const { width, height } = size;
  const colors = palettes[settings.theme];
  const scale = Math.max(0.6, Math.min(1.5, camera.zoom / 40));
  const x = anchor.x;
  const y = anchor.y;
  const lift = display.moment.lift * height * 0.42;
  const rocketPan = { x: camera.x, y: camera.y - lift };
  if (display.moment.flight) {
    const placement = stageFlight(ctx, size, settings, assembly, display, display.moment.flight, { x, y: y - lift });
    drawAssembly(ctx, assembly, size, rocketPan, colors.accent, label, visible, placement);
    return;
  }
  if (display.moment.recovery) {
    drawRecovery(ctx, size, camera, settings, assembly, display, display.moment.recovery, anchor, label, visible, site);
    return;
  }
  const ground = y + 43 * scale;
  const horizon = Math.max(0, Math.min(ground, height));
  const environment = display.spaceport?.design.environment;
  if (environment) drawSpaceportSky(ctx, size, environment);
  else {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, colors.sky);
    sky.addColorStop(1, colors.haze);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
  }
  if (settings.view !== "top" && environment?.terrain !== "desert") {
    drawHills(ctx, width, horizon, height * 0.24, environment?.daylight === "night" ? "#253b49" : "#526f6a");
  }
  ctx.fillStyle = environment?.terrain === "coast" ? "#3d6982"
    : environment?.terrain === "desert" ? (environment.daylight === "night" ? "#564d49" : "#9c805f") : colors.ground;
  ctx.fillRect(0, horizon, width, height - horizon);
  ctx.strokeStyle = colors.tower;
  ctx.beginPath();
  ctx.moveTo(0, ground);
  ctx.lineTo(width, ground);
  ctx.stroke();

  if (site) drawAssembly(ctx, site.assembly, size, site.pan, colors.accent, label, visible);
  else {
    ctx.fillStyle = colors.deck;
    ctx.fillRect(x - 56 * scale, y, 112 * scale, 9 * scale);
    ctx.fillRect(x - 44 * scale, y + 9 * scale, 14 * scale, 34 * scale);
    ctx.fillRect(x + 30 * scale, y + 9 * scale, 14 * scale, 34 * scale);
  }
  if (!site && display.facilities) {
    const outer = x - 93 * scale;
    const inner = x - 69 * scale;
    const base = ground;
    const top = base - (settings.view === "top" ? 38 : 143) * scale;
    ctx.strokeStyle = colors.tower;
    ctx.strokeRect(outer, top, inner - outer, base - top);
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const step = (base - top) / 5;
      const start = top + k * step;
      ctx.moveTo(outer, start);
      ctx.lineTo(inner, start + step);
      ctx.lineTo(outer, start + step);
    }
    ctx.stroke();
    ctx.fillStyle = colors.deck;
    ctx.fillRect(x + 112 * scale, ground - 25 * scale, 65 * scale, 25 * scale);
    ctx.fillRect(x + 185 * scale, ground - 15 * scale, 50 * scale, 15 * scale);
  }
  const budget = launchEffectBudget(settings.quality, display.effects);
  const weather = environment && environment.sky !== "clear" ? Math.floor(budget / 3) : 0;
  if (weather && environment) drawWeather(ctx, size, display.moment.sceneMs, environment.sky, weather);
  if (budget > weather && display.moment.plume > 0) drawEffects(ctx, display, x, y - lift, scale, budget - weather);
  drawAssembly(ctx, assembly, size, rocketPan, colors.accent, label, visible, display.moment.concealPayload ? hidePayload : undefined);
}

function drawWeather(ctx: CanvasRenderingContext2D, size: Size, sceneMs: number, sky: SpaceportEnvironment["sky"], budget: number) {
  ctx.save();
  ctx.globalAlpha = sky === "fog" ? 0.12 : 0.32;
  ctx.fillStyle = "#dfebf4";
  ctx.strokeStyle = "#cadcec";
  for (let i = 0; i < budget; i++) {
    const x = (i * 173 + (sky === "cloudy" ? sceneMs * 0.008 : 0)) % size.width;
    const y = (i * 61 + sceneMs * (sky === "rain" ? 0.1 : 0.022)) % size.height;
    if (sky === "fog" || sky === "cloudy") {
      const cloudWidth = sky === "fog" ? size.width * 0.7 : 65;
      ctx.fillRect(x - cloudWidth / 2, y / 2, cloudWidth, sky === "fog" ? 20 : 8);
    } else if (sky === "rain") {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3, y + 9);
      ctx.stroke();
    } else ctx.fillRect(x, y, 3, 3);
  }
  ctx.restore();
}

function drawEffects(ctx: CanvasRenderingContext2D, display: LaunchDisplay, x: number, y: number, scale: number, budget: number) {
  const { sceneMs, plume } = display.moment;
  ctx.save();
  // Decorative marks use a repeating age, so no objects accumulate between frames.
  for (let index = 0; index < budget; index++) {
    const age = (sceneMs / 1100 + index / budget) % 1;
    const spread = (index % 11 - 5) * (1 + age * 2) * scale;
    const pale = index % 3 === 0;
    ctx.globalAlpha = plume * (1 - age) * (pale ? 0.6 : 0.34);
    ctx.fillStyle = pale ? "#e7f4fa" : "#aab7cb";
    ctx.beginPath();
    ctx.arc(x + spread, y + (10 + age * 58) * scale, (3 + age * 7) * scale, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.globalAlpha = plume * 0.85;
  const glow = ctx.createRadialGradient(x, y + 9 * scale, 1, x, y + 9 * scale, 29 * scale);
  glow.addColorStop(0, "#f9d58f");
  glow.addColorStop(1, "#f9d58f00");
  ctx.fillStyle = glow;
  ctx.fillRect(x - 29 * scale, y - 14 * scale, 58 * scale, 52 * scale);
  ctx.fillStyle = "#ed9e60";
  ctx.beginPath();
  ctx.moveTo(x - 9 * scale, y);
  ctx.quadraticCurveTo(x - 11 * scale, y + 14 * scale, x, y + 29 * scale * plume);
  ctx.quadraticCurveTo(x + 11 * scale, y + 14 * scale, x + 9 * scale, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
