import { expect, test } from "@playwright/test";
import { buildAssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";
import { decodeVehicle, encodeVehicle } from "@rocket-laboratory/contracts/vehicle";
import type { VehicleDesign, VehiclePart, VehicleResult, VisualSlot, VisualVector } from "@rocket-laboratory/contracts/vehicle";
import { vehicleFixture } from "@rocket-laboratory/contracts/vehicle-fixtures";

function result<T>(value: VehicleResult<T>): T {
  if (!value.ok) throw new Error(value.issue.code + " " + value.issue.path);
  return value.value;
}
function stress(count: number): VehicleDesign {
  const fixture = vehicleFixture("single");
  const root = fixture.visual.parts[0]!;
  const parts: VehiclePart[] = [root];
  const slots: VisualSlot[] = [];
  for (let index = 0; index < count - 1; index++) {
    const location: VisualVector = [(index % 11 - 5) * 0.6, 0, (Math.floor(index / 11) - 5) * 0.6];
    parts.push({ ...fixture.visual.parts[1]!, id: "body-" + index, slotId: "slot-" + index });
    slots.push({ id: "slot-" + index, ownerId: root.id, accepts: ["body"], pose: { offset: location, orientation: [1, 0, 0, 0] } });
  }
  return { ...fixture, visual: { parts, slots, assets: [] } };
}

test("measures validation, round trip and Canvas work for bounded example sizes", async ({ page }) => {
  test.skip(process.env.RL_DEV09_TIMING !== "1", "Opt-in timing");
  const examples = [5, 32, 128].map(stress);
  const startedAt = process.memoryUsage().heapUsed;
  const wire = examples.map(data => {
    const json = result(encodeVehicle(data));
    const loops = 30;
    let encoding = 0;
    let decoding = 0;
    let scene = 0;
    for (let i = 0; i < loops; i++) {
      let at = performance.now();
      result(encodeVehicle(data));
      encoding += performance.now() - at;
      at = performance.now();
      const restored = result(decodeVehicle(json));
      decoding += performance.now() - at;
      at = performance.now();
      buildAssemblyScene(restored);
      scene += performance.now() - at;
    }
    return { parts: data.visual.parts.length, bytes: Buffer.byteLength(json),
      encodeAndValidateMs: encoding / loops, decodeAndValidateMs: decoding / loops, assembleMs: scene / loops };
  });
  const measuredHeapDelta = process.memoryUsage().heapUsed - startedAt;

  await page.addInitScript(() => {
    const fill = CanvasRenderingContext2D.prototype.fill;
    Object.defineProperty(CanvasRenderingContext2D.prototype, "fill", {
      value(this: CanvasRenderingContext2D, ...args: unknown[]) {
        if (!document.body.dataset.firstDrawing && this.fillStyle === "#557ba5") {
          document.body.dataset.firstDrawing = String(performance.now());
        }
        return Reflect.apply(fill, this, args);
      },
    });
  });
  const moduleResponse = page.waitForResponse(response => /\/assets\/canvas-[^/]+\.js$/.test(response.url()));
  await page.goto("/vehicle-check.html");
  const url = (await moduleResponse).url();
  await expect(page.locator("body")).toHaveAttribute("data-first-drawing", /\d/);
  const firstMs = Number(await page.locator("body").getAttribute("data-first-drawing"));
  const draw = await page.evaluate(async ({ module, scenes }) => {
    const { CanvasRenderer } = await import(/* @vite-ignore */ module) as typeof import("@rocket-laboratory/render-2d");
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "width:800px;height:460px;position:fixed;top:0;left:0";
    document.body.append(canvas);
    const renderer = new CanvasRenderer(canvas, reason => { throw new Error(reason); });
    renderer.setSettings({ view: "side", theme: "dark", quality: "low", hiddenLayers: [] });
    const initAt = performance.now();
    renderer.initialize();
    const initMs = performance.now() - initAt;
    const costs = [];
    const paint = renderer.draw.bind(renderer);
    for (const scene of scenes) {
      const at = performance.now();
      const updateMs = await new Promise<number>(resolve => {
        renderer.draw = () => {
          paint();
          renderer.draw = paint;
          resolve(performance.now() - at);
        };
        renderer.setAssembly(scene);
      });
      const samples = [];
      for (let i = 0; i < 30; i++) {
        const start = performance.now();
        renderer.draw();
        samples.push(performance.now() - start);
      }
      costs.push({ parts: scene.parts.length, updateMs, paintMeanMs: samples.reduce((a, b) => a + b, 0) / samples.length,
        paintP95Ms: samples.toSorted((a, b) => a - b)[Math.ceil(samples.length * 0.95) - 1] });
    }
    const bufferBytes = canvas.width * canvas.height * 4;
    renderer.dispose();
    const cycles = [];
    for (let i = 0; i < 5; i++) {
      const start = performance.now();
      renderer.initialize();
      renderer.setAssembly(scenes[0]!);
      renderer.draw();
      renderer.dispose();
      cycles.push(performance.now() - start);
    }
    const bytesAfter = canvas.width * canvas.height * 4;
    canvas.remove();
    return { costs, initMs, bufferBytes, cycles, bytesAfter };
  }, { module: url, scenes: examples.map(buildAssemblyScene) });
  expect(draw.bytesAfter).toBe(0);
  expect(draw.bufferBytes).toBe(800 * 460 * 4);
  expect(wire.map(item => item.parts)).toEqual([5, 32, 128]);
  console.log("dev09-assembly", JSON.stringify({ firstMs, wire, measuredHeapDelta, ...draw }));
});
