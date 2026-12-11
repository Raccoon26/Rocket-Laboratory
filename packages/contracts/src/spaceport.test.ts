import { expect, it } from "vitest";
import { captureLaunchVehicle, launchBounds, launchMoment, launchPlaying, prepareLaunch, updateLaunch } from "./launch";
import { buildSpaceportScene, captureSpaceport, createFacility, createSpaceport, decodeSpaceport, encodeSpaceport, facilityKinds,
  facilityRegistry, spaceportLimits } from "./spaceport";
import { editSpaceport, spaceportHistorySize, startSpaceportHistory, travelSpaceport, trimSpaceportHistory } from "./spaceport-editor";
import { vehicleFixture } from "./vehicle-fixtures";
import type { VehicleResult } from "./vehicle";

function unwrap<T>(result: VehicleResult<T>) {
  if (!result.ok) throw new Error(result.issue.path + " " + result.issue.code);
  return result.value;
}

it("registers the twelve local visual facility types with provenance", () => {
  expect(facilityKinds).toEqual(["pad", "tower", "control", "building", "landing", "landingShip",
    "seaPlatform", "runway", "catchTower", "recoveryShip", "lighting", "camera"]);
  const props = facilityKinds.map(kind => createFacility(kind));
  const base = { ...createSpaceport("Layout"), facilities: props };
  expect(new Set(props.map(item => item.assetId)).size).toBe(12);
  expect(buildSpaceportScene(base).scene.parts.every(item => item.visible && item.appearance?.vertices.length)).toBe(true);
  expect(facilityKinds.every(kind => facilityRegistry[kind].source === "rocket-laboratory" &&
    facilityRegistry[kind].license === "project-owner-review")).toBe(true);
});

it("round-trips the versioned layout, validates fields and rejects foreign references and duplicate keys", () => {
  const site = createSpaceport("Practice", "coast");
  const json = unwrap(encodeSpaceport(site));
  const copy = unwrap(decodeSpaceport(json));
  expect(copy).toEqual(site);
  expect(copy).not.toBe(site);
  expect(Object.isFrozen(copy.facilities[0]?.position)).toBe(true);
  expect(decodeSpaceport(json.replace('"version":1', '"version":1,"version":1')).ok).toBe(false);
  expect(decodeSpaceport(json.replace('"version":1', '"version":2')).ok).toBe(false);
  expect(encodeSpaceport({ ...site, lightingId: site.facilities[0]!.id }).ok).toBe(false);
  expect(encodeSpaceport({ ...site, cameraId: "missing" }).ok).toBe(false);
  expect(encodeSpaceport({ ...site, facilities: [...site.facilities, site.facilities[0]!] }).ok).toBe(false);
  expect(encodeSpaceport({ ...site, facilities: [{ ...site.facilities[0]!, assetId: "https://example.com/item" }] }).ok).toBe(false);
  expect(decodeSpaceport(" ".repeat(spaceportLimits.bytes + 1) + json).ok).toBe(false);
});

it("creates, positions, rotates, resizes, clones, reorders and removes facilities with monotonic revisions", () => {
  const opened = startSpaceportHistory(createSpaceport("Practice"));
  const added = unwrap(editSpaceport(opened, { type: "add", kind: "pad" }));
  const pad = added.current.facilities[0]!;
  const translated = unwrap(editSpaceport(added, { type: "translate", ids: [pad.id], delta: [1.19, 0, 0], snap: true }));
  expect(translated.current.facilities[0]!.position).toEqual([1.25, 0, 0]);
  const fields = { position: [1.25, 0, 0] as const, heading: 90, size: [3, 2, 0.25] as const, color: "#334455", surface: "paint" as const };
  const shaped = unwrap(editSpaceport(translated, { type: "update", id: pad.id, fields }));
  expect(shaped.current.facilities[0]).toMatchObject(fields);
  expect(unwrap(editSpaceport(shaped, { type: "update", id: pad.id, fields }))).toBe(shaped);
  const doubled = unwrap(editSpaceport(shaped, { type: "clone", ids: [pad.id, pad.id] }));
  const clone = doubled.current.facilities[1]!;
  expect(doubled.current.facilities).toHaveLength(2);
  expect(clone.id).not.toBe(pad.id);
  const ordered = unwrap(editSpaceport(doubled, { type: "order", id: clone.id, direction: -1 }));
  expect(ordered.current.facilities[0]!.id).toBe(clone.id);
  const removed = unwrap(editSpaceport(ordered, { type: "remove", ids: [clone.id] }));
  const undo = unwrap(travelSpaceport(removed, "undo"));
  expect(undo.current.facilities).toEqual(ordered.current.facilities);
  expect(undo.current.revision).toBe(removed.current.revision + 1);
  const redo = unwrap(travelSpaceport(undo, "redo"));
  expect(redo.current.facilities).toEqual(removed.current.facilities);
  expect(redo.current.revision).toBe(undo.current.revision + 1);
  expect(editSpaceport(shaped, { type: "translate", ids: [pad.id], delta: [20, 0, 0], snap: false }).ok).toBe(false);
  expect(editSpaceport(shaped, { type: "remove", ids: ["other"] }).ok).toBe(false);
});

