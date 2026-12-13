import { expect, test } from "@playwright/test";
import { cameraLimits, cameraPixels } from "@rocket-laboratory/contracts/camera";
import { captureLaunchVehicle, launchMoment, prepareLaunch, updateLaunch } from "@rocket-laboratory/contracts/launch";
import { captureRecovery } from "@rocket-laboratory/contracts/recovery";
import { captureSpaceport, createFacility, createSpaceport, facilityKinds, spaceportLimits } from "@rocket-laboratory/contracts/spaceport";
import type { VehicleResult } from "@rocket-laboratory/contracts/vehicle";
import { CameraProjectionCache, FrameBatch } from "@rocket-laboratory/render-2d/workspace";
import { educationAssemblyFixture } from "./education-assembly-fixture";

test.use({ locale: "en-US" });
const value = <T>(result: VehicleResult<T>) => { if (!result.ok) throw Error(result.issue.path); return result.value; };

test("measures one to four shared views of 128 parts and 48 facilities", async ({ page, context, browser }) => {
  test.skip(process.env.RL_DEV12_TIMING !== "1", "Opt-in timing");
  test.setTimeout(35_000);
  const base = createSpaceport("Timing layout", "coast");
  const port = value(captureSpaceport({ ...base, facilities: [...base.facilities, ...Array.from(
    { length: spaceportLimits.facilities - base.facilities.length }, (_, index) =>
      createFacility(facilityKinds[index % facilityKinds.length]!, [index % 8 - 4, Math.floor(index / 8) - 3, 0.25]))] }));
  const vehicle = value(captureLaunchVehicle(educationAssemblyFixture(128)));
  const defaults = { view: "side", quality: "standard", theme: "dark", hiddenLayers: [] } as const;
  const setup = prepareLaunch(vehicle, "deck", { spaceport: port, initialView: defaults,
    recovery: value(captureRecovery("deck", vehicle.scene, port)) });
  const ready = updateLaunch(setup, { type: "prepared", sessionId: setup.id });
  const run = updateLaunch(ready, { type: "start", sessionId: setup.id });
  const samples = Array.from({ length: 36 }, (_, i) =>
    launchMoment(updateLaunch(run, { type: "tick", sessionId: setup.id, elapsedMs: 5650 + i * 40 })));

  const response = page.waitForResponse(item => new URL(item.url()).pathname.split("/").at(-1)?.startsWith("canvas-") === true);
  await page.goto("/launch-check.html");
  const url = (await response).url();
  await expect(page.locator(".camera-workspace").getByRole("combobox", { name: "View from", exact: true })).toBeEnabled();
  await page.locator("summary").getByText("Cameras", { exact: true }).click();
  const uiTimes = [];
  const lens = page.getByRole("combobox", { name: "Camera preset", exact: true });
  for (const count of [1, 2, 3, 4]) {
    const start = performance.now();
    await page.getByRole("combobox", { name: "Number of views", exact: true }).selectOption(String(count));
    await expect(page.locator(".camera-pane .viewport[tabindex='0']")).toHaveCount(count);
    const ready = performance.now() - start;
    const changes = [];
    const framed = [];
    for (const mode of ["pad", "front", "ground", "free"]) {
      const begin = performance.now();
      await lens.selectOption(mode);
      await expect(page.locator("[data-camera-id='1']")).toHaveAttribute("data-camera-mode", mode);
      changes.push(performance.now() - begin);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      framed.push(performance.now() - begin);
    }
    uiTimes.push({ count, ready, changes, framed });
  }
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide")));
  const cdp = await context.newCDPSession(page);
  const heap = async () => {
    await cdp.send("HeapProfiler.collectGarbage");
    return (await cdp.send("Runtime.getHeapUsage")).usedSize;
  };
  const before = await heap();
  // Use the production scheduler and cache with the already loaded static Canvas module.
  const figures = await page.evaluate(async ({ url, port, vehicle, samples, defaults, budgets, batch, cache }) => {
    const { CanvasRenderer } = await import(/* @vite-ignore */ url) as typeof import("@rocket-laboratory/render-2d");
    const Batch = Function("return (" + batch + ")")() as typeof FrameBatch;
    const Cache = Function("return (" + cache + ")")() as typeof CameraProjectionCache;
    function stats(values: readonly number[]) {
      const sorted = values.toSorted((a, b) => a - b);
      const n = sorted.length;
      return { n, mean: values.reduce((sum, item) => sum + item, 0) / Math.max(1, n),
        median: ((sorted[Math.floor((n - 1) / 2)] ?? 0) + (sorted[Math.floor(n / 2)] ?? 0)) / 2,
        p95: sorted[Math.ceil(n * 0.95) - 1] ?? 0, max: sorted.at(-1) ?? 0 };
    }
    const cases = [];
    for (const count of [1, 2, 3, 4]) {
      const scheduler = new Batch();
      const cache = new Cache();
      const group = Array.from({ length: count }, (_, index) => {
        const canvas = document.createElement("canvas");
        canvas.style.cssText = "position:fixed; top:0;left:0;width:800px;height:460px";
        document.body.append(canvas);
        const renderer = new CanvasRenderer(canvas, reason => { throw Error(reason); }, { scheduler, cache });
        const view = (["side", "front", "top", "side"] as const)[index]!;
        renderer.setSettings({ ...defaults, view });
        renderer.setAssembly(vehicle.scene);
        renderer.setCameraPlan({ view, zoom: 1, pan: [0, 0], mode: "free" }, budgets[count]!.standard);
        renderer.setLaunchDisplay({ spaceport: port, moment: samples[0]!, facilities: true, effects: "full" });
        renderer.initialize();
        return { canvas, renderer, view };
      });
      const launch = (moment: typeof samples[number]) => ({ spaceport: port, moment, facilities: true, effects: "full" } as const);
      const firstStart = performance.now();
      for (const { renderer } of group) {
        renderer.resize(800, 460, 2);
        renderer.draw();
      }
      const firstMs = performance.now() - firstStart;
      const applicable = count === 1 ? (["low", "standard", "high"] as const) : (["standard", "high"] as const);
      const qualities = applicable.map(quality => {
        for (const { renderer, view } of group) {
          renderer.setSettings({ ...defaults, view, quality });
          renderer.setCameraPlan({ view, zoom: 1, pan: [0, 0], mode: "free" }, budgets[count]![quality]);
        }
        const times = samples.map(sample => {
          const start = performance.now();
          for (const { renderer } of group) { renderer.setLaunchDisplay(launch(sample)); renderer.draw(); }
          return performance.now() - start;
        });
        return { quality, buffers: group.map(({ canvas }) => canvas.width * canvas.height * 4), ...stats(times) };
      });
      const outlineCosts = count === 4 ? await (async () => {
        const prototype = CanvasRenderingContext2D.prototype;
        const stroke = prototype.stroke;
        const diagnostic = async (suppress: boolean) => {
          let outlines = 0;
          prototype.stroke = function (path?: Path2D) {
            if (this.strokeStyle === "rgba(145, 168, 192, 0.47)") { outlines++; if (suppress) return; }
            Reflect.apply(stroke, this, path ? [path] : []);
          };
          try {
            const durations = [];
            for (const sample of samples) {
              await new Promise(requestAnimationFrame);
              const start = performance.now();
              for (const { renderer } of group) { renderer.setLaunchDisplay(launch(sample)); renderer.draw(); }
              durations.push(performance.now() - start);
            }
            return { outlines, ...stats(durations) };
          } finally { prototype.stroke = stroke; }
        };
        return { retained: await diagnostic(false), isolated: await diagnostic(true) };
      })() : null;
      const intervals: number[] = [];
      let last = 0;
      let frames = 0;
      let draws = 0;
      const startFrames = scheduler.requestCount;
      const begin = performance.now();
      for (const [index, { renderer, view }] of group.entries()) {
        const draw = renderer.draw.bind(renderer);
        renderer.setSettings({ ...defaults, view });
        renderer.setCameraPlan({ view, zoom: 1, pan: [0, 0], mode: "free" }, budgets[count]!.standard);
        renderer.draw = () => {
          draws++;
          if (index === 0) {
            const now = performance.now();
            if (last) intervals.push(now - last);
            last = now;
            frames++;
          }
          draw();
        };
      }
      for (const sample of samples) {
        for (const { renderer } of group) renderer.setLaunchDisplay(launch(sample));
        await new Promise(requestAnimationFrame);
      }
      const duration = performance.now() - begin;
      const removed = group.at(-1)!;
      removed.renderer.dispose();
      const removedBytes = removed.canvas.width * removed.canvas.height * 4;
      for (const { canvas, renderer } of group) { renderer.dispose(); canvas.remove(); }
      cache.clear();
      cases.push({ count, firstMs, qualities, intervals: stats(intervals), fps: frames * 1000 / duration, draws, outlineCosts,
        requests: scheduler.requestCount - startFrames, removedBytes, released: group.reduce((sum, item) => sum + item.canvas.width * item.canvas.height * 4, 0) });
    }
    return cases;
  }, { url, port, vehicle, samples, defaults, batch: FrameBatch.toString(), cache: CameraProjectionCache.toString(),
    budgets: Object.fromEntries([1, 2, 3, 4].map(count => [count, {
      low: cameraPixels("low", count), standard: cameraPixels("standard", count), high: cameraPixels("high", count),
    }])) });
  for (const row of figures) {
    expect(row.removedBytes).toBe(0);
    expect(row.released).toBe(0);
    for (const result of row.qualities) {
      expect(result.buffers.reduce((sum, item) => sum + item, 0)).toBeLessThanOrEqual(cameraLimits.pixels[result.quality] * 4);
    }
  }
  const after = await heap();
  await cdp.detach();
  console.log("dev12-cameras", JSON.stringify({ browser: browser.version(), figures, uiTimes, heapBefore: before, heapAfter: after }));
});
