import { expect, test } from "@playwright/test";
import { assemblyHistorySize, editAssembly, recordAssembly, startAssemblyHistory, travelAssembly } from "@rocket-laboratory/contracts/assembly-editor";
import type { AssemblyEdit } from "@rocket-laboratory/contracts/assembly-editor";
import { encodeVehicle, decodeVehicle } from "@rocket-laboratory/contracts/vehicle";
import type { VehicleDesign, VehiclePart, VehicleResult, VisualSlot } from "@rocket-laboratory/contracts/vehicle";
import { vehicleFixture } from "@rocket-laboratory/contracts/vehicle-fixtures";
import { buildAssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";

test.use({ locale: "en-US" });

function ok<T>(result: VehicleResult<T>): T {
  if (!result.ok) throw new Error(result.issue.code + " " + result.issue.path);
  return result.value;
}

function example(count: number, complex: boolean): VehicleDesign {
  const fixture = vehicleFixture("catalog");
  const root = fixture.visual.parts[0]!;
  const shape = fixture.visual.parts.find(part => part.kind === (complex ? "nozzle" : "body"))!;
  const parts: VehiclePart[] = [root];
  const slots: VisualSlot[] = [];
  for (let index = 1; index < count; index++) {
    const group = index === 1;
    const part = group ? root : shape;
    const parentId = index <= 9 && index > 1 ? "p1" : root.id;
    const item = { ...part, id: "p" + index, name: "p" + index, parentId, slotId: "s" + index, order: index,
      ...(complex && !group ? { appearance: { ...shape.appearance!, profile: { preset: "custom", roundness: 0.7,
        spread: 0.35, mirrored: true, widths: [0.75, 0.9, 0.55, 0.6, 0.68, 0.95] } } as const } : {}) };
    parts.push(item);
    slots.push({ id: item.slotId, ownerId: parentId, accepts: [item.kind],
      pose: { offset: group ? [0, 0, 0] : [(index % 13 - 6) * 1.1, 0, (Math.floor(index / 13) - 5) * 1.2],
        orientation: [1, 0, 0, 0] } });
  }
  return { ...fixture, visual: { parts, slots, assets: [] } };
}

function average(operation: () => unknown) {
  const samples = 24;
  const start = performance.now();
  for (let i = 0; i < samples; i++) operation();
  return (performance.now() - start) / samples;
}

test("measures assembly transactions, visible updates and bounded CPU Canvas at display limits", async ({ page, browser }) => {
  test.skip(process.env.RL_DEV09B_TIMING !== "1", "Opt-in timing");
  test.setTimeout(40_000);
  const examples = [example(16, false), example(64, true), example(128, true)];
  const metrics = examples.map(model => {
    const count = model.visual.parts.length;
    const bytes = ok(encodeVehicle(model));
    const initial = startAssemblyHistory(model);
    const edit = (action: AssemblyEdit) => {
      let n = 0;
      return editAssembly(model, action, kind => `new-${kind}-${++n}`);
    };
    const change = () => ok(edit({ type: "place", locations: new Map([["p2", { offset: [0.1, 0, 0.2], orientation: [1, 0, 0, 0] }]]) })).design;
    const changed = ok(recordAssembly(initial, change()));
    const undone = ok(travelAssembly(changed, "undo"));
    let filled = startAssemblyHistory(model);
    for (let i = 0; i < 34; i++) {
      const next = ok(editAssembly(filled.present, { type: "metadata", name: "Sample " + i, identifier: "" })).design;
      filled = ok(recordAssembly(filled, next));
    }
    const bulk = model.visual.parts.filter(part => part.kind !== "group").map(part => part.id);
    const add = () => edit({ type: "add", kind: "body", parent: "p1" });
    const duplicate = (id: string) => edit({ type: "duplicate", ids: [id] });
    expect(add().ok).toBe(count < 128);
    expect(duplicate("p1").ok).toBe(count < 128);
    return { count, bytes: Buffer.byteLength(bytes), historyBytes: assemblyHistorySize(filled), historyCount: filled.past.length,
      addMs: average(add), removeMs: average(() => ok(edit({ type: "remove", ids: ["p2"] }))),
      duplicateMs: average(() => duplicate("p2")), duplicateGroupMs: average(() => duplicate("p1")),
      placeMs: average(change), undoMs: average(() => ok(travelAssembly(changed, "undo"))),
      redoMs: average(() => ok(travelAssembly(undone, "redo"))),
      bulkMs: average(() => ok(edit({ type: "visibility", ids: bulk, visible: false }))),
      encodeMs: average(() => ok(encodeVehicle(model))), decodeMs: average(() => ok(decodeVehicle(bytes))) };
  });

  await page.setViewportSize({ width: 1300, height: 900 });
  const response = page.waitForResponse(event => /\/assets\/canvas-[^/]+\.js$/.test(event.url()));
  await page.goto("/vehicle-check.html");
  const url = (await response).url();
  await expect(page.getByRole("combobox", { name: "View from" })).toBeEnabled();
  const resources = await page.evaluate(async ({ url, scenes }) => {
    const { CanvasRenderer } = await import(/* @vite-ignore */ url) as typeof import("@rocket-laboratory/render-2d");
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "width:800px;height:460px;position:fixed;top:0;left:0";
    document.body.append(canvas);
    const renderer = new CanvasRenderer(canvas, reason => { throw new Error(reason); });
    renderer.setSettings({ view: "side", theme: "dark", quality: "low", hiddenLayers: [] });
    renderer.initialize();
    const parts = [];
    for (const scene of scenes) {
      renderer.setAssembly(scene);
      const frames = [];
      for (let i = 0; i < 36; i++) {
        const start = performance.now();
        renderer.draw();
        frames.push(performance.now() - start);
      }
      const average = frames.reduce((sum, value) => sum + value, 0) / frames.length;
      parts.push({ drawMean: average, drawP95: frames.toSorted((a, b) => a - b)[Math.ceil(frames.length * 0.95) - 1] });
    }
    const buffer = canvas.width * canvas.height * 4;
    renderer.dispose();
    const after = canvas.width * canvas.height * 4;
    canvas.remove();
    const paint = CanvasRenderer.prototype.draw;
    const body = document.body.dataset;
    let drawStart: number | null = null;
    let editStart: number | null = null;
    let additionStart: number | null = null;
    const times: number[] = [];
    CanvasRenderer.prototype.draw = function () {
      paint.call(this);
      if (drawStart !== null) {
        times.push(performance.now() - drawStart);
        body.dragTimes = JSON.stringify(times);
        drawStart = null;
      }
      if (editStart !== null) {
        body.positionTime = String(performance.now() - editStart);
        editStart = null;
      }
    };
    document.addEventListener("pointermove", event => {
      if (event.buttons === 1 && event.target instanceof HTMLCanvasElement) drawStart = performance.now();
    }, { capture: true });
    document.addEventListener("input", event => {
      if (event.target instanceof HTMLInputElement && event.target.value === "1.45") editStart = performance.now();
    }, { capture: true });
    document.addEventListener("click", event => {
      if (event.target instanceof HTMLButtonElement && event.target.textContent === "Add part") additionStart = performance.now();
    }, { capture: true });
    const tree = document.querySelector(".part-list")!;
    new MutationObserver(() => {
      if (additionStart === null) return;
      body.additionTime = String(performance.now() - additionStart);
      additionStart = null;
    }).observe(tree, { childList: true, subtree: true });
    return { parts, buffer, after };
  }, { url, scenes: examples.map(buildAssemblyScene) });
  expect(resources.buffer).toBe(1_472_000);
  expect(resources.after).toBe(0);
  await page.getByRole("button", { name: "Center object" }).click();
  await page.getByRole("button", { name: "Move parts in the view" }).click();
  const rect = (await page.locator("canvas").boundingBox())!;
  const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(x + i * 3, y + i * 1.5);
    await expect.poll(async () => JSON.parse(await page.locator("body").getAttribute("data-drag-times") ?? "[]").length).toBe(i);
  }
  await page.mouse.up();
  await page.getByRole("button", { name: "Change position" }).click();
  await page.getByRole("textbox", { name: "X offset" }).fill("1.45");
  await expect(page.locator("body")).toHaveAttribute("data-position-time", /\d/);
  await page.getByRole("button", { name: "Cancel changes" }).click();
  await page.getByText("Part library", { exact: true }).click();
  await page.getByRole("button", { name: "Add part" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-addition-time", /\d/);
  const browserTimings = await page.locator("body").evaluate(node => {
    const { dragTimes, positionTime: position, additionTime: tree } = (node as HTMLElement).dataset;
    return { drag: JSON.parse(dragTimes!) as number[], position: Number(position), tree: Number(tree) };
  });
  console.log("dev09b-edit", JSON.stringify({ browser: browser.version(), metrics, resources, browserTimings }));
});
