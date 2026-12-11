import { frameContract, simulationTimeContract, transformContract } from "./science";
import type { FrameDefinition, FrameTransform, Interval, SimulationTime } from "./science";

export const ENVIRONMENT_INPUT_BYTES = 8192;
export const ENVIRONMENT_OUTPUT_BYTES = 4096;
const profileRowLimit = 32;

type Vector3 = readonly [number, number, number];
type Surface = "wgs84" | "sphere";
type Weather = "unspecified" | "clearIllustration" | "cloudyIllustration";
type Region = "troposphere" | "stratosphere" | "mesosphere" | "thermosphere" | "exosphere";

export type Geodetic = { latitudeDeg: number; longitudeDeg: number; heightM: number };
export type AtmosphereRow = { heightM: number; temperatureK: number; pressurePa: number; densityKgPerM3: number };
export type VirtualProfile = {
  version: number; id: string; name: string; description: string; radiusM: number; surfaceGravityMPerS2: number;
  weather: Weather;
  atmosphere: { kind: "vacuum" } | { kind: "idealGas"; gasConstantJPerKgK: number; rows: readonly AtmosphereRow[] };
};

export type EnvironmentRequest = {
  version: number;
  body:
    | { kind: "atmosphere"; altitude: { basis: "geometric" | "geopotential"; value: number; unit: string } }
    | { kind: "layers" }
    | { kind: "geodeticToCartesian"; surface: Surface; coordinate: Geodetic }
    | { kind: "cartesianToGeodetic"; surface: Surface; positionM: Vector3 }
    | { kind: "earthSpin"; time: SimulationTime }
    | { kind: "validateVirtual"; profile: VirtualProfile };
};

type Metadata = {
  environmentId: string; modelId: string; modelVersion: 1; kind: "standardReference" | "virtual";
  dataVersion: string; source: string; scope: string; limitations: string; frameId: string; timeBasis: string;
  units: readonly string[]; approximate: boolean; verification: "LIMITED";
};
type Segment = { index: number; baseGeopotentialM: number; topGeopotentialM: number; region: Region; gradientKPerM: number };
type WithModel = { model: Metadata };
type Geographic = WithModel & {
  surface: Surface; frame: FrameDefinition; coordinate: Geodetic; positionM: Vector3;
  equatorialRadiusM: number; polarRadiusM: number; flattening: number;
};

export type EnvironmentSample =
  | { kind: "atmosphere"; sample: WithModel & { geometricM: number; geopotentialM: number; segment: Segment;
      temperatureK: number; pressurePa: number; densityKgPerM3: number } }
  | { kind: "layers"; sample: WithModel & { supportedGeometricM: Interval; segments: readonly Segment[];
      overviewOnly: readonly ["thermosphere", "exosphere"] } }
  | { kind: "geodeticToCartesian" | "cartesianToGeodetic"; sample: Geographic }
  | { kind: "earthSpin"; sample: WithModel & { time: SimulationTime; angleRad: number; nominalRateRadPerS: number;
      periodSeconds: number; orientationAtTime: FrameTransform } }
  | { kind: "validateVirtual"; sample: WithModel & { profileId: string; profileVersion: number; radiusM: number;
      surfaceGravityMPerS2: number; weather: Weather; medium: VirtualProfile["atmosphere"]["kind"];
      rows: number; availableHeightsM: Interval | null } };

function shape(value: unknown, ...keys: string[]): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

const number = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const positive = (value: unknown): boolean => number(value) && value > 0;
const uint = (value: unknown, max: number): value is number =>
  number(value) && Number.isInteger(value) && value >= 0 && value <= max;
const text = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;
const surface = (value: unknown): boolean => value === "wgs84" || value === "sphere";
const weather = (value: unknown): boolean => value === "unspecified" || value === "clearIllustration" || value === "cloudyIllustration";
const vector = (value: unknown): boolean => Array.isArray(value) && value.length === 3 && Array.from(value).every(number);
const geodetic = (value: unknown): boolean => shape(value, "latitudeDeg", "longitudeDeg", "heightM")
  && number(value.latitudeDeg) && number(value.longitudeDeg) && number(value.heightM);

function virtual(value: unknown): boolean {
  if (!shape(value, "version", "id", "name", "description", "radiusM", "surfaceGravityMPerS2", "weather", "atmosphere")
    || !uint(value.version, 65_535) || !text(value.id, 64) || !text(value.name, 128) || !text(value.description, 512)
    || !number(value.radiusM) || !number(value.surfaceGravityMPerS2) || !weather(value.weather)) return false;
  const medium = value.atmosphere;
  return (shape(medium, "kind") && medium.kind === "vacuum")
    || (shape(medium, "kind", "gasConstantJPerKgK", "rows") && medium.kind === "idealGas"
      && number(medium.gasConstantJPerKgK) && Array.isArray(medium.rows) && medium.rows.length <= profileRowLimit
      && Array.from(medium.rows).every(row => shape(row, "heightM", "temperatureK", "pressurePa", "densityKgPerM3")
        && number(row.heightM) && number(row.temperatureK) && number(row.pressurePa) && number(row.densityKgPerM3)));
}

