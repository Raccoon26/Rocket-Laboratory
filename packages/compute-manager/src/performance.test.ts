import { describe, expect, it } from "vitest";
import { squaredNorm } from "@rocket-laboratory/contracts/synthetic";
import { accuracyId, engineVersions, validateRequest } from "./contracts";
import type { Capabilities, TaskRequest } from "./contracts";
import { endToEnd, validPerformance } from "./performance";
import type { PairedPerformance } from "./performance";
import { decide, EligibilityRegistry } from "./policy";
import type { Eligibility } from "./policy";

const pair = { scalarMs: 10, candidateMs: 3 };
const block = (value = pair) => Array.from({ length: 6 }, () => ({ ...value }));
const measured = (changes: Partial<PairedPerformance> = {}): PairedPerformance => ({
  basis: "paired-end-to-end", provenance: "local-measurement", rows: 3, lowSpec: false, session: "fixture-session",
  observedAtMs: 0, expiresAtMs: 3_600_000, timerUncertaintyMs: 0.1, blocks: [block(), block()],
  coldExtraSamplesMs: [1, 2], ...changes,
});
const binding = { key: "mock-device", epoch: 1, generation: 1 };
const capabilities: Capabilities = { environmentKey: "fixture-browser", qualificationSession: "fixture-session",
  cpu: true, gpuApi: true, gpuStatus: "ready", gpuDevice: binding, simdCandidate: true, poolCandidate: true };
const request: TaskRequest = { protocolVersion: 1, runId: "fixture", taskId: "test", inputId: "test", kind: "synthetic-batch",
  kernel: squaredNorm, kernelVersion: 1, inputSchemaVersion: 1, accuracyId, priority: "normal", precision: "f32",
  timeoutMs: 2000, allowCpuFallback: true, input: new Float64Array([3, -8, 0, 4, 15, -7]) };
const metadata = validateRequest(request)!;

function record(changes: Partial<Eligibility> = {}): Eligibility {
  return { id: "test-evidence", path: "gpu", approval: "product", state: "approved",
    environmentKey: capabilities.environmentKey, engineVersion: engineVersions.gpu, kernel: squaredNorm, kernelVersion: 1,
    inputSchemaVersion: 1, precision: "f32", binding, accuracy: { id: accuracyId, passed: true, evidence: "unit test data" },
    range: { minRows: 1, maxRows: 65_536, minNonzeroMagnitude: 2 ** -60, maxMagnitude: 2 ** 60, allowZero: true },
    performance: measured(), ...changes };
}

describe("paired end-to-end performance gate", () => {
  it("requires both thresholds, valid paired sampling, and cold evidence when entering a cold route", () => {
    expect(endToEnd(measured(), true)).toBeCloseTo(3.1);
    expect(endToEnd(measured(), false)).toBeCloseTo(5.1);
    expect(endToEnd(measured({ coldExtraSamplesMs: null }), false)).toBe(Infinity);
    expect(endToEnd(measured({ coldExtraSamplesMs: [1, 8] }), false)).toBe(Infinity);
    for (const slow of [{ scalarMs: 0.6, candidateMs: 0.4 }, { scalarMs: 10, candidateMs: 8.6 }]) {
      expect(endToEnd(measured({ blocks: [block(slow), block(slow)] }), true)).toBe(Infinity);
    }
    expect(validPerformance(measured({ blocks: [block()] }))).toBe(false);
    expect(validPerformance(measured({ blocks: [block(), block().slice(1)] }))).toBe(false);
    expect(validPerformance(measured({ coldExtraSamplesMs: [2] }))).toBe(false);
    expect(validPerformance(measured({ timerUncertaintyMs: NaN }))).toBe(false);
  });

  it("rejects volatile evidence despite a fast median or apparent bare timer win", () => {
    const mixed = block();
    mixed[0] = { scalarMs: 10, candidateMs: 20 };
    mixed[1] = { scalarMs: 10, candidateMs: 20 };
    expect(endToEnd(measured({ blocks: [block(), mixed] }), true)).toBe(Infinity);
    expect(endToEnd(measured({ timerUncertaintyMs: 4 }), true)).toBe(Infinity);
    const separated = [{ scalarMs: 5, candidateMs: 2 }, { scalarMs: 5, candidateMs: 2 },
      ...Array.from({ length: 4 }, () => ({ scalarMs: 50, candidateMs: 20 }))];
    expect(endToEnd(measured({ blocks: [separated, separated] }), true)).toBe(Infinity);
  });

  it("matches exact batch, session, low-spec setting, browser and device generation and expires at its boundary", () => {
    const registry = new EligibilityRegistry([record()]);
    expect(registry.matching("gpu", "product", capabilities, metadata, 1)).toHaveLength(1);
    for (const overrides of [{ qualificationSession: "next-session" }, { environmentKey: "other-browser" }, { lowSpec: true },
      { gpuDevice: { ...binding, generation: 2 } }, { gpuDevice: { ...binding, epoch: 2 } }]) {
      expect(registry.matching("gpu", "product", { ...capabilities, ...overrides }, metadata, 1)).toEqual([]);
    }
    expect(registry.matching("gpu", "product", capabilities, metadata, 3_600_000)).toEqual([]);
    expect(registry.matching("gpu", "product", capabilities, metadata, -1)).toEqual([]);
    const twoRows = validateRequest({ ...request, input: new Float64Array([3, 0, 4, 0]) })!;
    expect(registry.matching("gpu", "product", capabilities, twoRows, 1)).toEqual([]);
  });

  it("rejects summarized test timings for product and does not promote a diagnostic fixture", () => {
    expect(() => new EligibilityRegistry([record({ performance: { basis: "end-to-end", samples: 12,
      scalarMs: 10, candidateMs: 1, coldExtraMs: 1 } })])).toThrow("Invalid eligibility record");
    const fixture = new EligibilityRegistry([record({ approval: "diagnostic" })]);
    expect(fixture.matching("gpu", "product", capabilities, metadata, 1)).toEqual([]);
  });

  it("rejects a changed engine version, schema, tolerance ID or precision before routing", () => {
    const badEntries = [
      { ...record(), engineVersion: "old-engine" }, { ...record(), inputSchemaVersion: 2 }, { ...record(), kernelVersion: 2 },
      { ...record(), accuracy: { id: "old-reference", passed: true, evidence: "old" } }, { ...record(), precision: "f64" },
    ];
    for (const entry of badEntries) expect(() => new EligibilityRegistry([entry as Eligibility])).toThrow("Invalid eligibility record");
  });

  it("applies cold evidence and accuracy separately from API support and warm performance", () => {
    const noCold = new EligibilityRegistry([record({ performance: measured({ coldExtraSamplesMs: null }) })]);
    const cold = { ...capabilities, gpuDevice: null, gpuStatus: "unprobed" } as const;
    const route = (registry: EligibilityRegistry, context: Capabilities) =>
      decide("auto", "product", metadata, context, registry, false, true, null);
    expect(route(noCold, capabilities).path).toBe("gpu");
    expect(route(noCold, cold)).toMatchObject({ path: "scalar", reason: "NO_GPU_ADVANTAGE" });
    expect(route(new EligibilityRegistry([record()]), cold).path).toBe("gpu");
    const unchecked = record({ accuracy: { ...record().accuracy, passed: false } });
    expect(route(new EligibilityRegistry([unchecked]), capabilities).path).toBe("scalar");
  });
});
