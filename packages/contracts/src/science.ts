import spec from "../spec/science-v1.json";
import { compatibleUnits, convertUnit, getUnit } from "./units";
import type {
  Axis, ErrorCode, Fault, FrameDefinition, FrameTransform, InputField, Interval,
  PlaybackTime, ScienceState, SimulationTime, WorkerMessage,
} from "./science-types";

export type * from "./science-types";
export const SCIENCE_VERSION = spec.version;
export const SCIENCE_LIMITS = Object.freeze({ ...spec.limits });

export type ContractResult<T> = { ok: true; value: T } | { ok: false; error: Fault };
type Validator<T> = (value: T) => void;

class Invalid extends Error {
  constructor(readonly fault: Fault) {
    super(fault.code);
  }
}

function requireValue(condition: boolean, code: ErrorCode, field: string): asserts condition {
  if (!condition) throw new Invalid({ code, field });
}

function checked<T>(action: () => T): ContractResult<T> {
  try {
    return { ok: true, value: action() };
  } catch (issue) {
    if (issue instanceof Invalid) return { ok: false, error: issue.fault };
    throw issue;
  }
}

function record(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

type Fields = Readonly<Record<string, string>>;
type Specification = { enum: readonly string[] } | { union: readonly string[] } | { fields: Fields } | {
  tag: string;
  variants: Readonly<Record<string, Fields>>;
};
const types: Readonly<Record<string, Specification>> = spec.types;

function objectMatches(value: Record<string, unknown>, fields: Fields, tag?: string): boolean {
  if (Object.keys(value).some((key) => key !== tag && !Object.hasOwn(fields, key))) return false;
  return Object.entries(fields).every(([key, shape]) => {
    const optional = shape.endsWith("?");
    if (!Object.hasOwn(value, key)) return optional;
    return matches(optional ? shape.slice(0, -1) : shape, value[key]);
  });
}

const fixedArray = /^\[(\w+);(\d+)\]$/;

function matches(shape: string, value: unknown): boolean {
  switch (shape) {
    case "f64": return typeof value === "number" && Number.isFinite(value);
    case "bool": return typeof value === "boolean";
    case "string": return typeof value === "string" && !/[\uD800-\uDFFF]/u.test(value);
    case "uint": return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
  }
  if (shape.endsWith("[]")) {
    requireValue(!Array.isArray(value) || value.length <= SCIENCE_LIMITS.arrayItems, "LIMIT_EXCEEDED", "$");
    return Array.isArray(value) && Array.from(value).every((item) => matches(shape.slice(0, -2), item));
  }
  const fixed = fixedArray.exec(shape);
  if (fixed?.[1]) {
    const item = fixed[1];
    return Array.isArray(value) && value.length === Number(fixed[2]) && Array.from(value).every((v) => matches(item, v));
  }
  const definition = types[shape];
  if (!definition) throw new Error("Unknown science schema type " + shape);
  if ("enum" in definition) return typeof value === "string" && definition.enum.includes(value);
  if ("union" in definition) return definition.union.some((branch) => matches(branch, value));
  if (!record(value)) return false;
  if ("fields" in definition) return objectMatches(value, definition.fields);
  if (!Object.hasOwn(value, definition.tag)) return false;
  const kind = value[definition.tag];
  if (typeof kind !== "string" || !Object.hasOwn(definition.variants, kind)) return false;
  const fields = definition.variants[kind];
  return fields !== undefined && objectMatches(value, fields, definition.tag);
}

const utf8 = new TextEncoder();

function checkSize(text: string): void {
  requireValue(text.length <= SCIENCE_LIMITS.textBytes && utf8.encode(text).length <= SCIENCE_LIMITS.textBytes,
    "LIMIT_EXCEEDED", "$");
}

function guardVersion(value: unknown, field: string): void {
  requireValue(typeof value === "number" && Number.isFinite(value), "INVALID_PAYLOAD", "$");
  requireValue(value === SCIENCE_VERSION, "UNSUPPORTED_VERSION", field);
}

function boundary<T>(value: unknown, shape: string, validate: Validator<T>, versionKey?: string): T {
  if (versionKey) {
    requireValue(record(value), "INVALID_PAYLOAD", "$");
    guardVersion(value[versionKey], versionKey);
  }
  requireValue(matches(shape, value), "INVALID_PAYLOAD", "$");
  // The shared declaration generates T and drives the structural check above.
  const typed = value as T;
  validate(typed);
  return typed;
}

// JSON.parse accepts the last value of a repeated property. Reject duplicates before using its result.
function rejectDuplicateProperties(text: string): void {
  const containers: (Set<string> | undefined)[] = [];
  for (const [, key, punctuation] of text.matchAll(/("(?:\\.|[^"\\])*")(?=\s*:)|([{}[\]])|"(?:\\.|[^"\\])*"/gs)) {
    if (key !== undefined) {
      const name = JSON.parse(key) as string;
      const keys = containers.at(-1);
      requireValue(keys !== undefined && !keys.has(name), "INVALID_PAYLOAD", "$");
      keys.add(name);
    } else if (punctuation === "{") {
      containers.push(new Set<string>());
    } else if (punctuation === "[") {
      containers.push(undefined);
    } else if (punctuation === "}" || punctuation === "]") {
      containers.pop();
    }
  }
}

function codec<T>(shape: string, validate: Validator<T>, versionKey?: string) {
  return {
    parse(value: unknown): ContractResult<T> {
      return checked(() => boundary(value, shape, validate, versionKey));
    },
    decode(text: string): ContractResult<T> {
      return checked(() => {
        checkSize(text);
        let value: unknown;
        try {
          value = JSON.parse(text);
        } catch {
          throw new Invalid({ code: "INVALID_PAYLOAD", field: "$" });
        }
        if (versionKey) {
          requireValue(record(value), "INVALID_PAYLOAD", "$");
          guardVersion(value[versionKey], versionKey);
        }
        rejectDuplicateProperties(text);
        return boundary(value, shape, validate);
      });
    },
    encode(value: T): ContractResult<string> {
      return checked(() => {
        boundary(value, shape, validate, versionKey);
        const text = JSON.stringify(value);
        checkSize(text);
        return text;
      });
    },
  };
}

const idPattern = /^[A-Za-z0-9][A-Za-z0-9._:-]*(?![\s\S])/;

function identifier(value: string, field: string): void {
  requireValue(value.length <= SCIENCE_LIMITS.idLength && idPattern.test(value), "INVALID_ID", field);
}

function interval(value: Interval, field: string): void {
  requireValue(value.min < value.max || (value.min === value.max && value.minInclusive && value.maxInclusive),
    "INVALID_RANGE", field);
}

function inside(value: Interval, item: number, field: string): void {
  const lower = item > value.min || (item === value.min && value.minInclusive);
  const upper = item < value.max || (item === value.max && value.maxInclusive);
  requireValue(lower && upper, "OUT_OF_RANGE", field);
}

function rotation(values: readonly number[]): void {
  const square = values.reduce((sum, x) => sum + x * x, 0);
  requireValue(Math.abs(square - 1) <= SCIENCE_LIMITS.rotationNormSquaredError, "INVALID_ROTATION", "orientation");
}

function fault(value: Fault): void {
  const field = value.field;
  if (field !== undefined) {
    requireValue(field.length > 0 && field.length <= SCIENCE_LIMITS.idLength && !/[^\x20-\x7e]/.test(field),
      "INVALID_ID", "fault.field");
  }
}

function simulationTime(value: SimulationTime): void {
  guardVersion(value.version, "time.version");
  identifier(value.epochId, "time.epochId");
  interval(value.validSeconds, "time.validSeconds");
  inside(value.validSeconds, value.seconds, "time.seconds");
}

const basis: Record<Axis, readonly [number, number]> = {
  x: [0, 1], "-x": [0, -1], y: [1, 1], "-y": [1, -1], z: [2, 1], "-z": [2, -1],
};

function frame(value: FrameDefinition): void {
  identifier(value.frameId, "frameId");
  identifier(value.originId, "originId");
  if (value.referenceFrameId !== undefined) {
    identifier(value.referenceFrameId, "referenceFrameId");
    requireValue(value.referenceFrameId !== value.frameId, "INVALID_FRAME", "referenceFrameId");
  }
  requireValue(value.positionUnit === "m", "INVALID_UNIT", "positionUnit");
  const [[a, sa], [b, sb], [c, sc]] = [basis[value.axes[0]], basis[value.axes[1]], basis[value.axes[2]]];
  const odd = (Number(a > b) + Number(a > c) + Number(b > c)) % 2 !== 0;
  requireValue(value.handedness === "right" && a !== b && a !== c && b !== c && (sa * sb * sc < 0) === odd,
    "INVALID_FRAME", "axes");
}

function transform(value: FrameTransform): void {
  identifier(value.sourceFrameId, "sourceFrameId");
  identifier(value.targetFrameId, "targetFrameId");
  identifier(value.epochId, "epochId");
  requireValue(value.sourceFrameId !== value.targetFrameId, "INVALID_FRAME", "targetFrameId");
  interval(value.validSeconds, "validSeconds");
  rotation(value.orientation);
}

function optionalUnit(unit: string | undefined, expected: string, required: boolean): boolean {
  return unit === undefined ? !required : unit === expected;
}

function state(value: ScienceState): void {
  guardVersion(value.version, "state.version");
  identifier(value.stateId, "stateId");
  if (value.bodyId !== undefined) identifier(value.bodyId, "bodyId");
  identifier(value.runId, "runId");
  identifier(value.frameId, "frameId");
  simulationTime(value.time);
  const { units } = value;
  requireValue(units.position === "m" && units.velocity === "m/s"
    && optionalUnit(units.angle, "rad", value.rotation !== undefined)
    && optionalUnit(units.angularVelocity, "rad/s", value.rotation?.angularVelocity !== undefined),
    "INVALID_UNIT", "units");
  if (value.rotation) rotation(value.rotation.orientation);
  if (value.extensions) {
    const models = new Set<string>();
    requireValue(value.extensions.length <= SCIENCE_LIMITS.extensions, "LIMIT_EXCEEDED", "extensions");
    for (const model of value.extensions) {
      identifier(model.modelId, "extensions.modelId");
      requireValue(!models.has(model.modelId), "DUPLICATE", "extensions.modelId");
      models.add(model.modelId);
      requireValue(model.entries.length <= SCIENCE_LIMITS.entries, "LIMIT_EXCEEDED", "extensions.entries");
      const keys = new Set<string>();
      for (const entry of model.entries) {
        identifier(entry.key, "extensions.key");
        requireValue(!keys.has(entry.key), "DUPLICATE", "extensions.key");
        keys.add(entry.key);
        if (typeof entry.value === "string") {
          requireValue(entry.value.length <= SCIENCE_LIMITS.extensionString && utf8.encode(entry.value).length <= SCIENCE_LIMITS.extensionString,
            "LIMIT_EXCEEDED", "extensions.value");
        }
      }
    }
  }
  if (value.diagnostic) fault(value.diagnostic);
}

function inputField(value: InputField): void {
  identifier(value.fieldId, "fieldId");
  identifier(value.labelKey, "labelKey");
  identifier(value.modelId, "modelId");
  const si = getUnit(value.unit);
  requireValue(si !== undefined, "INVALID_UNIT", "unit");
  requireValue(si.canonical && si.dimension.every((power, i) => power === value.dimension[i]),
    "INVALID_UNIT", "dimension");
  const units = new Set<string>();
  for (const symbol of value.displayUnits) {
    const unit = getUnit(symbol);
    requireValue(unit !== undefined && compatibleUnits(si, unit), "INVALID_UNIT", "displayUnits");
    requireValue(!units.has(symbol), "DUPLICATE", "displayUnits");
    units.add(symbol);
  }
  interval(value.range, "range");
  for (const bound of [value.range.min, value.range.max]) {
    requireValue(convertUnit(bound, value.unit, value.unit).ok, "OUT_OF_RANGE", "range");
  }
  inside(value.range, value.defaultValue, "defaultValue");
}

function message(value: WorkerMessage): void {
  identifier(value.runId, "runId");
  identifier(value.commandId, "commandId");
  const body = value.body;
  if (body.kind === "snapshot") {
    state(body.state);
    requireValue(value.runId === body.state.runId, "RUN_MISMATCH", "body.state.runId");
  } else if (body.kind === "initialized") {
    const seen = new Set<number>();
    for (const version of body.capabilities.snapshotVersions) {
      requireValue(version > 0, "UNSUPPORTED_VERSION", "snapshotVersions");
      requireValue(!seen.has(version), "DUPLICATE", "snapshotVersions");
      seen.add(version);
    }
  } else if (body.kind === "error") {
    fault(body.fault);
  }
}

export const simulationTimeContract = codec("SimulationTime", simulationTime, "version");
export const playbackTimeContract = codec<PlaybackTime>("PlaybackTime", (time) => {
  requireValue(time.playbackSeconds >= 0, "OUT_OF_RANGE", "playbackSeconds");
});
export const frameContract = codec("FrameDefinition", frame, "version");
export const transformContract = codec("FrameTransform", transform, "version");
export const scienceStateContract = codec("ScienceState", state, "version");
export const inputFieldContract = codec("InputField", inputField, "version");
export const workerMessageContract = codec("WorkerMessage", message, "protocolVersion");

export function fieldValueInSi(metadata: unknown, value: number, unit: string): ContractResult<number> {
  return checked(() => {
    const field = boundary(metadata, "InputField", inputField, "version");
    requireValue(Number.isFinite(value), "INVALID_PAYLOAD", "$");
    requireValue(unit === field.unit || field.displayUnits.includes(unit), "INVALID_UNIT", "unit");
    const si = convertUnit(value, unit, field.unit);
    requireValue(si.ok, si.ok ? "INTERNAL_ERROR" : si.code, "value");
    inside(field.range, si.value, "value");
    return si.value;
  });
}

export type Direction = "request" | "response";

export function messageSequence(runId: string, direction: Direction) {
  return checked(() => {
    identifier(runId, "runId");
    let last: number | undefined;
    const commands = new Set<string>();
    return {
      accept(value: unknown): ContractResult<WorkerMessage> {
        return checked(() => {
          const envelope = boundary(value, "WorkerMessage", message, "protocolVersion");
          requireValue(envelope.runId === runId, "RUN_MISMATCH", "runId");
          const request = envelope.body.kind === "init" || envelope.body.kind === "shutdown";
          requireValue(request === (direction === "request"), "INVALID_PAYLOAD", "body.kind");
          if (last !== undefined) {
            requireValue(envelope.seq !== last, "DUPLICATE", "seq");
            requireValue(envelope.seq > last, "INVALID_SEQUENCE", "seq");
          }
          if (request) {
            requireValue(!commands.has(envelope.commandId), "DUPLICATE", "commandId");
            requireValue(commands.size < SCIENCE_LIMITS.trackedCommands, "LIMIT_EXCEEDED", "commandId");
            commands.add(envelope.commandId);
          }
          last = envelope.seq;
          return envelope;
        });
      },
    };
  });
}
