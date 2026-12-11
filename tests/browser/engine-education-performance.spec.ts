import { expect, test } from "@playwright/test";
import type { EngineEducationInput } from "@rocket-laboratory/contracts/engine-education";
import type { VehicleDesign, VehiclePart, VehicleResult, VisualSlot } from "@rocket-laboratory/contracts/vehicle";

test.use({ locale: "en-US" });

function ok<T>(value: VehicleResult<T>): T {
  if (!value.ok) throw new Error(value.issue.path + " " + value.issue.code);
  return value.value;
}

function mean(operation: () => unknown) {
  const samples = 24;
  const start = performance.now();
  for (let sample = 0; sample < samples; sample++) operation();
  return (performance.now() - start) / samples;
}

test("measures engine education data, bounded transactions and the 128-part CPU view", async ({ page, browser }) => {
  test.skip(process.env.RL_DEV09C_TIMING !== "1", "Opt-in timing");
  test.setTimeout(40_000);
  const start = performance.now();
  const registry = await import("@rocket-laboratory/contracts/propulsion-catalog");
  const rows = Object.values(registry.enginePresets).length + Object.values(registry.fuelPresets).length;
  const registryMs = performance.now() - start;
  expect(rows).toBe(8);

  const { editEngineEducation, encodeEngineEducation, decodeEngineEducation, emptyEngineEducation, cloneEngineEducation } =
    await import("@rocket-laboratory/contracts/engine-education");
  const { editAssembly, startAssemblyHistory, recordAssembly, recordEngineSetting, assemblyHistorySize } =
    await import("@rocket-laboratory/contracts/assembly-editor");
  const { buildAssemblyScene } = await import("@rocket-laboratory/contracts/vehicle-scene");
  const { vehicleFixture } = await import("@rocket-laboratory/contracts/vehicle-fixtures");
  const { cloneVehicle, encodeVehicle } = await import("@rocket-laboratory/contracts/vehicle");
  const fixture = vehicleFixture("catalog");
  const engine = fixture.visual.parts.find(part => part.kind === "engine")!;
  const root = fixture.visual.parts[0]!;
  const base = { preset: "solid", fuel: "mixed", name: "Sample", description: "Qualitative learning notes for this part.",
    customFuel: "", customMethod: "" } satisfies EngineEducationInput;
  function sample(count: number): VehicleDesign {
    const parts: VehiclePart[] = [root];
    const slots: VisualSlot[] = [];
    for (let i = 1; i < count; i++) {
      const slotId = "s" + i;
      const partId = "e" + i;
      const appearance = { ...engine.appearance!, size: [0.7, 0.3, 0.8],
        profile: { preset: "custom", roundness: 0.7, spread: 0.25, mirrored: true, widths: [0.61, 0.47, 0.88, 1, 0.55, 0.78] } } as const;
      parts.push({ ...engine, id: partId, name: partId, slotId, order: i, ...(count > 5 ? { appearance } : {}) });
      slots.push({ id: slotId, ownerId: "root", accepts: ["engine"],
        pose: { offset: [(i % 12 - 5) * 0.76, 0, (Math.floor(i / 12) - 5) * 1.02], orientation: [1, 0, 0, 0] } });
    }
    return { ...fixture, designId: "demo-" + count, visual: { parts, slots, assets: [] } };
  }
  const cases = [5, 64, 128].map(sample);
  const measurement = cases.map(model => {
    let education = emptyEngineEducation(model);
    for (const part of model.visual.parts) {
      if (part.kind === "engine") education = ok(editEngineEducation(education, model, part.id, base));
    }
    const wire = ok(encodeEngineEducation(education, model));
    const initial = startAssemblyHistory(model, education);
    let document = initial;
    for (let i = 0; i < 34; i++) {
      document = ok(recordEngineSetting(document, "e1", { ...base, name: "Example setting " + i }));
    }
    const copiedModel = ok(cloneVehicle(model, "Classroom copy"));
    const change = { ...base, preset: "hybrid" } as const;
    const deleted = ok(editAssembly(model, { type: "remove", ids: ["e1"] }));
    const copiedPart = editAssembly(model, { type: "duplicate", ids: ["e1"] });
    expect(copiedPart.ok).toBe(model.visual.parts.length < 128);
    return {
      parts: model.visual.parts.length, settings: education.engines.length, visualBytes: Buffer.byteLength(ok(encodeVehicle(model))),
      educationBytes: Buffer.byteLength(wire), historyCount: document.past.length, historyBytes: assemblyHistorySize(document),
      sceneMs: mean(() => buildAssemblyScene(model)), encodeAndValidateMs: mean(() => ok(encodeEngineEducation(education, model))),
      decodeAndValidateMs: mean(() => ok(decodeEngineEducation(wire, model))),
      presetCommitMs: mean(() => ok(recordEngineSetting(initial, "e1", change))),
      removeAndRecordMs: mean(() => ok(recordAssembly(initial, deleted.design))),
      copyAndRecordMs: copiedPart.ok ? mean(() => ok(recordAssembly(initial, copiedPart.value.design, copiedPart.value.copiedParts))) : null,
      cloneSettingsMs: mean(() => ok(cloneEngineEducation(education, copiedModel))),
    };
  });

  const response = page.waitForResponse(event => /\/assets\/canvas-[^/]+\.js$/.test(event.url()));
  await page.goto("/vehicle-check.html");
  const url = (await response).url();
  const view = await page.evaluate(async ({ url, scenes }) => {
    const { CanvasRenderer } = await import(/* @vite-ignore */ url) as typeof import("@rocket-laboratory/render-2d");
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "width:800px;height:460px;position:fixed;top:0;left:0";
    document.body.append(canvas);
    const renderer = new CanvasRenderer(canvas, reason => { throw new Error(reason); });
    renderer.setSettings({ view: "side", theme: "dark", quality: "low", hiddenLayers: [] });
    renderer.initialize();
    const cases = [];
    for (const scene of scenes) {
      renderer.setAssembly(scene);
      const paints = [];
      for (let i = 0; i < 36; i++) {
        const start = performance.now(); renderer.draw(); paints.push(performance.now() - start);
      }
      cases.push({ paintMean: paints.reduce((a, b) => a + b, 0) / paints.length,
        paintP95: paints.toSorted((a, b) => a - b)[Math.ceil(paints.length * 0.95) - 1] });
    }
    const buffer = canvas.width * canvas.height * 4;
    renderer.dispose();
    const after = canvas.width * canvas.height * 4;
    canvas.remove();
    let start = 0;
    let expected: string | undefined;
    document.addEventListener("change", event => {
      if (!(event.target instanceof HTMLSelectElement) || event.target.name !== "method") return;
      start = performance.now();
      expected = event.target.selectedOptions[0]?.textContent ?? undefined;
      delete document.body.dataset.educationUpdate;
    }, { capture: true });
    new MutationObserver(() => {
      if (expected && document.querySelector(".engine-lesson h4")?.textContent === expected) {
        document.body.dataset.educationUpdate = String(performance.now() - start);
        expected = undefined;
      }
    }).observe(document.querySelector(".inspector")!, { childList: true, subtree: true, characterData: true });
    return { cases, buffer, after };
  }, { url, scenes: cases.map(buildAssemblyScene) });
  expect(view.buffer).toBe(1_472_000);
  expect(view.after).toBe(0);

  await page.getByLabel("Assembly example").selectOption("catalog");
  await page.locator('[data-part-id="engine"]').click();
  await page.getByRole("button", { name: "Engine settings", exact: true }).click();
  const choice = page.getByRole("combobox", { name: "Propulsion type", exact: true });
  await page.getByText("Explore the science", { exact: true }).click();
  const edits = [];
  for (const method of ["solid", "hybrid", "liquid", "custom", "solid"]) {
    await choice.selectOption(method);
    await expect(page.locator("body")).toHaveAttribute("data-education-update", /\d/);
    edits.push(Number(await page.locator("body").getAttribute("data-education-update")));
  }
  console.log("dev09c-education", JSON.stringify({ browser: browser.version(), registryMs, measurement, view, edits }));
});
