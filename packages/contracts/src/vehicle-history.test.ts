import { expect, it } from "vitest";
import { editAssembly, startAssemblyHistory, travelAssembly } from "./assembly-editor";
import { experimentCatalog } from "./experiment-catalog";
import { captureLaunchVehicle, launchDuration, prepareLaunch, updateLaunch } from "./launch";
import type { LaunchScenario, LaunchSession } from "./launch";
import { captureRecovery, isRecoveryScenario } from "./recovery";
import { captureSpaceport, createSpaceport } from "./spaceport";
import { cloneVehicle } from "./vehicle";
import type { VehicleResult } from "./vehicle";
import {
  emptyVehicleHistory, historyExterior, historyFacility, matchingRuns, missionTotals, recordMission, recordService,
  refreshVehicleHistory, restoreMissionExterior, vehicleHistoryLimits,
} from "./vehicle-history";
import type { ServiceRequest } from "./vehicle-history";
import type { LinkedRun } from "./science-link";
import { vehicleFixture } from "./vehicle-fixtures";

function value<T>(result: VehicleResult<T>) {
  if (!result.ok) throw new Error(result.issue.path + ": " + result.issue.code);
  return result.value;
}

const rocket = vehicleFixture("catalog");
const port = value(captureSpaceport(createSpaceport("Session site", "plain")));
const view = { view: "side", quality: "standard", theme: "dark", hiddenLayers: [] } as const;
const send = (session: LaunchSession, type: "prepared" | "start" | "stop" | "cancel") => updateLaunch(session, { type, sessionId: session.id });

function ready(scenario: LaunchScenario, design = rocket) {
  const vehicle = value(captureLaunchVehicle(design));
  const recovery = isRecoveryScenario(scenario) ? value(captureRecovery(scenario, vehicle.scene, port)) : null;
  return send(prepareLaunch(vehicle, scenario, { initialView: view, spaceport: port, ...(recovery && { recovery }) }), "prepared");
}

function finished(scenario: LaunchScenario, design = rocket) {
  const session = send(ready(scenario, design), "start");
  return updateLaunch(session, { type: "tick", sessionId: session.id, elapsedMs: launchDuration(scenario) });
}

const request: ServiceRequest = { kind: "inspection", memo: "Check the display", missionId: null, partId: "engine", experiment: null };

it("keeps identity through renames, preserves old revisions, and starts a new history for a duplicate", () => {
  const old = finished("ascent");
  const initial = value(recordMission(emptyVehicleHistory(), old));
  const changed = value(editAssembly(rocket, { type: "metadata", name: "Next name", identifier: "R-A" })).design;
  const updated = refreshVehicleHistory(initial, changed);
  expect(updated.vehicles[0]).toMatchObject({ designId: rocket.designId, name: "Next name", identifier: "R-A",
    visualRevision: rocket.visualRevision + 1, firstUsedAt: old.preparedAt });
  expect(historyExterior(updated, rocket)).toEqual(rocket);
  const copy = value(cloneVehicle(changed, "Copy"));
  expect(copy.designId).not.toBe(rocket.designId);
  expect(copy.visualRevision).toBe(1);
  const result = value(recordMission(updated, finished("ascent", copy)));
  expect(result.vehicles.map(item => [item.designId, item.missions.length])).toEqual([[rocket.designId, 1], [copy.designId, 1]]);
  expect(result.vehicles[1]?.missions[0]?.previousMissionId).toBeNull();
  expect(value(recordMission(result, old))).toBe(result);
});

it("counts takeoff and completed recovery separately, links one reuse per recovery, and retains canceled and stopped outcomes", () => {
  const scenarios = [send(ready("ascent"), "cancel"), send(send(ready("ascent"), "start"), "stop"),
    finished("ignition-failed"), finished("departure-failed"), finished("splash"), finished("ascent"), finished("ascent")];
  const journal = scenarios.reduce((current, session) => value(recordMission(current, session)), emptyVehicleHistory());
  const entry = journal.vehicles[0]!;
  expect(missionTotals(entry.missions)).toEqual({ missions: 7, launches: 3, recoveries: 1, reuses: 1 });
  expect(entry.firstUsedAt).toBe(scenarios[1]?.preparedAt);
  expect(entry.missions.map(item => item.outcome)).toEqual(["canceled", "stopped", "failed", "failed", "completed", "completed", "completed"]);
  expect(entry.missions[5]?.reuseAfterId).toBe(scenarios[4]?.id);
  expect(entry.missions[6]?.reuseAfterId).toBeNull();
  expect(journal.exteriors).toHaveLength(1);
  expect(journal.facilities).toHaveLength(1);
  expect(historyFacility(journal, port.design)).toEqual(port.design);
  expect(entry.missions[4]?.events).not.toBe(scenarios[4]?.events);
  expect(Object.isFrozen(entry.missions[4]?.events[0])).toBe(true);
});

