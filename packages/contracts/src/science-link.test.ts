import { describe, expect, it } from "vitest";
import { assemblyHistoryLimits, assemblyHistorySize, editAssembly, recordAssembly, recordEngineSetting, recordScienceLink,
  startAssemblyHistory, travelAssembly } from "./assembly-editor";
import { experimentCatalog } from "./experiment-catalog";
import { EXPERIMENT_PROFILES, PROFILES } from "./inputs";
import { approvedPhysicsProfile, captureLinkedRun, decodeScienceLinks, editScienceLink, encodeScienceLinks, retainLinkedRun,
  sameExperimentInput, scienceLinkLimits } from "./science-link";
import { cloneVehicle, decodeVehicle, encodeVehicle, vehicleLimits } from "./vehicle";
import { vehicleFixture } from "./vehicle-fixtures";
import type { Terminal } from "./cpu";
import type { Accepted, ExperimentProfile } from "./inputs";
import type { VehicleResult } from "./vehicle";

function ok<T>(result: VehicleResult<T>) {
  if (!result.ok) throw new Error(result.issue.path + " " + result.issue.code);
  return result.value;
}

function acceptance(profile: ExperimentProfile = "constant-force"): Accepted {
  const catalog = experimentCatalog[profile];
  return { verification: "LIMITED", warnings: ["LIMITED_SCOPE"], snapshot: {
    profile, modelId: catalog.modelId, modelVersion: catalog.modelVersion, version: 1,
    fields: catalog.fields.map(field => ({ fieldId: field.fieldId, unit: field.unit, value: field.defaultValue })),
  } };
}

const design = vehicleFixture("catalog");
const initial = startAssemblyHistory(design);
const terminal: Terminal = { state: "COMPLETED", last: null, error: null, forced: false };

