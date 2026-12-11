import { describe, expect, it } from "vitest";
import { assemblyHistoryLimits, assemblyHistorySize, defaultPlacement, editAssembly, recordAssembly, recordEngineSetting,
  startAssemblyHistory, travelAssembly } from "./assembly-editor";
import type { AssemblyEdit, AssemblyHistory } from "./assembly-editor";
import { cloneEngineEducation, decodeEngineEducation, editEngineEducation, emptyEngineEducation, encodeEngineEducation,
  engineEducationLimits } from "./engine-education";
import type { EngineEducationInput } from "./engine-education";
import { enginePresets, fuelClasses, fuelPresets, propulsionClasses, propulsionLessons, propulsionSources } from "./propulsion-catalog";
import { CPU_FIXTURES } from "./cpu";
import { applyComponent, captureExperiment, cloneVehicle, decodeVehicle, encodeVehicle, vehicleLimits } from "./vehicle";
import type { PhysicsProfile, VehicleDesign, VehiclePart, VehicleResult, VisualSlot } from "./vehicle";
import type { Terminal } from "./cpu";
import { vehicleFixture } from "./vehicle-fixtures";

function ok<T>(result: VehicleResult<T>): T {
  if (!result.ok) throw new Error(result.issue.code + " " + result.issue.path);
  return result.value;
}

const classroom: EngineEducationInput = {
  preset: "solid", fuel: "liquid", name: "Classroom model", description: "Notes on states of matter.\nSecond line.",
  customMethod: "", customFuel: "",
};

function perform(history: AssemblyHistory, edit: AssemblyEdit) {
  const next = ok(editAssembly(history.present, edit));
  return { history: ok(recordAssembly(history, next.design, next.copiedParts)), id: next.selection?.[0] };
}

function manyEngines(count: number): VehicleDesign {
  const design = vehicleFixture("catalog");
  const sample = design.visual.parts.find(part => part.kind === "engine")!;
  const parts: VehiclePart[] = [design.visual.parts[0]!];
  const slots: VisualSlot[] = [];
  for (let i = 0; i < count; i++) {
    parts.push({ ...sample, id: "e" + i, name: "e" + i, slotId: "s" + i, order: i });
    slots.push({ id: "s" + i, ownerId: "root", accepts: ["engine"], pose: defaultPlacement });
  }
  return { ...design, visual: { parts, slots, assets: [] } };
}

