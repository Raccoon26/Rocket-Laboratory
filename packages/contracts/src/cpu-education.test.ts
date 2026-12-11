import { describe, expect, it } from "vitest";
import { CPU_VERSION, cpuResponse, validConfig } from "./cpu";
import type { CpuResponse, Snapshot } from "./cpu";
import type { ScienceState } from "./science";

function response() {
  const science = {
    version: 1, stateId: "body-a-1", bodyId: "body-a", runId: "sample", seq: 1, frameId: "education-inertial",
    time: { version: 1, epochId: "education-epoch", scale: "simulation", seconds: 0.01,
      validSeconds: { min: 0, max: 64, minInclusive: true, maxInclusive: true }, outputSeq: 1, eventSeq: 0 },
    position: [-0.75, -0.01, 0], velocity: [0.01, -0.75, 0], verification: "LIMITED",
    units: { position: "m", velocity: "m/s" },
    extensions: [{ modelId: "education.kepler-orbit", entries: [{ key: "modelVersion", value: 1 }] }],
  } satisfies ScienceState;
  const last = { science, values: [-0.75, -0.01], attempts: 1, accepted: 1, rejected: 0, rhs: 4, eventEvaluations: 0,
    maxAcceptedError: null, lastError: null, eventId: null, interpolated: false,
    education: { modelId: "education.kepler-orbit", modelVersion: 1, companion: {
      ...science, stateId: "body-b-1", bodyId: "body-b", position: [0.25, 0.01, 0], velocity: [-0.01, 0.25, 0],
      time: { ...science.time, validSeconds: { ...science.time.validSeconds } },
    }, componentErrors: null, workMs: 0.1, wireBytes: 1520, memoryBytes: 2_097_152 },
  } satisfies Snapshot;
  return {
    protocolVersion: CPU_VERSION, runId: "sample", commandId: "c3", seq: 5,
    body: { kind: "snapshot", state: "RUNNING", last },
  } satisfies CpuResponse;
}

describe("registered educational CPU messages", () => {
  it("accepts explicit fixture IDs and rejects inherited or dynamic fixtures", () => {
    const common = { method: "fixed", end: 2, step: 0.01, min: 0, max: 0, absolute: 0, relative: 0, attempts: 1000, rhs: 10_000 };
    expect(validConfig({ ...common, fixture: "elliptic-orbit" })).toBe(true);
    expect(validConfig({ ...common, fixture: "oscillator" })).toBe(true);
    for (const fixture of ["constructor", "__proto__", "custom"]) expect(validConfig({ ...common, fixture })).toBe(false);
  });

  it("requires coherent physical companion state, validation scope, and bounded payloads", () => {
    const baseline = response();
    const last = baseline.body.last;
    expect(cpuResponse(baseline)).toEqual(baseline);
    for (const change of [
      { ...last.education, wireBytes: 4097 },
      { ...last.education, memoryBytes: 16 * 1024 * 1024 + 1 },
      { ...last.education, companion: null },
      { ...last.education, companion: { ...last.education.companion, runId: "elsewhere" } },
      { ...last.education, companion: { ...last.education.companion, bodyId: "body-a" } },
      { ...last.education, companion: { ...last.education.companion, verification: "VALIDATED" } },
      { ...last.education, companion: { ...last.education.companion, time: {
        ...last.education.companion.time, validSeconds: { ...last.education.companion.time.validSeconds, max: 63 },
      } } },
    ]) {
      expect(cpuResponse({ ...baseline, body: { ...baseline.body, last: { ...last, education: change } } })).toBeNull();
    }
  });
});
