import { expect, it } from "vitest";
import { captureLaunchVehicle, launchBounds, launchDuration, launchMoment, prepareLaunch, updateLaunch } from "./launch";
import type { LaunchSession } from "./launch";
import { captureRecovery, recoveryFacilities, recoveryScenarios } from "./recovery";
import type { RecoveryScenario } from "./recovery";
import { captureSpaceport, createFacility, createSpaceport } from "./spaceport";
import type { VehicleResult } from "./vehicle";
import { vehicleFixture } from "./vehicle-fixtures";

function value<T>(result: VehicleResult<T>) {
  if (!result.ok) throw new Error(result.issue.path);
  return result.value;
}
const initialView = { view: "side", quality: "standard", theme: "dark", hiddenLayers: [] } as const;
const vehicle = value(captureLaunchVehicle(vehicleFixture("catalog")));
const site = createSpaceport("Review");
const command = (session: LaunchSession, type: "prepared" | "start" | "hold" | "resume" | "stop" | "cancel" | "display-error") =>
  updateLaunch(session, { sessionId: session.id, type });
const tick = (session: LaunchSession, elapsedMs: number) => updateLaunch(session, { sessionId: session.id, type: "tick", elapsedMs });

function prepare(scenario: RecoveryScenario) {
  const kind = recoveryFacilities[scenario][0];
  const facilities = kind ? [{ ...createFacility(kind, [2, 3, 4]), id: "D".repeat(64) }] : [];
  const spaceport = value(captureSpaceport({ ...site, facilities }, false));
  const recovery = value(captureRecovery(scenario, vehicle.scene, spaceport));
  return prepareLaunch(vehicle, scenario, { spaceport, recovery, initialView });
}

it.each(recoveryScenarios.filter(key => key !== "recovery-failed"))("completes %s with bounded, ordered, fictional events", scenario => {
  const started = command(command(prepare(scenario), "prepared"), "start");
  const done = tick(started, 99_000);
  expect(done.phase).toBe("completed");
  expect(done.elapsedMs).toBe(launchDuration(scenario));
  expect(done.events.every((event, index) => event.sequence === index + 1 && event.source === "fictional-scene")).toBe(true);
  expect(done.events.map(event => event.sceneMs)).toEqual(done.events.map(event => event.sceneMs).toSorted((a, b) => a - b));
  for (const event of done.events) {
    if (event.partId) expect(vehicle.scene.parts.some(part => part.id === event.partId)).toBe(true);
    if (event.facilityId) expect(done.setup?.spaceport.design.facilities.some(item => item.id === event.facilityId)).toBe(true);
  }
  expect(launchMoment(done).recovery?.scenario).toBe(scenario);
  if (scenario === "transport") expect(done.events.some(event => event.kind === "recovery-transport")).toBe(true);
  else expect(done.events.some(event => event.kind === "reentry")).toBe(true);
  if (scenario !== "reentry" && scenario !== "transport") expect(launchMoment(done).recovery?.contact).toBe(true);
});

it("requires a matching visible facility and captures the location without modifying the assembly or original layout", () => {
  const hidden = { ...createFacility("seaPlatform"), visible: false };
  const target = createFacility("landingShip", [2, 3, 4]);
  expect(captureRecovery("deck", vehicle.scene, value(captureSpaceport({ ...site, facilities: [hidden] }, false))))
    .toMatchObject({ ok: false, issue: { path: "recovery.facility" } });
  const original = { ...site, facilities: [hidden, target] };
  const frozen = value(captureSpaceport(original, false));
  const recovery = value(captureRecovery("deck", vehicle.scene, frozen));
  expect(recovery.facility).toMatchObject({ id: target.id, anchor: [2, 3, 4 + target.size[2] / 2] });
  expect(recovery.equipmentId).toBeTruthy();
  expect(Object.isFrozen(recovery.facility?.anchor)).toBe(true);
  expect(frozen.design.facilities).not.toBe(original.facilities);
});

it("keeps the final position and reason on failure, stop and display loss, and rejects stale commands", () => {
  const session = command(command(prepare("recovery-failed"), "prepared"), "start");
  const failed = tick(session, 90_000);
  expect(failed.events.at(-1)).toMatchObject({ kind: "failed", reason: "recovery-failed" });
  expect(launchMoment(failed).recovery?.contact).toBe(false);
  expect(command(session, "cancel").phase).toBe("canceled");
  const moving = tick(session, 5500);
  const paused = command(moving, "hold");
  expect(tick(paused, 90_000)).toBe(paused);
  expect(command(paused, "resume").elapsedMs).toBe(moving.elapsedMs);
  for (const type of ["stop", "display-error"] as const) {
    const ended = command(paused, type);
    expect(ended.elapsedMs).toBe(moving.elapsedMs);
    expect(tick(ended, 90_000)).toBe(ended);
  }
  const restarted = prepare("land");
  expect(updateLaunch(restarted, { type: "tick", elapsedMs: 9000, sessionId: session.id })).toBe(restarted);
});

it("retains terminal events at the cap with maximum-length facility and part references", () => {
  const setup = prepare("tower-capture");
  const created = prepareLaunch(vehicle, "tower-capture", { ...setup.setup!, recovery: { ...setup.setup!.recovery!,
    equipmentId: "E".repeat(64), shieldId: "S".repeat(64), hookId: "H".repeat(64) } });
  let paused = command(command(created, "prepared"), "start");
  for (let i = 0; i < 5; i++) paused = command(command(paused, "hold"), "resume");
  const done = tick(paused, 99_000);
  expect(done.events).toHaveLength(launchBounds.events);
  expect(done.events.at(-1)?.kind).toBe("event-limit");
  expect(launchMoment(done).recovery?.contact).toBe(false);
  expect(new TextEncoder().encode(JSON.stringify(done.events)).length).toBeLessThan(launchBounds.eventBytes);
  let readyToFinish = command(command(created, "prepared"), "start");
  for (let i = 0; i < 3; i++) readyToFinish = command(command(readyToFinish, "hold"), "resume");
  const completed = tick(readyToFinish, 99_000);
  expect(completed.phase).toBe("completed");
  expect(completed.events.at(-2)).toMatchObject({ kind: "recovery-secured", partId: "H".repeat(64), facilityId: "D".repeat(64) });
  expect(new TextEncoder().encode(JSON.stringify(completed.events)).length).toBeLessThan(launchBounds.eventBytes);
});