describe("classroom propulsion catalog and document", () => {
  it("connects unique versioned presets, fuel categories, sources and independent lesson references", () => {
    expect(propulsionClasses).toEqual(["solid", "liquid", "hybrid", "custom"]);
    expect(fuelClasses).toEqual(["solid", "liquid", "mixed", "custom"]);
    expect(Object.values(enginePresets).map(preset => preset.id)).toEqual(propulsionClasses);
    expect(Object.values(fuelPresets).map(preset => preset.id)).toEqual(fuelClasses);
    for (const preset of Object.values(enginePresets)) {
      expect(preset).toMatchObject({ version: 1, appearanceKind: "engine", evidence: "concept-reference", usageKey: "educationOnly" });
      expect(preset.lessonId).toBe(preset.method);
      if (preset.suggestedFuel) expect(fuelPresets[preset.suggestedFuel].version).toBe(1);
      const lesson = propulsionLessons[preset.lessonId];
      expect(lesson.sources).toEqual(preset.sources);
      expect(lesson.relatedExperiments.every(id => Object.hasOwn(CPU_FIXTURES, id))).toBe(true);
      for (const source of lesson.sources) {
        expect(propulsionSources[source].url).toMatch(/^https:\/\/(www\.nasa\.gov|science\.nasa\.gov|openstax\.org)\//u);
      }
    }
  });

  it("round-trips optional and custom labels without changing either vehicle wire version", () => {
    const v1 = vehicleFixture("single");
    const v2 = vehicleFixture("catalog");
    const sourceV1 = ok(encodeVehicle(v1)), sourceV2 = ok(encodeVehicle(v2));
    const old = emptyEngineEducation(v1);
    expect(ok(decodeEngineEducation(ok(encodeEngineEducation(old, v1)), v1))).toEqual(old);

    const education = ok(editEngineEducation(emptyEngineEducation(v2), v2, "engine", {
      ...classroom, preset: "custom", fuel: "custom", customMethod: "Fictional classification", customFuel: "Sample label",
    }, () => "setting-01"));
    expect(education.engines[0]).toMatchObject({
      id: "setting-01", partId: "engine", designId: v2.designId, version: 1, preset: { id: "custom", version: 1 },
      fuel: { id: "custom", version: 1 }, lesson: { id: "custom", version: 1 },
    });
    const result = ok(decodeEngineEducation(ok(encodeEngineEducation(education, v2)), v2));
    expect(result).toEqual(education);
    expect(Object.isFrozen(result.engines[0]?.lesson)).toBe(true);
    expect(ok(decodeVehicle(sourceV1))).toEqual(v1);
    expect(ok(decodeVehicle(sourceV2))).toEqual(v2);
    expect(ok(encodeVehicle(v2))).toBe(sourceV2);
  });

  it("rejects mismatched owner, engine, version, preset and reading references, duplicate members and executable input", () => {
    const design = vehicleFixture("catalog");
    const empty = emptyEngineEducation(design);
    const education = ok(editEngineEducation(empty, design, "engine", classroom));
    const setting = education.engines[0]!;
    const cases = [
      { ...education, version: 2 }, { ...education, privateData: 1 }, { ...education, designId: "wrong" },
      { ...education, engines: [{ ...setting, designId: "wrong" }] },
      { ...education, engines: [{ ...setting, version: 2 }] },
      { ...education, engines: [{ ...setting, partId: "nozzle" }] },
      { ...education, engines: [{ ...setting, partId: "removed-part" }] },
      { ...education, engines: [{ ...setting, preset: { id: "other", version: 1 } }] },
      { ...education, engines: [{ ...setting, preset: { id: "solid", version: 2 } }] },
      { ...education, engines: [{ ...setting, fuel: { id: "liquid", version: 0 } }] },
      { ...education, engines: [{ ...setting, lesson: { id: "hybrid", version: 1 } }] },
      { ...education, engines: [setting, { ...setting, id: "another" }] },
      { ...education, engines: [{ ...setting, name: "<script>anything</script>" }] },
      { ...education, engines: [{ ...setting, description: "unicode\u202econtrol" }] },
      { ...education, engines: [{ ...setting, description: "x".repeat(engineEducationLimits.description + 1) }] },
    ];
    for (const candidate of cases) {
      expect(encodeEngineEducation(candidate, design).ok).toBe(false);
      expect(decodeEngineEducation(JSON.stringify(candidate), design).ok).toBe(false);
    }
    const wire = ok(encodeEngineEducation(education, design));
    expect(decodeEngineEducation(wire.replace('"version":1', '"version":1,"version":1'), design)).toMatchObject({ ok: false, issue: { code: "duplicate" } });
    const accessed = Object.defineProperty({ ...setting }, "name", { get: () => { throw new Error("must not call"); } });
    expect(encodeEngineEducation({ ...education, engines: [accessed] }, design).ok).toBe(false);
    expect(editEngineEducation(education, design, "nozzle", classroom).ok).toBe(false);
    expect(editEngineEducation(education, design, "missing", null).ok).toBe(false);
    expect(editEngineEducation(education, design, "engine", { ...classroom, preset: "custom" })).toMatchObject({
      ok: false, issue: { code: "shape", path: "education.customMethod" },
    });
    expect(editEngineEducation(education, design, "engine", { ...classroom, fuel: "bad" as "solid" }).ok).toBe(false);
    expect(decodeEngineEducation("\u0000", design)).toMatchObject({ ok: false, issue: { code: "invalidJson" } });
    expect(ok(encodeEngineEducation(education, design))).toBe(wire);
  });

  it("bounds count, UTF-8 bytes and revision without mutating the last valid settings", () => {
    const design = manyEngines(engineEducationLimits.engines);
    let education = emptyEngineEducation(design);
    const long = { ...classroom, description: "글".repeat(engineEducationLimits.description) };
    for (let i = 0; i < 25; i++) education = ok(editEngineEducation(education, design, "e" + i, long));
    const overLimit = Array.from({ length: engineEducationLimits.engines + 1 }, () => education.engines[0]);
    expect(encodeEngineEducation({ ...education, engines: overLimit }, design)).toMatchObject({ ok: false, issue: { code: "limit" } });
    let rejected = false;
    for (let i = 25; i < design.visual.parts.length - 1; i++) {
      const before = ok(encodeEngineEducation(education, design));
      const change = editEngineEducation(education, design, "e" + i, long);
      if (!change.ok) {
        expect(change.issue).toEqual({ code: "limit", path: "education" });
        expect(ok(encodeEngineEducation(education, design))).toBe(before);
        rejected = true;
        break;
      }
      education = change.value;
    }
    expect(rejected).toBe(true);
    expect(editEngineEducation({ ...education, educationRevision: vehicleLimits.revision }, design, "e0", null))
      .toMatchObject({ ok: false, issue: { code: "numeric", path: "education.educationRevision" } });
  });
});

describe("engine settings in shared assembly history", () => {
  it("edits independent engines across stages and preserves old visual references and science data", () => {
    const source = { ...vehicleFixture("catalog"),
      physicsProfileRef: { profileId: "approved-input", modelId: "constant-force", modelVersion: 1 } };
    const stageA = perform(startAssemblyHistory(source), { type: "add", parent: "root", kind: "group" });
    const stageB = perform(stageA.history, { type: "add", parent: "root", kind: "group" });
    const a = perform(stageB.history, { type: "add", parent: stageA.id!, kind: "engine" });
    const b = perform(a.history, { type: "add", parent: stageB.id!, kind: "engine" });
    const model = b.history.present;
    const record = captureExperiment(model, { approved: { snapshot: { id: "snapshot-reference" } } } as unknown as PhysicsProfile,
      { state: "COMPLETED" } as Terminal);
    let history = ok(recordEngineSetting(b.history, a.id!, classroom));
    history = ok(recordEngineSetting(history, b.id!, { ...classroom, preset: "hybrid", fuel: null }));
    expect(history.present).toBe(model);
    expect(history.education.engines.map(entry => [entry.partId, entry.preset.id, entry.fuel?.id])).toEqual([
      [a.id, "solid", "liquid"], [b.id, "hybrid", undefined],
    ]);
    expect(history.education.engines.some(entry => entry.partId === "engine")).toBe(false);
    expect(ok(recordEngineSetting(history, b.id!, { ...classroom, preset: "hybrid", fuel: null }))).toBe(history);
    const part = history.present.visual.parts.find(item => item.id === a.id)!;
    const changedShape = ok(applyComponent(history.present, a.id!, { ...part, appearance: { ...part.appearance!, color: "#eeeeee" } }));
    const changed = ok(recordAssembly(history, changedShape));
    expect(changed.education).toBe(history.education);
    expect(changed.present.physicsProfileRef).toEqual(source.physicsProfileRef);
    expect(record.vehicle).toEqual({ designId: model.designId, visualRevision: model.visualRevision });
    expect(record.outcome.state).toBe("COMPLETED");
  });

  it("duplicates and removes referenced engines atomically and rebinds whole-rocket copies", () => {
    const start = startAssemblyHistory(vehicleFixture("catalog"));
    const stage = perform(start, { type: "add", parent: "root", kind: "group" });
    const inserted = perform(stage.history, { type: "add", parent: stage.id!, kind: "engine" });
    const original = ok(recordEngineSetting(inserted.history, inserted.id!, classroom));
    const single = perform(original, { type: "duplicate", ids: [inserted.id!] });
    const group = perform(single.history, { type: "duplicate", ids: [stage.id!, inserted.id!] });
    const members = group.history.present.visual.parts.filter(item => item.parentId === group.id);
    expect(group.history.education.engines).toHaveLength(4);
    expect(members).toHaveLength(2);
    expect(group.history.education.engines.filter(item => members.some(part => part.id === item.partId))).toHaveLength(2);
    expect(new Set(group.history.education.engines.map(item => item.id)).size).toBe(4);
    expect(group.history.education.engines[1]!.preset).not.toBe(original.education.engines[0]!.preset);
    const removed = perform(group.history, { type: "remove", ids: [stage.id!] }).history;
    expect(removed.education.engines).toHaveLength(2);
    const restored = ok(travelAssembly(removed, "undo"));
    expect(restored.education.engines).toEqual(group.history.education.engines);
    expect(restored.education.educationRevision).toBe(removed.education.educationRevision + 1);
    expect(restored.present.visualRevision).toBe(removed.present.visualRevision + 1);

    const clone = ok(cloneVehicle(restored.present, "Independent copy"));
    const attached = ok(cloneEngineEducation(restored.education, clone));
    expect(attached.educationRevision).toBe(1);
    expect(attached.engines.map(entry => entry.partId)).toEqual(restored.education.engines.map(entry => entry.partId));
    expect(attached.engines.every(entry => entry.designId === clone.designId)).toBe(true);
    const independent = ok(editEngineEducation(attached, clone, inserted.id!, null));
    expect(independent.engines.length).toBe(restored.education.engines.length - 1);
    expect(original.education.engines[0]!.description).toBe(classroom.description);
  });

  it("undoes, redoes and clears education using fresh education revisions only", () => {
    const start = startAssemblyHistory(vehicleFixture("catalog"));
    const applied = ok(recordEngineSetting(start, "engine", classroom));
    expect(applied.present).toBe(start.present);
    expect(applied.education.educationRevision).toBe(2);
    const undone = ok(travelAssembly(applied, "undo"));
    expect(undone.present).toBe(start.present);
    expect(undone.education).toMatchObject({ educationRevision: 3, engines: [] });
    const redone = ok(travelAssembly(undone, "redo"));
    expect(redone.present).toBe(start.present);
    expect(redone.education.educationRevision).toBe(4);
    expect(redone.education.engines).toEqual(applied.education.engines);
    const branch = ok(recordEngineSetting(undone, "engine", { ...classroom, preset: "liquid" }));
    expect(branch.future).toHaveLength(0);
    const reset = ok(recordEngineSetting(redone, "engine", null));
    expect(reset.present.visualRevision).toBe(start.present.visualRevision);
    expect(reset.education.engines).toHaveLength(0);
  });

  it("counts education and vehicle payloads together, and rejects a copy that cannot fit", () => {
    const model = manyEngines(70);
    const text = "글".repeat(engineEducationLimits.description);
    let history = startAssemblyHistory(model);
    for (let i = 0; i < 33; i++) {
      history = ok(recordEngineSetting(history, "e" + i, { ...classroom, name: "Note " + i, description: text }));
    }
    const before = new TextEncoder().encode(ok(encodeVehicle(history.present)) + "\n"
      + ok(encodeEngineEducation(history.education, history.present))).byteLength;
    const candidate = ok(editAssembly(history.present, { type: "duplicate", ids: ["e0", "e1", "e2", "e3"] }));
    const old = history;
    expect(recordAssembly(history, candidate.design, candidate.copiedParts)).toMatchObject({ ok: false, issue: { code: "limit" } });
    expect(history).toBe(old);
    for (let i = 0; i < 18; i++) history = ok(recordEngineSetting(history, "e0", { ...classroom, name: "Renamed " + i, description: text }));
    expect(history.past.at(-1)!.byteLength).toBeGreaterThanOrEqual(before - 2);
    expect(assemblyHistorySize(history)).toBeLessThanOrEqual(assemblyHistoryLimits.bytes);
    expect(history.past.length).toBeLessThan(assemblyHistoryLimits.entries);
    history = ok(travelAssembly(history, "undo"));
    expect(assemblyHistorySize(history)).toBeLessThanOrEqual(assemblyHistoryLimits.bytes);
  });
});
