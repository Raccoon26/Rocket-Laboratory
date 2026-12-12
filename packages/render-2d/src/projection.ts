import type { Quality, Vector3, View } from "@rocket-laboratory/contracts/render";
import { convertUnit } from "@rocket-laboratory/contracts/units";

export const viewAxes = { side: [0, 2], front: [1, 2], top: [0, 1] } as const;
export const qualities = {
  low: { fps: 30, dpr: 1, pixels: 921_600, grid: 112 },
  standard: { fps: 60, dpr: 1.5, pixels: 2_073_600, grid: 80 },
  high: { fps: 60, dpr: 2, pixels: 4_194_304, grid: 56 },
} as const;
export const maxGridLines = 96;
const maxDimension = 4096;
const maxPan = 1e6;
const minZoom = 1e-9;
const maxZoom = 1e9;
export const initialZoom = 32;
export const initialCamera = { x: 0, y: 0, zoom: initialZoom };

export interface Size { readonly width: number; readonly height: number }
export interface Point { readonly x: number; readonly y: number }
export interface Camera extends Point { readonly zoom: number }
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function project(position: Vector3, view: View, size: Size, camera: Camera): Point | null {
  const [horizontal, vertical] = viewAxes[view];
  if (!position.every(Number.isFinite)) return null;
  const x = size.width / 2 + camera.x + position[horizontal] * camera.zoom;
  const y = size.height / 2 + camera.y - position[vertical] * camera.zoom;
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

export function move(camera: Camera, x: number, y: number): Camera {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return camera;
  return { ...camera, x: clamp(camera.x + x, -maxPan, maxPan), y: clamp(camera.y + y, -maxPan, maxPan) };
}

export function zoom(camera: Camera, factor: number): Camera {
  return Number.isFinite(factor) && factor > 0
    ? { ...camera, zoom: clamp(camera.zoom * factor, minZoom, maxZoom) } : camera;
}

export function bufferSize(size: Size, dpr: number, quality: Quality, share = Infinity): Size {
  const { width, height } = size;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: 0, height: 0 };
  }
  const limit = qualities[quality];
  const ratio = Math.min(Number.isFinite(dpr) && dpr > 0 ? dpr : 1, limit.dpr, maxDimension / width,
    maxDimension / height, Math.sqrt(Math.min(limit.pixels, share) / width / height));
  return { width: Math.floor(width * ratio), height: Math.floor(height * ratio) };
}

export function scale(zoomPxPerM: number, targetPx: number, ceiling: boolean) {
  const targetM = targetPx / zoomPxPerM;
  const decade = 10 ** Math.floor(Math.log10(targetM));
  const normalized = targetM / decade;
  const steps = [1, 2, 5, 10];
  const step = ceiling ? steps.find(value => value >= normalized) : steps.findLast(value => value <= normalized);
  const metres = decade * (step ?? 1);
  return { metres, pixels: metres * zoomPxPerM };
}

export function scaleLabel(metres: number): string {
  const unit = metres >= 1000 ? "km" : metres < 0.01 && metres >= 0.001 ? "mm" : metres < 1 && metres >= 0.01 ? "cm" : "m";
  const distance = convertUnit(metres, "m", unit);
  return distance.ok ? Number(distance.value.toPrecision(3)) + " " + unit : "";
}

export function gridPositions(origin: number, step: number, extent: number): number[] {
  if (!(step > 0) || !Number.isFinite(origin) || !Number.isFinite(step) || !Number.isFinite(extent)) return [];
  const offset = ((origin % step) + step) % step;
  const count = clamp(Math.floor((extent - offset) / step) + 1, 0, maxGridLines);
  return Array.from({ length: count }, (_, index) => offset + index * step);
}