it("records inspection and maintenance without revision changes and replaces a part atomically through assembly history", () => {
  const initial = startAssemblyHistory(rocket);
  const inspection = value(recordService(emptyVehicleHistory(), initial, request));
  expect(inspection.assembly).toBe(initial);
  const maintenance = value(recordService(inspection.history, initial, { ...request, kind: "maintenance" }));
  expect(maintenance.entry.beforeRevision).toBe(maintenance.entry.afterRevision);
  const replaced = value(recordService(maintenance.history, initial, { ...request, kind: "replacement", memo: "" }));
  expect(replaced.assembly.present.visualRevision).toBe(rocket.visualRevision + 1);
  expect(replaced.assembly.present.designId).toBe(rocket.designId);
  expect(replaced.assembly.present.visual.parts.find(item => item.id === replaced.entry.replacementId)?.kind).toBe("engine");
  expect(replaced.assembly.present.visual.parts.some(item => item.id === "engine")).toBe(false);
  expect(replaced.history.exteriors[0]).toEqual(rocket);
  expect(replaced.entry).toMatchObject({ partId: "engine", kind: "replacement", beforeRevision: rocket.visualRevision });
  const back = value(travelAssembly(replaced.assembly, "undo"));
  expect(back.present.visualRevision).toBe(rocket.visualRevision + 2);
  expect(back.present.visual.parts).toEqual(rocket.visual.parts);
  expect(replaced.history.vehicles[0]?.service).toHaveLength(3);
});

it("rewires a replaced part's children and slots without changing the original assembly", () => {
  const design = vehicleFixture("single");
  const base = startAssemblyHistory(design);
  const result = value(recordService(emptyVehicleHistory(), base, { ...request, kind: "replacement", partId: "body" }));
  const visual = result.assembly.present.visual;
  expect(visual.parts.find(part => part.id === "cap")?.parentId).toBe(result.entry.replacementId);
  expect(visual.slots.find(slot => slot.id === "mount-cap")?.ownerId).toBe(result.entry.replacementId);
  expect(design.visual.parts.find(part => part.id === "cap")?.parentId).toBe("body");
});

it("restores a captured exterior through a new assembly revision with the current name and identity", () => {
  const original = vehicleFixture("single");
  const mission = finished("ascent", original);
  const journal = value(recordMission(emptyVehicleHistory(), mission));
  const renamed = value(editAssembly(original, { type: "metadata", name: "Current", identifier: "" })).design;
  const replace = value(recordService(journal, startAssemblyHistory(renamed),
    { ...request, partId: "body", kind: "replacement" }));
  const restored = value(restoreMissionExterior(replace.history, replace.assembly, mission.id));
  expect(restored.present).toMatchObject({ designId: original.designId, name: "Current", visualRevision: original.visualRevision + 3,
    visual: original.visual });
  expect(historyExterior(replace.history, original)).toEqual(original);
});

it("rejects incomplete scenes, foreign event references, invalid service references and stale revisions unchanged", () => {
  const journal = emptyVehicleHistory();
  expect(recordMission(journal, ready("ascent")).ok).toBe(false);
  const done = finished("splash");
  const forged = { ...done, events: done.events.map(item => item.kind === "recovery-contact" ? { ...item, facilityId: "foreign" } : item) };
  expect(recordMission(journal, forged)).toMatchObject({ ok: false, issue: { code: "parent" } });
  const assembly = startAssemblyHistory(rocket);
  for (const invalid of [{ ...request, partId: "foreign" }, { ...request, missionId: "unrecorded" },
    { ...request, memo: "x".repeat(vehicleHistoryLimits.memo + 1) }, { ...request, kind: "replacement" as const, partId: "root" }]) {
    expect(recordService(journal, assembly, invalid).ok).toBe(false);
  }
  const maximum = startAssemblyHistory({ ...rocket, visualRevision: 0xffff_ffff });
  expect(recordService(journal, maximum, { ...request, kind: "replacement" }).ok).toBe(false);
  expect(assembly.present).toBe(rocket);
  expect(journal.vehicles).toHaveLength(0);
});

