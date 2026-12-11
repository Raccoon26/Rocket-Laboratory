import { describe, expect, it } from "vitest";
import fixture from "../../../tests/fixtures/science-v1.json";
import {
  SCIENCE_LIMITS, fieldValueInSi, frameContract, inputFieldContract, messageSequence,
  playbackTimeContract, scienceStateContract, simulationTimeContract, transformContract, workerMessageContract,
} from "./science";
import type { ContractResult, Direction, ScienceState } from "./science";
import { convertUnit } from "./units";

function roundTrip<T>(codec: { decode(text: string): ContractResult<T>; encode(value: T): ContractResult<string> }) {
  return (text: string): ContractResult<string> => {
    const decoded = codec.decode(text);
    return decoded.ok ? codec.encode(decoded.value) : decoded;
  };
}

const codecs: Record<string, (text: string) => ContractResult<string>> = {
  state: roundTrip(scienceStateContract),
  message: roundTrip(workerMessageContract),
  field: roundTrip(inputFieldContract),
  frame: roundTrip(frameContract),
  transform: roundTrip(transformContract),
  time: roundTrip(simulationTimeContract),
};

const samples: Record<string, { type: string; value: unknown }> = fixture.samples;
type Mutation = { name: string; base: string; raw?: string; path?: string; remove?: boolean; value?: unknown; error?: string };
const cases: readonly Mutation[] = fixture.cases;

function mutation(input: unknown, item: Mutation): string {
  if (item.raw !== undefined) return item.raw;
  const clone: unknown = structuredClone(input);
  const path = item.path?.split("/").slice(1) ?? [];
  const leaf = path.pop();
  if (!leaf) throw new Error("Invalid fixture path");
  let cursor = clone;
  for (const piece of path) cursor = (cursor as Record<string, unknown>)[piece];
  const parent = cursor as Record<string, unknown>;
  if (item.remove) delete parent[leaf];
  else parent[leaf] = item.value;
  return JSON.stringify(clone);
}

function errorCode<T>(value: ContractResult<T>): string | undefined {
  return value.ok ? undefined : value.error.code;
}

describe("shared Rust and TypeScript science vectors", () => {
  it.each(Object.entries(samples))("retains the numbers and fields in %s", (_name, sample) => {
    const codec = codecs[sample.type];
    if (!codec) throw new Error("Missing fixture codec");
    const result = codec(JSON.stringify(sample.value));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(JSON.parse(result.value)).toEqual(sample.value);
  });

  it.each(cases)("$name", (item) => {
    const sample = samples[item.base];
    const codec = sample && codecs[sample.type];
    if (!codec) throw new Error("Missing fixture codec");
    expect(errorCode(codec(mutation(sample.value, item)))).toBe(item.error);
  });

  it.each(fixture.normalizedUnits)("$from to $to ($value)", (item) => {
    const converted = convertUnit(item.value, item.from, item.to);
    if ("expected" in item && item.expected !== undefined) {
      expect(converted.ok).toBe(true);
      if (converted.ok) {
        const limit = Math.max(2e-12, 1e-12 * Math.max(Math.abs(item.expected), Math.abs(converted.value)));
        expect(Math.abs(converted.value - item.expected)).toBeLessThanOrEqual(limit);
      }
    } else {
      expect(converted.ok ? undefined : converted.code).toBe(item.error);
    }
  });

  it.each(fixture.sequences)("tracks $direction sequence without consuming rejected entries", (item) => {
    const guard = messageSequence("run-a", item.direction as Direction);
    if (!guard.ok) throw new Error("Fixture could not create guard");
    for (const step of item.steps) {
      expect(errorCode(guard.value.accept(step.value))).toBe("error" in step ? step.error : undefined);
    }
  });
});

describe("runtime boundary conditions", () => {
  it.each([NaN, Infinity, -Infinity])("rejects %s before serialization", (value) => {
    const valid = scienceStateContract.parse(fixture.samples.state.value);
    if (!valid.ok) throw new Error("Fixture is invalid");
    const state: ScienceState = { ...valid.value, position: [value, 0, 0] };
    expect(errorCode(scienceStateContract.encode(state))).toBe("INVALID_PAYLOAD");
  });

  it("limits raw JSON and rejects escaped or malformed strings", () => {
    expect(errorCode(workerMessageContract.decode(" ".repeat(SCIENCE_LIMITS.textBytes + 1)))).toBe("LIMIT_EXCEEDED");
    const invalidId = { ...fixture.samples.init.value, runId: "run-a\n" };
    expect(errorCode(workerMessageContract.parse(invalidId))).toBe("INVALID_ID");
    const state = { ...fixture.samples.rich.value, extensions: [{ modelId: "unicode", entries: [{ key: "value", value: "\ud800" }] }] };
    expect(errorCode(scienceStateContract.parse(state))).toBe("INVALID_PAYLOAD");
  });

  it("converts a declared display value and checks the canonical range", () => {
    const metadata = fixture.samples.field.value;
    expect(fieldValueInSi(metadata, 100, "cm")).toEqual({ ok: true, value: 1 });
    expect(errorCode(fieldValueInSi(metadata, 200, "cm"))).toBe("OUT_OF_RANGE");
    expect(errorCode(fieldValueInSi(metadata, 1500, "mm"))).toBe("INVALID_UNIT");
    expect(errorCode(fieldValueInSi(metadata, Infinity, "m"))).toBe("INVALID_PAYLOAD");
  });

  it("keeps playback time separate from scientific time", () => {
    expect(playbackTimeContract.parse({ playbackSeconds: 0 })).toEqual({ ok: true, value: { playbackSeconds: 0 } });
    expect(errorCode(playbackTimeContract.parse({ playbackSeconds: -1 }))).toBe("OUT_OF_RANGE");
    expect(errorCode(playbackTimeContract.parse(fixture.samples.time.value))).toBe("INVALID_PAYLOAD");
  });
});
