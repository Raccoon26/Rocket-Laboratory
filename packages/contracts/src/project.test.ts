import { expect, it } from "vitest";
import { defaultProjectData, exportProject, importProject, newProject, pngDimensions, readStoredProject, sha256, storageLimits, validPixels,
  wireBytes } from "./project";
import { vehicleFixture } from "./vehicle-fixtures";

const fixture = () => newProject("Exercise", defaultProjectData(), 1700000000000);

it("round trips a hashed .rlproject while preserving vehicle v2 data and identity", async () => {
  const project = fixture();
  const original = JSON.stringify(project);
  const wire = await exportProject(project);
  const restored = await importProject(wire);
  expect(restored).toEqual(project);
  expect(JSON.stringify(project)).toBe(original);
  expect(Object.isFrozen(restored.data.rockets)).toBe(true);
  expect(readStoredProject(original)).toMatchObject({ ok: true, value: project });
});

it("migrates a checked v1 envelope by adding defaults and preserves the v1 exterior", async () => {
  const vehicle = { ...vehicleFixture("single"), version: 1 };
  const { meta } = fixture();
  const entry = async (value: unknown) => {
    const wire = JSON.stringify(value);
    return { value, bytes: wireBytes(wire).length, sha256: await sha256(wire) };
  };
  const wire = JSON.stringify({ format: "rlproject", version: 1, entries: { meta: await entry(meta), vehicle: await entry(vehicle) } });
  const restored = await importProject(wire);
  expect(restored.version).toBe(2);
  expect(restored.data.rockets[0]?.design).toEqual(vehicle);
  expect(restored.data.analysis).toEqual([]);
});

it("rejects future versions, invalid references, duplicate members and numbers outside the contract", async () => {
  const wire = await exportProject(fixture());
  await expect(importProject(wire.replace('"version":2', '"version":3'))).rejects.toThrow();
  await expect(importProject(wire.replace('"format":', '"format":"rlproject","format":'))).rejects.toThrow();
  const data = fixture();
  const bad = JSON.stringify({ ...data, data: { ...data.data, activeVehicle: "missing" } });
  expect(readStoredProject(bad)).toMatchObject({ ok: false, issue: { code: "identifier" } });
  expect(readStoredProject(JSON.stringify(data).replace('"revision":1', '"revision":1e999'))).toMatchObject({ ok: false });
  expect(readStoredProject('{"__proto__":{"value":1}}')).toMatchObject({ ok: false });
  expect(readStoredProject("[".repeat(60) + "0" + "]".repeat(60))).toMatchObject({ ok: false, issue: { code: "limit" } });
});

it("rejects tampered section data and file sizes before trusting content", async () => {
  const wire = await exportProject(fixture());
  await expect(importProject(wire.replace("Exercise", "Forgeries"))).rejects.toThrow("integrity");
  await expect(importProject(" ".repeat(storageLimits.file + 1))).rejects.toThrow();
  expect(pngDimensions(new Uint8Array([137, 80, 78]))).toBeNull();
  expect(validPixels(1024, 1024)).toBe(true);
  expect(validPixels(2048, 2048)).toBe(false);
});
