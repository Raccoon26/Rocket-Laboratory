import spec from "../spec/science-v1.json";

type Unit = Readonly<Omit<(typeof spec.units)[number], "dimension"> & { dimension: readonly number[] }>;
const units = new Map(spec.units.map((unit) => [
  unit.symbol, Object.freeze({ ...unit, dimension: Object.freeze(unit.dimension) }),
] as const));

export const getUnit = (symbol: string): Unit | undefined => units.get(symbol);
export const compatibleUnits = (left: Unit, right: Unit): boolean =>
  left.kind === right.kind && left.dimension.every((power, i) => power === right.dimension[i]);

export type UnitIssue = "INVALID_PAYLOAD" | "INVALID_UNIT" | "OUT_OF_RANGE" | "NUMERIC_ERROR";

export function convertUnit(value: number, from: string, to: string):
  { ok: true; value: number } | { ok: false; code: UnitIssue } {
  if (!Number.isFinite(value)) return { ok: false, code: "INVALID_PAYLOAD" };
  const source = getUnit(from);
  const target = getUnit(to);
  if (!source || !target || !compatibleUnits(source, target)) return { ok: false, code: "INVALID_UNIT" };
  const shifted = value + source.shift;
  const si = shifted * source.scale;
  if (!Number.isFinite(si) || (shifted !== 0 && si === 0)) return { ok: false, code: "NUMERIC_ERROR" };
  if (source.kind === "absolute-temperature" && si < 0) return { ok: false, code: "OUT_OF_RANGE" };
  if (from === to) return { ok: true, value };
  const scaled = si / target.scale;
  const result = scaled - target.shift;
  if (!Number.isFinite(result) || (si !== 0 && scaled === 0)) return { ok: false, code: "NUMERIC_ERROR" };
  return { ok: true, value: result };
}
