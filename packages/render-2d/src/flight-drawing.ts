import { launchEffectBudget } from "@rocket-laboratory/contracts/launch";
import type { FlightDisplay, LaunchDisplay } from "@rocket-laboratory/contracts/launch";
import type { RenderSettings } from "@rocket-laboratory/contracts/render";
import type { AssemblyDisplay } from "./assembly-drawing";
import type { Point, Size } from "./projection";

export function drawFlightSky(ctx: CanvasRenderingContext2D, { width, height }: Size, region: FlightDisplay["region"], budget: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, region === "space" ? "#0e172b" : "#172f5b");
  sky.addColorStop(1, region === "space" ? "#1c2c48" : "#8cbbd8");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  if (region === "space") {
    ctx.fillStyle = "#d1e4fd";
    for (let i = 0; i < budget; i++) {
      ctx.fillRect((0.31 + i * 0.618) % 1 * width, (0.23 + i * 0.437) % 1 * height, 2, 2);
    }
    ctx.beginPath();
    ctx.ellipse(width * 0.5, height * 1.59, Math.max(1, width * 0.79), Math.max(1, height * 0.83), 0, 0, 2 * Math.PI);
    ctx.fillStyle = "#275980";
    ctx.fill();
    ctx.strokeStyle = "#84b6d6";
    ctx.stroke();
  }
}

const origin = { x: 0, y: 0 };
const isPayload = (kind: string) => kind === "payload" || kind === "probe" || kind === "satellite";
export const hidePayload = ({ kind }: { readonly kind: string }) => isPayload(kind) || kind === "solar-panel" ? null : origin;

function flightOffsets(size: Size, flight: FlightDisplay, reduced: boolean) {
  const distance = Math.min(size.width, size.height) * 0.25;
  const glyph = Math.max(5, distance * 0.13);
  const progress = (value: number | null) => value === null ? 0 : reduced ? 1 : value;
  const booster = progress(flight.booster);
  const stage = progress(flight.stage);
  const fairing = progress(flight.fairing);
  const panels = progress(flight.panels);
  const payloadOffset = { x: distance * 0.95, y: -distance * 0.58 };
  return { glyph, panels, payloadOffset, boosterOffset: { x: -distance * booster, y: distance * booster * 0.6 },
    stageOffset: { x: 0, y: distance * stage }, fairingOffset: { x: distance * fairing, y: -distance * fairing * 0.55 },
    panelOffset: { x: payloadOffset.x + glyph * panels, y: payloadOffset.y } };
}

function offsetFor(kind: string, flight: FlightDisplay, layout: ReturnType<typeof flightOffsets>) {
  if (kind === "booster") return layout.boosterOffset;
  if (kind === "stage-coupler") return layout.stageOffset;
  if (kind === "fairing") return layout.fairingOffset;
  if (kind === "solar-panel") return flight.panels === null ? null : layout.panelOffset;
  if (isPayload(kind)) return flight.payload ? layout.payloadOffset : null;
  return origin;
}

export function flightPartOffset(size: Size, flight: FlightDisplay, kind: string, reduced: boolean) {
  return offsetFor(kind, flight, flightOffsets(size, flight, reduced));
}

export function stageFlight(ctx: CanvasRenderingContext2D, size: Size, settings: RenderSettings, assembly: AssemblyDisplay,
  display: LaunchDisplay, flight: FlightDisplay, anchor: Point) {
  drawFlightSky(ctx, size, flight.region, launchEffectBudget(settings.quality, display.effects));
  const layout = flightOffsets(size, flight, display.effects === "reduced");
  const { glyph, panels, boosterOffset, stageOffset, fairingOffset, payloadOffset } = layout;
  const { shapes } = assembly.projected;
  const has = (predicate: (kind: string) => boolean) => shapes.some(({ item }) => predicate(item.source.kind));

  function mark(x: number, y: number, width: number, height: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(anchor.x + x, anchor.y + y, width, height);
  }
  // For assemblies without these parts, the script provides simple on-screen stand-ins.
  if (flight.booster !== null && !has(kind => kind === "booster")) {
    mark(-glyph + boosterOffset.x, boosterOffset.y, glyph * 0.7, glyph * 1.65, "#b4cbe2");
  }
  if (flight.stage !== null && !has(kind => kind === "stage-coupler")) {
    mark(stageOffset.x - glyph * 0.5, stageOffset.y, glyph, glyph * 1.1, "#91aac6");
  }
  if (flight.fairing !== null && !has(kind => kind === "fairing")) {
    for (const side of [-1, 1]) {
      mark(side * (glyph + fairingOffset.x) - glyph * 0.22, -glyph * 2 + fairingOffset.y, glyph * 0.45, glyph * 1.2, "#e1c5a8");
    }
  }
  if (flight.payload && !has(isPayload)) {
    ctx.beginPath();
    ctx.roundRect(anchor.x + payloadOffset.x - glyph / 2, anchor.y + payloadOffset.y - glyph / 2, glyph, glyph, glyph * 0.14);
    ctx.fillStyle = "#bbcddd";
    ctx.fill();
    ctx.strokeStyle = "#648498";
    ctx.stroke();
  }
  if (flight.panels !== null && !has(kind => kind === "solar-panel")) {
    const span = glyph * 1.75 * panels;
    const left = payloadOffset.x - glyph / 2;
    const right = payloadOffset.x + glyph / 2;
    const top = payloadOffset.y - glyph / 3;
    for (const x of [left - span, right]) {
      mark(x, top, span, glyph * 0.65, "#497da6");
      for (let cell = 1; cell < 5; cell++) mark(x + span * cell / 5, top, Math.min(1, span / 12), glyph * 0.65, "#9fbdd8");
    }
  }

  return ({ kind }: AssemblyDisplay["projected"]["shapes"][number]["item"]["source"]) => offsetFor(kind, flight, layout);
}
