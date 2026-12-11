import { expect, it } from "vitest";
import { captureLaunchVehicle, launchBounds, launchEffectBudget, launchMoment, launchSource, prepareLaunch, updateLaunch } from "./launch";
import type { LaunchScenario } from "./launch";
import type { VehicleResult } from "./vehicle";
import { vehicleFixture } from "./vehicle-fixtures";
import { buildAssemblyScene } from "./vehicle-scene";

function accepted<T>(result: VehicleResult<T>) {
  if (!result.ok) throw new Error(result.issue.path + " " + result.issue.code);
  return result.value;
}

function running(scenario: LaunchScenario = "ascent") {
  const created = prepareLaunch(accepted(captureLaunchVehicle(vehicleFixture("catalog"))), scenario);
  const ready = updateLaunch(created, { sessionId: created.id, type: "prepared" });
  return updateLaunch(ready, { sessionId: ready.id, type: "start" });
}

it.each(["single", "catalog"] as const)("captures the confirmed %s exterior and keeps its reference immutable", example => {
  const design = vehicleFixture(example);
  const original = JSON.stringify(design);
  const captured = accepted(captureLaunchVehicle(design));
  expect(captured.scene).toEqual(buildAssemblyScene(design));
  expect(captured.scene).toMatchObject({ designId: design.designId, visualRevision: design.visualRevision });
  expect(Object.isFrozen(captured.scene.parts[1]?.appearance?.vertices)).toBe(true);
  expect(captured.scene.parts[1]?.appearance).not.toBe(design.visual.parts[1]?.appearance);
  const next = { ...design, visualRevision: design.visualRevision + 1, name: "New" };
  expect(captured.scene.visualRevision).not.toBe(next.visualRevision);
  expect(JSON.stringify(design)).toBe(original);
});

it("rejects hidden-only or invalid assemblies before creating a scene", () => {
  const design = vehicleFixture("single");
  const hidden = { ...design, visual: { ...design.visual, parts: design.visual.parts.map(part => ({ ...part, visible: false })) } };
  expect(captureLaunchVehicle(hidden)).toMatchObject({ ok: false, issue: { path: "launch.visible" } });
  expect(captureLaunchVehicle({ ...design, visualRevision: -1 }).ok).toBe(false);
});

it("advances through every fictional event once, even across a gap between frames", () => {
  const started = running();
  const time = (elapsedMs: number) => ({ sessionId: started.id, type: "tick", elapsedMs }) as const;
  const finish = updateLaunch(started, time(Number.MAX_SAFE_INTEGER));
  expect(finish.phase).toBe("completed");
  expect(finish.events.map(event => event.kind)).toEqual(["preparing", "ready", "countdown", "ignition", "departure", "ascending", "completed"]);
  expect(finish.events.map(event => event.sceneMs)).toEqual(finish.events.map(event => event.sceneMs).toSorted((a, b) => a - b));
  for (const [index, event] of finish.events.entries()) {
    expect(event).toMatchObject({ source: launchSource, version: 1, id: started.id + "/" + (index + 1),
      sessionId: started.id, sequence: index + 1 });
  }
  expect(finish.events.length).toBeLessThanOrEqual(launchBounds.events);
  expect(new TextEncoder().encode(JSON.stringify(finish.events)).length).toBeLessThan(launchBounds.eventBytes);
  expect(launchMoment(finish)).toMatchObject({ lift: 1, plume: 0 });
  expect(updateLaunch(finish, time(9000))).toBe(finish);
});

it.each(["ignition-failed", "departure-failed"] as const)("ends the %s story at its authored event", scenario => {
  const started = running(scenario);
  const failed = updateLaunch(started, { sessionId: started.id, type: "tick", elapsedMs: launchBounds.visualMs });
  expect(failed.phase).toBe("failed");
  expect(failed.events.at(-1)).toMatchObject({ kind: "failed", reason: scenario });
  expect(failed.events.some(event => event.kind === "ascending")).toBe(false);
  expect(failed.events.some(event => event.kind === "departure")).toBe(scenario === "departure-failed");
  expect(launchMoment(failed).plume).toBe(0);
});

it("deduplicates commands, ignores stale IDs and rejects invalid or decreasing clocks", () => {
  const first = running();
  const next = running();
  expect(first.id).not.toBe(next.id);
  expect(updateLaunch(next, { sessionId: first.id, type: "tick", elapsedMs: 3000 })).toBe(next);
  for (const command of [{ type: "start" }, { type: "prepared" }, { type: "tick", elapsedMs: NaN },
    { type: "tick", elapsedMs: Infinity }, { type: "tick", elapsedMs: -1 }] as const) {
    expect(updateLaunch(next, { ...command, sessionId: next.id })).toBe(next);
  }
  const updated = updateLaunch(next, { type: "tick", sessionId: next.id, elapsedMs: 1234.56 });
  expect(updated.elapsedMs).toBe(1234);
  expect(updateLaunch(updated, { type: "tick", sessionId: next.id, elapsedMs: 1111 })).toBe(updated);
});

it.each(["cancel", "stop", "display-error"] as const)("records %s and freezes the previously reached time", type => {
  const current = running();
  const checkpoint = updateLaunch(current, { type: "tick", elapsedMs: 1234, sessionId: current.id });
  const closed = updateLaunch(checkpoint, { type, sessionId: checkpoint.id });
  expect(closed.events.at(-1)).toMatchObject({ sceneMs: 1234, kind: { cancel: "canceled", stop: "stopped", "display-error": "display-error" }[type] });
  expect(updateLaunch(closed, { type: "tick", elapsedMs: 8000, sessionId: current.id })).toBe(closed);
});

it("keeps the scripted stage movement independent of the assembly and clamps effects", () => {
  const a = running();
  const fresh = prepareLaunch(accepted(captureLaunchVehicle(vehicleFixture("stack"))), "ascent");
  const ready = updateLaunch(fresh, { type: "prepared", sessionId: fresh.id });
  const b = updateLaunch(ready, { type: "start", sessionId: fresh.id });
  expect(launchMoment(updateLaunch(a, { type: "tick", elapsedMs: 6300, sessionId: a.id })))
    .toEqual(launchMoment(updateLaunch(b, { type: "tick", elapsedMs: 6300, sessionId: b.id })));
  expect((["low", "standard", "high"] as const).map(quality => launchEffectBudget(quality, "full"))).toEqual([8, 18, 36]);
  expect(launchEffectBudget("high", "off")).toBe(0);
  expect(launchEffectBudget("low", "reduced")).toBe(6);
});
