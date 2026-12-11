import { describe, expect, it } from "vitest";
import type { FrameDefinition, ScienceState } from "@rocket-laboratory/contracts/science";
import type { View } from "@rocket-laboratory/contracts/render";
import { bufferSize, gridPositions, maxGridLines, move, project, qualities, scale, scaleLabel, zoom } from "./projection";
import { maxObjects, SnapshotConsumer } from "./scene";

const size = { width: 800, height: 400 };
const camera = { x: 0, y: 0, zoom: 10 };
const frame = { version: 1, frameId: "inertial", originId: "origin", axes: ["x", "y", "z"],
  handedness: "right", positionUnit: "m" } as const satisfies FrameDefinition;
function state(seq = 0, runId = "a"): ScienceState {
  return {
    version: 1, stateId: "particle-" + seq, bodyId: "particle", runId, seq, frameId: frame.frameId,
    time: { version: 1, epochId: "epoch", scale: "simulation", seconds: seq, outputSeq: seq, eventSeq: 0,
      validSeconds: { min: 0, max: 50, minInclusive: true, maxInclusive: true } },
    position: [2, 3, 5], velocity: [0, 1, 2], units: { position: "m", velocity: "m/s" }, verification: "LIMITED",
  };
}

describe("orthographic projection in CSS pixels", () => {
  it.each([
    ["side", { x: 420, y: 150 }], ["front", { x: 430, y: 150 }], ["top", { x: 420, y: 170 }],
  ] as const)("maps %s using independent screen coordinates", (view, expected) => {
    expect(project([2, 3, 5], view, size, camera)).toEqual(expected);
    expect(project([0, 0, 0], view, size, camera)).toEqual({ x: 400, y: 200 });
  });

  it("preserves metres per pixel and pan under aspect changes", () => {
    const adjusted = zoom(move(camera, -45, 20), 2);
    const tall = { width: 320, height: 720 };
    expect(project([2, 0, 5], "side", tall, adjusted)).toEqual({ x: 155, y: 280 });
    expect(project([1, 0, 4], "side", tall, adjusted)).toEqual({ x: 135, y: 300 });
  });

  it("rejects nonfinite coordinates even in the hidden dimension and handles tiny or offscreen values", () => {
    expect(project([0, Infinity, 5], "side", size, camera)).toBeNull();
    expect(project([1e308, 2, 3], "top", size, camera)).toBeNull();
    expect(project([1e30, 2, 3], "top", size, camera)!.x).toBeCloseTo(1e31, -17);
    expect(project([1e-5, 0, -2e-5], "side", size, camera)).toEqual({ x: 400.0001, y: 200.0002 });
    expect(move(camera, NaN, 9)).toBe(camera);
    expect(zoom(camera, -1)).toBe(camera);
    expect(zoom(camera, Infinity)).toBe(camera);
    expect(zoom(camera, 1e100).zoom).toBe(1e9);
    expect(zoom(camera, 1e-100).zoom).toBe(1e-9);
    expect(move(camera, 1e10, -1e10)).toMatchObject({ x: 1e6, y: -1e6 });
  });

  it("derives scale and grid distances from an independent metre/pixel ratio", () => {
    expect(scale(12, 100, false)).toEqual({ metres: 5, pixels: 60 });
    expect(scale(12, 100, true)).toEqual({ metres: 10, pixels: 120 });
    expect(scaleLabel(25_000)).toBe("25 km");
    expect(scaleLabel(0.004)).toBe("4 mm");
    expect(gridPositions(-35, 20, 65)).toEqual([5, 25, 45, 65]);
    expect(gridPositions(20, 1e-8, 1e8)).toHaveLength(maxGridLines);
    expect(gridPositions(20, NaN, 100)).toEqual([]);
  });

  it.each(["low", "standard", "high"] as const)("caps %s backing stores", quality => {
    for (const geometry of [{ width: 9000, height: 8000 }, { width: 200, height: 8000 }]) {
      const pixels = bufferSize(geometry, 4, quality);
      expect(pixels.width * pixels.height).toBeLessThanOrEqual(qualities[quality].pixels);
      expect(Math.max(pixels.width, pixels.height)).toBeLessThanOrEqual(4096);
    }
    expect(bufferSize(size, 4, quality).width).toBe(Math.floor(800 * qualities[quality].dpr));
    expect(bufferSize({ width: NaN, height: 1 }, 2, quality)).toEqual({ width: 0, height: 0 });
  });
});

describe("bounded read-only snapshots", () => {
  it("copies only display fields and retains exactly two accepted samples", () => {
    const scene = new SnapshotConsumer();
    const original = state();
    Object.freeze(original.position);
    Object.freeze(original);
    expect(scene.begin("a", frame)).toBe(true);
    expect(scene.receive({ states: [original], eventId: null })).toBe(true);
    expect(scene.latest?.bodies[0]?.position).not.toBe(original.position);
    expect(scene.latest?.bodies[0]?.position).toEqual([2, 3, 5]);
    expect(scene.receive({ states: [state(3)], eventId: null })).toBe(true);
    expect(scene.receive({ states: [state(4)], eventId: 2 })).toBe(true);
    expect(scene.latest?.seq).toBe(4);
    expect(scene.previous?.seq).toBe(3);
    expect(scene.latest?.eventId).toBe(2);
  });

  it("rejects stale, invalid, mixed-frame or mixed-time samples without replacing the last approved state", () => {
    const scene = new SnapshotConsumer();
    expect(scene.begin("a", { ...frame, handedness: "left" })).toBe(false);
    expect(scene.begin("a", frame)).toBe(true);
    expect(scene.receive({ states: [state(2)], eventId: 1 })).toBe(true);
    const current = scene.latest;
    const good = state(3);
    for (const value of [state(2), state(1), state(3, "b"), { ...good, frameId: "other" },
      { ...good, position: [0, 0, NaN] as const }, { ...good, time: { ...good.time, epochId: "other" } }]) {
      expect(scene.receive({ states: [value], eventId: null })).toBe(false);
    }
    expect(scene.receive({ states: [good], eventId: -1 })).toBe(false);
    expect(scene.receive({ states: [good, { ...state(4), bodyId: "other" }], eventId: null })).toBe(false);
    expect(scene.receive({ states: [good, good], eventId: null })).toBe(false);
    expect(scene.receive({ states: Array.from({ length: maxObjects + 1 }, () => good), eventId: null })).toBe(false);
    expect(scene.latest).toBe(current);
  });

  it("shows the last sample across gaps and event boundaries without inventing a position", () => {
    const scene = new SnapshotConsumer();
    scene.begin("a", frame);
    scene.receive({ states: [state(2)], eventId: null });
    const good = state(5);
    const next = { ...good, time: { ...good.time, eventSeq: 1 }, position: [8, 6, 7] as const };
    expect(scene.receive({ states: [next], eventId: 9 })).toBe(true);
    for (const view of ["side", "front", "top"] as const satisfies readonly View[]) {
      expect(project(scene.latest!.bodies[0]!.position, view, size, camera))
        .toEqual(project(next.position, view, size, camera));
    }
    scene.finish();
    expect(scene.receive({ states: [state(6)], eventId: null })).toBe(false);
    expect(scene.latest?.seq).toBe(5);
    scene.begin("b", frame);
    expect(scene.latest).toBeNull();
    expect(scene.receive({ states: [state(8)], eventId: null })).toBe(false);
    expect(scene.receive({ states: [state(0, "b")], eventId: null })).toBe(true);
    scene.reset();
    expect(scene.latest).toBeNull();
    expect(scene.previous).toBeNull();
  });
});