export function validEnvironmentRequest(value: unknown): value is EnvironmentRequest {
  if (!shape(value, "version", "body") || !uint(value.version, 65_535)) return false;
  const body = value.body;
  if (shape(body, "kind", "altitude") && body.kind === "atmosphere") {
    const a = body.altitude;
    return shape(a, "basis", "value", "unit") && (a.basis === "geometric" || a.basis === "geopotential")
      && number(a.value) && text(a.unit, 16);
  }
  if (shape(body, "kind") && body.kind === "layers") return true;
  if (shape(body, "kind", "surface", "coordinate") && body.kind === "geodeticToCartesian") {
    return surface(body.surface) && geodetic(body.coordinate);
  }
  if (shape(body, "kind", "surface", "positionM") && body.kind === "cartesianToGeodetic") {
    return surface(body.surface) && vector(body.positionM);
  }
  if (shape(body, "kind", "time") && body.kind === "earthSpin") return simulationTimeContract.parse(body.time).ok;
  return shape(body, "kind", "profile") && body.kind === "validateVirtual" && virtual(body.profile);
}

function metadata(value: unknown, id: string, kind: Metadata["kind"] = "standardReference"): value is Metadata {
  return shape(value, "environmentId", "modelId", "modelVersion", "kind", "dataVersion", "source", "scope", "limitations",
    "frameId", "timeBasis", "units", "approximate", "verification") && value.kind === kind
    && value.modelId === id && value.modelVersion === 1 && value.verification === "LIMITED"
    && [value.environmentId, value.dataVersion, value.source, value.scope, value.limitations, value.frameId, value.timeBasis]
      .every(v => text(v, 256))
    && typeof value.approximate === "boolean" && Array.isArray(value.units) && value.units.length <= 8
    && Array.from(value.units).every(v => text(v, 16));
}

function interval(value: unknown): boolean {
  return shape(value, "min", "max", "minInclusive", "maxInclusive")
    && number(value.min) && number(value.max) && value.min <= value.max
    && value.minInclusive === true && value.maxInclusive === true;
}

function segment(value: unknown): boolean {
  return shape(value, "index", "baseGeopotentialM", "topGeopotentialM", "region", "gradientKPerM")
    && uint(value.index, 6) && number(value.baseGeopotentialM) && number(value.topGeopotentialM)
    && value.baseGeopotentialM < value.topGeopotentialM && number(value.gradientKPerM)
    && (value.region === "troposphere" || value.region === "stratosphere" || value.region === "mesosphere");
}

export function validEnvironmentSample(value: unknown): value is EnvironmentSample {
  if (!shape(value, "kind", "sample")) return false;
  const s = value.sample;
  switch (value.kind) {
    case "atmosphere":
      return shape(s, "model", "geometricM", "geopotentialM", "segment", "temperatureK", "pressurePa", "densityKgPerM3")
        && metadata(s.model, "environment.ussa1976-lower") && number(s.geometricM) && number(s.geopotentialM)
        && segment(s.segment) && positive(s.temperatureK) && positive(s.pressurePa) && positive(s.densityKgPerM3);
    case "layers":
      return shape(s, "model", "supportedGeometricM", "segments", "overviewOnly")
        && metadata(s.model, "environment.ussa1976-lower") && interval(s.supportedGeometricM)
        && Array.isArray(s.segments) && s.segments.length === 7 && Array.from(s.segments).every(segment)
        && Array.isArray(s.overviewOnly) && s.overviewOnly.length === 2
        && s.overviewOnly[0] === "thermosphere" && s.overviewOnly[1] === "exosphere";
    case "cartesianToGeodetic":
    case "geodeticToCartesian": {
      if (!shape(s, "model", "surface", "frame", "coordinate", "positionM", "equatorialRadiusM", "polarRadiusM", "flattening")
        || !metadata(s.model, "environment.earth-shape") || !surface(s.surface) || !geodetic(s.coordinate)
        || !vector(s.positionM) || !positive(s.equatorialRadiusM) || !positive(s.polarRadiusM) || !number(s.flattening)) return false;
      const frame = frameContract.parse(s.frame);
      return frame.ok && frame.value.frameId === s.model.frameId;
    }
    case "earthSpin": {
      if (!shape(s, "model", "time", "angleRad", "nominalRateRadPerS", "periodSeconds", "orientationAtTime")
        || !metadata(s.model, "environment.nominal-earth-spin") || !number(s.angleRad)
        || !positive(s.nominalRateRadPerS) || !positive(s.periodSeconds)) return false;
      const time = simulationTimeContract.parse(s.time);
      const transform = transformContract.parse(s.orientationAtTime);
      return time.ok && transform.ok && time.value.seconds === transform.value.validSeconds.min
        && time.value.seconds === transform.value.validSeconds.max && time.value.epochId === transform.value.epochId
        && time.value.scale === transform.value.scale && transform.value.sourceFrameId === s.model.frameId;
    }
    case "validateVirtual":
      return shape(s, "model", "profileId", "profileVersion", "radiusM", "surfaceGravityMPerS2", "weather",
        "medium", "rows", "availableHeightsM") && metadata(s.model, "environment.virtual-profile", "virtual")
        && text(s.profileId, 64) && s.profileId.startsWith("virtual.") && s.profileVersion === 1
        && positive(s.radiusM) && number(s.surfaceGravityMPerS2) && weather(s.weather) && uint(s.rows, profileRowLimit)
        && ((s.medium === "vacuum" && s.rows === 0 && s.availableHeightsM === null)
          || (s.medium === "idealGas" && s.rows > 0 && interval(s.availableHeightsM)));
    default:
      return false;
  }
}