it("bounds facility counts and the shared editing allowance and clears removed light references", () => {
  const design = createSpaceport("Practice", "desert");
  const original = startSpaceportHistory(design);
  const withoutLight = unwrap(editSpaceport(original, { type: "remove", ids: [design.lightingId!] }));
  expect(withoutLight.current.lightingId).toBeNull();
  const trimmed = trimSpaceportHistory(withoutLight, 0);
  expect(spaceportHistorySize(trimmed)).toBe(0);
  expect(trimmed.current).toBe(withoutLight.current);
  let full = original;
  while (full.current.facilities.length < spaceportLimits.facilities) {
    full = unwrap(editSpaceport(full, { type: "add", kind: "building" }, 4000));
  }
  expect(spaceportHistorySize(full)).toBeLessThanOrEqual(4000);
  expect(editSpaceport(full, { type: "clone", ids: [full.current.facilities[0]!.id] }).ok).toBe(false);
  expect(editSpaceport(full, { type: "add", kind: "camera" }).ok).toBe(false);
});

it("captures the facility revision, environment and initial camera separately from later edits", () => {
  const design = createSpaceport("Beach", "coast");
  const copy = unwrap(captureSpaceport(design));
  const vehicle = unwrap(captureLaunchVehicle(vehicleFixture("stack")));
  const view = { view: "side", quality: "standard", theme: "dark", hiddenLayers: [] } as const;
  const session = prepareLaunch(vehicle, "ascent", { spaceport: copy, initialView: view });
  const edited = unwrap(editSpaceport(startSpaceportHistory(design), { type: "environment",
    value: { terrain: "desert", daylight: "night", sky: "snow" } }));
  expect(session.setup?.spaceport.design).toEqual(design);
  expect(session.setup?.spaceport.design.revision).not.toBe(edited.current.revision);
  expect(Object.isFrozen(session.setup?.spaceport.scene.parts)).toBe(true);
  expect(Object.isFrozen(session.setup?.initialView)).toBe(true);
  const pad = design.facilities.find(item => item.kind === "pad")!;
  const hidden = unwrap(editSpaceport(startSpaceportHistory(design), { type: "visibility", ids: [pad.id], visible: false }));
  expect(captureSpaceport(hidden.current)).toEqual({ ok: false, issue: { code: "shape", path: "spaceport.pad" } });
});

function countdown() {
  const preflight = prepareLaunch(unwrap(captureLaunchVehicle(vehicleFixture("single"))), "ascent");
  const ready = updateLaunch(preflight, { type: "prepared", sessionId: preflight.id });
  return updateLaunch(ready, { type: "start", sessionId: ready.id });
}

it("holds one scene time, handles duplicate commands, continues from the same time and stops while held", () => {
  const started = countdown();
  const sessionId = started.id;
  const first = updateLaunch(started, { type: "tick", sessionId, elapsedMs: 1500 });
  const held = updateLaunch(first, { type: "hold", sessionId });
  expect(held).toMatchObject({ held: true, elapsedMs: 1500, phase: "countdown" });
  expect(held.events.at(-1)?.kind).toBe("held");
  expect(updateLaunch(held, { type: "hold", sessionId })).toBe(held);
  expect(updateLaunch(held, { type: "tick", sessionId, elapsedMs: 8000 })).toBe(held);
  const resumed = updateLaunch(held, { type: "resume", sessionId });
  expect(updateLaunch(resumed, { type: "resume", sessionId })).toBe(resumed);
  expect(resumed.events.at(-1)).toMatchObject({ kind: "resumed", sceneMs: 1500 });
  expect(launchMoment(resumed)).toEqual(launchMoment(held));
  expect(updateLaunch(resumed, { type: "tick", sessionId, elapsedMs: 3200 }).phase).toBe("ignition");
  expect(updateLaunch(held, { type: "stop", sessionId }).held).toBe(false);
  expect(updateLaunch(countdown(), { type: "resume", sessionId }).phase).toBe("countdown");
});

it("reserves the last event for explicit termination and retains the previous event order", () => {
  let session = countdown();
  const sessionId = session.id;
  for (let i = 0; i < 40; i++) session = updateLaunch(session, { type: i % 2 ? "resume" : "hold", sessionId });
  expect(session.phase).toBe("event-limit");
  expect(launchPlaying(session.phase)).toBe(false);
  expect(session.events.at(-1)?.kind).toBe("event-limit");
  expect(session.events).toHaveLength(launchBounds.events);
  expect(session.events.map(item => item.sequence)).toEqual(Array.from({ length: launchBounds.events }, (_, i) => i + 1));
  expect(new TextEncoder().encode(JSON.stringify(session.events)).length).toBeLessThanOrEqual(launchBounds.eventBytes);
  expect(updateLaunch(session, { type: "tick", sessionId, elapsedMs: 7800 })).toBe(session);
});
