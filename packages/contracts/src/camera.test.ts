import { expect, it } from "vitest";
import { cameraLimits, cameraPixels, cameraTargets, defaultCamera, removeCameraPreset, resolveCamera, saveCameraPreset, validateCamera,
  visibleCameraCount } from "./camera";
import type { CameraContext, CameraPreset } from "./camera";
import type { VehicleResult } from "./vehicle";

function value<T>(result: VehicleResult<T>) {
  if (!result.ok) throw Error(result.issue.path);
  return result.value;
}

const intent = defaultCamera("camera-one", "side", "display");
const context: CameraContext = { frame: "display", targets: [
  { kind: "vehicle", id: "rocket", position: [0, 0, 0] },
  { kind: "part", id: "engine", partKind: "engine", position: [1, 0, -2] },
  { kind: "part", id: "booster", partKind: "booster", detached: true, position: [-1, 0, -2] },
  { kind: "facility", id: "pad", facilityKind: "pad", position: [0, 0, -3] },
  { kind: "facility", id: "catch", facilityKind: "catchTower", position: [3, 0, 2] },
] };

it("validates version, plane, frame, mode, numeric limits and target references", () => {
  const good = { ...intent, mode: "engine" as const, target: { kind: "part" as const, id: "engine" } };
  const accepted = value(validateCamera(good, context));
  expect(Object.isFrozen(accepted.pan)).toBe(true);
  expect(accepted.target).not.toBe(good.target);
  for (const fields of [{ version: 2 }, { view: "diagonal" }, { frame: "unknown" }, { mode: "control" }, { zoom: Infinity },
    { zoom: 0 }, { pan: [10000, 0] }, { pan: [0, NaN] }, { target: { kind: "part", id: "foreign" } }, { driver: false }]) {
    expect(validateCamera({ ...good, ...fields }, context).ok).toBe(false);
  }
});

it("keeps each saved camera independent and validates updates and limits without eviction", () => {
  let presets: readonly CameraPreset[] = [];
  for (let i = 0; i < cameraLimits.presets; i++) presets = value(saveCameraPreset(presets, intent, "View " + i)).presets;
  expect(saveCameraPreset(presets, intent, "Next")).toMatchObject({ ok: false, issue: { code: "limit" } });
  const chosen = presets[0]!.intent.id;
  const updated = value(saveCameraPreset(presets, { ...intent, zoom: 2, pan: [24, 11] }, "Updated", chosen));
  expect(updated.presets[0]).toMatchObject({ name: "Updated", intent: { id: chosen, zoom: 2, pan: [24, 11] } });
  expect(presets[0]?.intent.zoom).toBe(1);
  expect(updated.presets[1]).toBe(presets[1]);
  expect(removeCameraPreset(updated.presets, chosen)).toHaveLength(cameraLimits.presets - 1);
  expect(saveCameraPreset(presets, intent, "X", "missing").ok).toBe(false);
  expect(saveCameraPreset(presets, intent, "X".repeat(cameraLimits.name + 1), chosen).ok).toBe(false);
});

it("maps cinematic and automatic phases and uses fixed and manual alternatives", () => {
  const cinema = { ...intent, mode: "cinematic" as const };
  expect(resolveCamera(cinema, { ...context, phase: "countdown" })).toMatchObject({ mode: "pad", anchor: { id: "pad" } });
  expect(resolveCamera(cinema, { ...context, phase: "booster-separated" })).toMatchObject({ mode: "detached", anchor: { id: "booster" } });
  expect(resolveCamera(cinema, { ...context, phase: "recovery-contact", focusedFacility: "catch" }))
    .toMatchObject({ mode: "landing", anchor: { id: "catch" } });
  expect(resolveCamera({ ...cinema, auto: false, pan: [25, 7] }, { ...context, phase: "ascending" }))
    .toMatchObject({ mode: "free", pan: [25, 7] });
  expect(resolveCamera(cinema, { ...context, reducedMotion: true })).toMatchObject({ mode: "ground", notice: "motionLimited" });
  expect(resolveCamera({ ...cinema, mode: "auto" }, { ...context, phase: "ascending" })).toMatchObject({ anchor: { id: "rocket" } });
});

it("reports missing and unsupported targets without inventing a position or pose", () => {
  const target = { kind: "part" as const, id: "engine" };
  expect(cameraTargets("engine", context.targets).map(item => item.id)).toEqual(["engine"]);
  const mounted = { ...intent, projection: "perspective" as const, mode: "mounted" as const, target };
  expect(resolveCamera(mounted, context)).toMatchObject({ notice: "planar", anchor: { id: "engine" } });
  expect(resolveCamera(mounted, { ...context, targets: [] })).not.toHaveProperty("anchor");
  expect(resolveCamera(mounted, { ...context, targets: [] }).notice).toBe("targetMissing");
  const bodies = { frame: context.frame, targets: [
    { kind: "body" as const, id: "central", position: [0, 0, 0] as const },
    { kind: "body" as const, id: "outer", position: [1, 1, 0] as const },
  ] };
  expect(resolveCamera({ ...intent, mode: "orbit" }, bodies).notice).toBe("orbitMissing");
  expect(resolveCamera({ ...intent, mode: "orbit" }, { ...bodies, orbitalRecord: true }))
    .toMatchObject({ mode: "orbit", view: "top", fit: [[0, 0, 0], [1, 1, 0]] });
});

it("keeps the total pixel and memory allowance bounded across all view counts and narrow and Low modes", () => {
  for (const quality of ["low", "standard", "high"] as const) {
    for (let count = 1; count <= 4; count++) {
      const shown = visibleCameraCount(count, quality, false);
      expect(cameraPixels(quality, shown) * shown).toBeLessThanOrEqual(cameraLimits.pixels[quality]);
    }
  }
  expect(visibleCameraCount(4, "low", false)).toBe(1);
  expect(visibleCameraCount(4, "high", true)).toBe(1);
  expect(visibleCameraCount(6, "standard", false)).toBe(4);
});