describe("independent physics links", () => {
  it("recognizes the six runnable profiles and leaves seven lookup profiles on the input page", () => {
    expect(Object.keys(experimentCatalog)).toEqual(EXPERIMENT_PROFILES);
    expect(PROFILES.filter(profile => !Object.hasOwn(experimentCatalog, profile))).toHaveLength(7);
    for (const profile of EXPERIMENT_PROFILES) {
      expect(experimentCatalog[profile]).toMatchObject({ executable: true, verification: "LIMITED", modelVersion: 1 });
      expect(approvedPhysicsProfile(acceptance(profile)).ok).toBe(true);
    }
  });

  it("freezes accepted SI data and preserves its identity for equivalent input", () => {
    const accepted = acceptance();
    const profile = ok(approvedPhysicsProfile(accepted));
    expect(profile.approved).not.toBe(accepted);
    expect(Object.isFrozen(profile.approved.snapshot.fields[0])).toBe(true);
    const reordered = { ...accepted.snapshot, fields: [...accepted.snapshot.fields].reverse() };
    expect(sameExperimentInput(profile.approved.snapshot, reordered)).toBe(true);
    expect(ok(approvedPhysicsProfile({ ...accepted, snapshot: reordered }, profile))).toBe(profile);
    expect(sameExperimentInput(reordered, { ...reordered, modelVersion: 2 })).toBe(false);
  });

  it("rejects invalid models, units, references, additional fields and unbounded input", () => {
    const valid = acceptance();
    const linked = ok(recordScienceLink(initial, ok(approvedPhysicsProfile(valid))));
    const { science, education } = linked;
    const fields = valid.snapshot.fields;
    for (const changes of [
      { modelId: "unregistered" }, { modelVersion: 2 }, { version: 2 }, { profile: "us-standard-1976" as const },
      { fields: [fields[0], fields[0]] }, { fields: [{ ...fields[0], fieldId: "missing" }, fields[1]] },
      { fields: [{ ...fields[0], unit: "g" }, fields[1]] },
      { fields: [{ ...fields[0], value: 0 }, fields[1]] }, { fields: [{ ...fields[0], value: Infinity }, fields[1]] },
      { virtualDetails: {} },
    ]) {
      const raw = { ...science, current: { ...science.current, profile: { profileId: "test",
        approved: { ...valid, snapshot: { ...valid.snapshot, ...changes } } } } };
      expect(encodeScienceLinks(raw, design, education).ok).toBe(false);
    }
    const wire = ok(encodeScienceLinks(science, design, education));
    expect(decodeScienceLinks(wire.replace('"revision":2', '"revision":2,"revision":2'), design, education))
      .toMatchObject({ ok: false, issue: { code: "duplicate" } });
    expect(decodeScienceLinks(wire + " ".repeat(scienceLinkLimits.linkBytes), design, education))
      .toMatchObject({ ok: false, issue: { code: "limit" } });
    expect(decodeScienceLinks(wire, { ...design, designId: "foreign" }, education).ok).toBe(false);
    expect(encodeScienceLinks({ ...science, version: 2 }, design, education).ok).toBe(false);
    expect(editScienceLink({ ...science, revision: vehicleLimits.revision }, design, education, null).ok).toBe(false);
    expect(editScienceLink(science, design, education, science.current!.profile, {
      partId: "nozzle", lessonId: "solid", lessonVersion: 1,
    }).ok).toBe(false);
    expect(ok(encodeScienceLinks(science, design, education))).toBe(wire);
  });

  it("round trips independent v1 link data alongside VehicleDesign v1 and v2", () => {
    for (const source of [vehicleFixture("single"), design]) {
      const visualWire = ok(encodeVehicle(source));
      const old = ok(decodeVehicle(visualWire));
      const linked = ok(recordScienceLink(startAssemblyHistory(old), ok(approvedPhysicsProfile(acceptance()))));
      expect(ok(encodeVehicle(linked.present))).toBe(visualWire);
      const decoded = ok(decodeScienceLinks(ok(encodeScienceLinks(linked.science, old, linked.education)), old, linked.education));
      expect(decoded).toEqual(linked.science);
      expect(Object.isFrozen(decoded.current?.profile.approved.snapshot)).toBe(true);
      const duplicate = ok(cloneVehicle(old, "Duplicate"));
      expect(duplicate.designId).not.toBe(old.designId);
      expect(startAssemblyHistory(duplicate).science).toMatchObject({ revision: 1, current: null });
    }
  });

  it("records explicit links and unlinking in one bounded, monotonic history", () => {
    const profile = ok(approvedPhysicsProfile(acceptance()));
    const linked = ok(recordScienceLink(initial, profile));
    expect(linked.present).toBe(initial.present);
    expect(linked.education).toBe(initial.education);
    expect(ok(recordScienceLink(linked, profile))).toBe(linked);
    const undone = ok(travelAssembly(linked, "undo"));
    expect(undone.science).toMatchObject({ revision: 3, current: null });
    const redone = ok(travelAssembly(undone, "redo"));
    expect(redone.science).toMatchObject({ revision: 4, current: linked.science.current });
    const cleared = ok(recordScienceLink(redone, null));
    expect(cleared.science).toMatchObject({ revision: 5, current: null });
    let changing = cleared;
    for (let i = 0; i < 40; i++) changing = ok(recordScienceLink(changing, i % 2 ? null : profile));
    expect(changing.past).toHaveLength(assemblyHistoryLimits.entries);
    expect(assemblyHistorySize(changing)).toBeLessThanOrEqual(assemblyHistoryLimits.bytes);
    expect(changing.present).toBe(design);
  });

  it("preserves approved input through visual changes and stale lesson cleanup", () => {
    const setting = { preset: "solid", fuel: "solid", name: "Model", description: "", customFuel: "", customMethod: "" } as const;
    const education = ok(recordEngineSetting(initial, "engine", setting));
    const origin = { partId: "engine", lessonId: "solid", lessonVersion: 1, settingId: education.education.engines[0]!.id } as const;
    const profile = ok(approvedPhysicsProfile(acceptance()));
    const linked = ok(recordScienceLink(education, profile, origin));
    const visual = ok(editAssembly(design, { type: "visibility", ids: ["engine"], visible: false })).design;
    const edited = ok(recordAssembly(linked, visual));
    expect(edited.science).toBe(linked.science);
    const record = captureLinkedRun(edited.science.current!, edited.science.revision, visual, terminal);
    const changed = ok(recordEngineSetting(edited, "engine", { ...setting, preset: "hybrid" }));
    expect(changed.science.current).toMatchObject({ origin: null, profile });
    expect(changed.science.revision).toBe(linked.science.revision + 1);
    expect(ok(travelAssembly(changed, "undo")).science.current?.origin).toEqual(origin);
    expect(record).toMatchObject({ linkedVisualRevision: design.visualRevision, record: {
      vehicle: { designId: design.designId, visualRevision: visual.visualRevision }, input: profile.approved.snapshot, outcome: terminal,
    } });
    expect(Object.isFrozen(record.record.outcome)).toBe(true);
    let records: readonly typeof record[] = [];
    for (let index = 0; index < 20; index++) records = ok(retainLinkedRun(records, { ...record, id: "record-" + index }));
    expect(records).toHaveLength(scienceLinkLimits.records);
    expect(records[0]?.id).toBe("record-4");
  });
});