it("copies an explicitly related independent record and rejects a foreign revision", () => {
  const catalog = experimentCatalog["constant-force"];
  const run: LinkedRun = { id: "sample-run", linkId: "sample-link", linkRevision: 1, linkedVisualRevision: 1, record: {
    vehicle: { designId: rocket.designId, visualRevision: rocket.visualRevision },
    input: { profile: "constant-force", version: 1, modelId: catalog.modelId, modelVersion: catalog.modelVersion,
      fields: catalog.fields.map(field => ({ fieldId: field.fieldId, unit: field.unit, value: field.defaultValue })) },
    outcome: { state: "CANCELLED", last: null, forced: false, error: null },
  } };
  expect(matchingRuns([run], rocket)).toEqual([run]);
  const session = finished("ascent");
  const journal = value(recordMission(emptyVehicleHistory(), session, run));
  expect(journal.experiments[0]?.record).toEqual(run.record);
  expect(journal.experiments[0]?.record.input).not.toBe(run.record.input);
  expect(Object.isFrozen(journal.experiments[0]?.record.input.fields)).toBe(true);
  expect(journal.vehicles[0]?.missions[0]?.experimentId).toBe(run.id);
  const edited = value(editAssembly(rocket, { type: "metadata", name: "Changed", identifier: "" })).design;
  expect(recordMission(journal, finished("ascent", edited), run).ok).toBe(false);
  expect(recordService(journal, startAssemblyHistory(rocket), { ...request, experiment: run })).toMatchObject({ ok: true });
});

it("allows each supported count up to its limit, and rejects overflow without eviction", () => {
  let journal = emptyVehicleHistory();
  const assembly = startAssemblyHistory(rocket);
  for (let i = 0; i < vehicleHistoryLimits.missions; i++) journal = value(recordMission(journal, finished("ascent")));
  for (let i = 0; i < vehicleHistoryLimits.service; i++) journal = value(recordService(journal, assembly, request)).history;
  expect(recordMission(journal, finished("ascent"))).toMatchObject({ ok: false, issue: { path: "history.missions" } });
  expect(recordService(journal, assembly, request)).toMatchObject({ ok: false, issue: { path: "history.service" } });
  for (let i = 1; i < vehicleHistoryLimits.vehicles; i++) {
    journal = value(recordMission(journal, finished("ascent", value(cloneVehicle(rocket, "Spare " + i)))));
  }
  expect(recordMission(journal, finished("ascent", value(cloneVehicle(rocket, "Extra")))))
    .toMatchObject({ ok: false, issue: { path: "history.vehicles" } });
  expect(journal.vehicles.find(item => item.designId === rocket.designId)?.missions).toHaveLength(vehicleHistoryLimits.missions);
  const full = { ...emptyVehicleHistory(), bytes: vehicleHistoryLimits.bytes };
  expect(recordService(full, assembly, { ...request, kind: "replacement" })).toMatchObject({ ok: false, issue: { path: "history.bytes" } });
  expect(assembly.present).toBe(rocket);
});

it.skipIf(process.env.RL_DEV11B_TIMING !== "1")("measures contract operations at their session count limits", () => {
  const init = performance.now();
  let journal = emptyVehicleHistory();
  const initializeMs = performance.now() - init;
  const samples = { first: [] as number[], mission: [] as number[], inspection: [] as number[], maintenance: [] as number[],
    replacement: [] as number[] };
  for (let i = 0; i < vehicleHistoryLimits.vehicles; i++) {
    const design = value(cloneVehicle(rocket, "Timing vehicle " + i));
    for (let j = 0; j < vehicleHistoryLimits.missions; j++) {
      const session = finished("spaceflight", design);
      const start = performance.now();
      journal = value(recordMission(journal, session));
      (j === 0 ? samples.first : samples.mission).push(performance.now() - start);
    }
    let assembly = startAssemblyHistory(design);
    for (let j = 0; j < vehicleHistoryLimits.service; j++) {
      const kind = j === vehicleHistoryLimits.service - 1 ? "replacement" : j % 2 ? "inspection" : "maintenance";
      const start = performance.now();
      const result = value(recordService(journal, assembly, { ...request, kind, memo: "X".repeat(vehicleHistoryLimits.memo) }));
      samples[kind].push(performance.now() - start);
      journal = result.history;
      assembly = result.assembly;
    }
  }
  const oldest = journal.vehicles[0]!.missions[0]!;
  const start = performance.now();
  for (let i = 0; i < 1000; i++) if (!historyExterior(journal, oldest.vehicle)) throw new Error("Missing revision");
  const lookupMs = (performance.now() - start) / 1000;
  expect(journal.vehicles).toHaveLength(8);
  expect(journal.vehicles.every(vehicle => vehicle.missions.length === 16 && vehicle.service.length === 32)).toBe(true);
  const measured = Object.fromEntries(Object.entries(samples).map(([key, rows]) => [key, {
    mean: rows.reduce((sum, item) => sum + item, 0) / rows.length,
    p95: rows.toSorted((a, b) => a - b)[Math.ceil(rows.length * 0.95) - 1],
  }]));
  console.log("dev11b-history", JSON.stringify({ initializeMs, measured, lookupMs, chargedBytes: journal.bytes,
    wireBytes: new TextEncoder().encode(JSON.stringify(journal)).byteLength, vehicles: 8, missions: 128, service: 256 }));
});
