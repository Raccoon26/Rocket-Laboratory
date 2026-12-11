import { expect, test } from "@playwright/test";
import { buildAssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";
import { defaultVehicleView, presentationFor } from "@rocket-laboratory/contracts/vehicle-view";
import type { VehicleViewSettings } from "@rocket-laboratory/contracts/vehicle-view";
import { educationAssemblyFixture } from "./education-assembly-fixture";

test.use({ locale: "en-US" });

test("measures 128-part observation modes, UI transitions and disposal", async ({ page, browser }) => {
  test.skip(process.env.RL_DEV09E_TIMING !== "1", "Opt-in timing");
  const fixture = educationAssemblyFixture(128);
  const start = performance.now();
  for (let i = 0; i < 24; i++) buildAssemblyScene(fixture);
  const sceneMs = (performance.now() - start) / 24;
  const scene = buildAssemblyScene(fixture);
  const settings: VehicleViewSettings[] = [
    defaultVehicleView, { ...defaultVehicleView, mode: "transparent" }, { ...defaultVehicleView, mode: "cutaway" },
    { ...defaultVehicleView, mode: "exploded" }, { ...defaultVehicleView, mode: "wireframe" },
    { ...defaultVehicleView, mode: "component" },
  ];
  const payload = settings.map(value => {
    const prepared = presentationFor(scene, value, new Set(["root"]));
    return { mode: value.mode, sceneBytes: Buffer.byteLength(JSON.stringify(prepared)),
      vertices: prepared.parts.reduce((sum, item) => sum + (item.source.appearance?.vertices.length ?? 0), 0) };
  });
  const download = page.waitForResponse(response => /\/assets\/canvas-[^/]+\.js$/.test(response.url()));
  await page.goto("/vehicle-check.html");
  const url = (await download).url();
  const metrics = await page.evaluate(async ({ url, scene, settings }) => {
    const { CanvasRenderer } = await import(/* @vite-ignore */ url) as typeof import("@rocket-laboratory/render-2d");
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "width:800px;height:460px;position:fixed;top:0;left:0";
    document.body.append(canvas);
    const renderer = new CanvasRenderer(canvas, reason => { throw new Error(reason); });
    renderer.setSettings({ view: "side", theme: "dark", quality: "low", hiddenLayers: [] });
    renderer.setAssembly(scene);
    renderer.initialize();
    function timings(draw: (index: number) => void, count: number) {
      const samples = Array.from({ length: count }, (_, i) => {
        const begin = performance.now();
        draw(i);
        return performance.now() - begin;
      });
      return { mean: samples.reduce((a, b) => a + b, 0) / count,
        p95: samples.toSorted((a, b) => a - b)[Math.ceil(count * 0.95) - 1] };
    }
    const modes = settings.map(view => {
      if (view.mode === "component") renderer.selectAssemblyParts(["root"], "root");
      const start = performance.now();
      renderer.setAssemblyView(view);
      renderer.draw();
      const switchAndPaint = performance.now() - start;
      const warm = timings(() => renderer.draw(), 36);
      const pan = timings(i => { renderer.pan(i % 2 ? -1 : 1, 0); renderer.draw(); }, 36);
      return { mode: view.mode, switchAndPaint, warm, pan };
    });
    const buffer = canvas.width * canvas.height * 4;
    renderer.dispose();
    const disposed = canvas.width * canvas.height * 4;
    canvas.remove();

    let action: { key: string; start: number; view: string } | undefined;
    function record(key: string, view: string = "") {
      action = { key, view, start: performance.now() };
    }
    document.addEventListener("change", event => {
      if (event.target instanceof HTMLSelectElement && event.target.closest(".vehicle-mode-choice")) {
        record("viewMs", event.target.value);
      }
    }, true);
    document.addEventListener("click", event => {
      if (!(event.target instanceof HTMLElement)) return;
      if (event.target.closest(".editor-mode-switch")) record("editorMs");
      else if (event.target.textContent === "Apply changes") record("editMs");
    }, true);
    const root = document.querySelector(".vehicle-review")!;
    new MutationObserver(() => {
      if (!action) return;
      const viewport = root.querySelector(".viewport");
      if (action.view && viewport?.getAttribute("data-view") !== action.view) return;
      const { key, start } = action;
      action = undefined;
      document.body.dataset[key] = String(performance.now() - start);
    }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-editor-mode", "data-view"] });
    return { buffer, disposed, modes };
  }, { url, scene, settings });
  expect(metrics.buffer).toBe(1_472_000);
  expect(metrics.disposed).toBe(0);
  await page.getByRole("combobox", { name: "Observation mode" }).selectOption("wireframe");
  await page.getByRole("button", { name: "Advanced" }).click();
  await page.getByRole("button", { name: "Edit shape" }).click();
  await page.getByRole("textbox", { name: "Color value" }).fill("#778899");
  await page.getByRole("button", { name: "Apply changes", exact: true }).click();
  for (const key of ["view", "editor", "edit"]) await expect(page.locator("body")).toHaveAttribute("data-" + key + "-ms", /[0-9]/);
  const ui = await page.evaluate(() => ({ ...document.body.dataset }));
  console.log("dev09e-observation", JSON.stringify({ browser: browser.version(), sceneMs, payload, metrics, ui }));
});
