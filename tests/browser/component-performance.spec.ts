import { expect, test } from "@playwright/test";
import type { VehicleDesign, VehicleResult } from "@rocket-laboratory/contracts/vehicle";

test.use({ locale: "en-US" });

function result<T>(value: VehicleResult<T>): T {
  if (!value.ok) throw new Error(value.issue.code + " " + value.issue.path);
  return value.value;
}

test("measures the registry and simple and curved exterior previews at bounded sizes", async ({ page, browser }) => {
  test.skip(process.env.RL_DEV09A_TIMING !== "1", "Opt-in timing");
  const registryStart = performance.now();
  const registry = await import("@rocket-laboratory/contracts/component-shapes");
  for (const kind of registry.componentKinds) registry.defaultAppearance(kind);
  const registryMs = performance.now() - registryStart;
  const { vehicleFixture } = await import("@rocket-laboratory/contracts/vehicle-fixtures");
  const { encodeVehicle, decodeVehicle } = await import("@rocket-laboratory/contracts/vehicle");
  const { buildAssemblyScene } = await import("@rocket-laboratory/contracts/vehicle-scene");
  const { outlineMesh } = await import("../../packages/contracts/src/outline-mesh");
  const source = vehicleFixture("catalog");
  const root = source.visual.parts[0]!;
  const part = source.visual.parts.find(item => item.kind === "nozzle")!;
  const slot = source.visual.slots.find(item => item.id === part.slotId)!;
  const curve = { ...registry.presetProfile("custom"), widths: [0.85, 0.4, 0.7, 0.95, 0.5, 1.18] };
  const elapsed = (loops: number, operation: () => unknown) => {
    const at = performance.now();
    for (let i = 0; i < loops; i++) operation();
    return (performance.now() - at) / loops;
  };
  const geometryMs = elapsed(500, () => outlineMesh(curve, [0.6, 0.32, 0.75]));
  const examples = [false, true].flatMap(curved => [5, 32, 128].map(count => {
    const rows = Array.from({ length: count - 1 }, (_, index) => ({
      part: { ...part, id: "p" + index, name: "p" + index, slotId: "s" + index, order: index,
        appearance: { shape: "box", size: [0.6, 0.32, 0.75], color: "#B18BC4", surface: "matte",
          ...(curved ? { profile: curve } : {}) } } as const,
      slot: { ...slot, id: "s" + index, pose: { ...slot.pose, offset: [(index % 11 - 5) * 0.78, 0, (Math.floor(index / 11) - 5) * 0.93] } } as const,
    }));
    const data: VehicleDesign = { ...source,
      visual: { parts: [root, ...rows.map(row => row.part)], slots: rows.map(row => row.slot), assets: [] } };
    const wire = result(encodeVehicle(data));
    const scene = buildAssemblyScene(data);
    return { shape: curved ? "custom-6" : "simple", count, scene, bytes: Buffer.byteLength(wire),
      encodeAndValidateMs: elapsed(60, () => result(encodeVehicle(data))),
      decodeMs: elapsed(60, () => result(decodeVehicle(wire))),
      sceneMs: elapsed(60, () => buildAssemblyScene(data)) };
  }));

  const moduleResponse = page.waitForResponse(response => /\/assets\/canvas-[^/]+\.js$/.test(response.url()));
  await page.goto("/vehicle-check.html");
  const module = (await moduleResponse).url();
  const draw = await page.evaluate(async ({ module, scenes }) => {
    const { CanvasRenderer } = await import(/* @vite-ignore */ module) as typeof import("@rocket-laboratory/render-2d");
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "width:800px;height:460px;position:fixed;top:0;left:0";
    document.body.append(canvas);
    const renderer = new CanvasRenderer(canvas, reason => { throw new Error(reason); });
    renderer.setSettings({ view: "side", theme: "dark", quality: "low", hiddenLayers: [] });
    let at = performance.now();
    renderer.initialize();
    const initMs = performance.now() - at;
    const paint = renderer.draw.bind(renderer);
    const measurements = [];
    for (const scene of scenes) {
      const samples: number[] = [];
      for (let frame = 0; frame < 30; frame++) {
        const requestedAt = performance.now();
        const nextFrameMs = await new Promise<number>(resolve => {
          renderer.draw = () => {
            paint();
            renderer.draw = paint;
            resolve(performance.now() - requestedAt);
          };
          renderer.setAssembly(scene);
        });
        samples.push(nextFrameMs);
      }
      const drawSamples = [];
      for (let i = 0; i < 30; i++) {
        const start = performance.now();
        renderer.draw();
        drawSamples.push(performance.now() - start);
      }
      const p95 = (values: number[]) => values.toSorted((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];
      measurements.push({
        paintMeanMs: drawSamples.reduce((sum, value) => sum + value, 0) / drawSamples.length,
        paintP95Ms: p95(drawSamples), requestToDrawP95Ms: p95(samples),
      });
    }
    const bufferBytes = canvas.width * canvas.height * 4;
    renderer.dispose();
    at = performance.now();
    for (let i = 0; i < 5; i++) {
      renderer.initialize();
      renderer.setAssembly(scenes[0]!);
      renderer.draw();
      renderer.dispose();
    }
    const cycleMeanMs = (performance.now() - at) / 5;
    const bytesAfter = canvas.width * canvas.height * 4;
    canvas.remove();
    return { initMs, bufferBytes, cycleMeanMs, bytesAfter, measurements };
  }, { module, scenes: examples.map(row => row.scene) });
  expect(draw.bytesAfter).toBe(0);
  expect(draw.bufferBytes).toBe(800 * 460 * 4);
  expect(examples).toHaveLength(6);
  await page.getByLabel("Assembly example").selectOption("catalog");
  await page.locator('[data-part-id="nozzle"]').click();
  await page.getByRole("button", { name: "Edit shape", exact: true }).click();
  const editColors = ["#bc5579", "#cd6689", "#de779a", "#ef88ab", "#f099bc"];
  await page.evaluate(colors => {
    let expected: string;
    let startedAt: number;
    document.addEventListener("input", event => {
      if (!(event.target instanceof HTMLInputElement) || !colors.includes(event.target.value)) return;
      expected = event.target.value;
      startedAt = performance.now();
      delete document.body.dataset.editToDrawMs;
    }, { capture: true });
    const fill = CanvasRenderingContext2D.prototype.fill;
    Object.defineProperty(CanvasRenderingContext2D.prototype, "fill", {
      value(this: CanvasRenderingContext2D, ...args: unknown[]) {
        Reflect.apply(fill, this, args);
        if (this.fillStyle === expected && !document.body.dataset.editToDrawMs) {
          document.body.dataset.editToDrawMs = String(performance.now() - startedAt);
        }
      },
    });
  }, editColors);
  const editTimes = [];
  for (const color of editColors) {
    await page.getByRole("textbox", { name: "Color value", exact: true }).fill(color);
    await expect(page.locator("body")).toHaveAttribute("data-edit-to-draw-ms", /\d/);
    editTimes.push(Number(await page.locator("body").getAttribute("data-edit-to-draw-ms")));
  }
  const { measurements, ...resources } = draw;
  console.log("dev09a-shapes", JSON.stringify({
    browser: browser.version(), registryMs, geometryMs, ...resources, editTimes,
    results: examples.map(({ shape, count, bytes, encodeAndValidateMs, decodeMs, sceneMs }, index) => ({
      shape, count, bytes, encodeAndValidateMs, decodeMs, sceneMs, ...measurements[index],
    })),
  }));
});
