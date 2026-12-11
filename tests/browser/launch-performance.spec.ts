import { expect, test } from "@playwright/test";
import { captureLaunchVehicle, launchBounds, launchEffectBudget, launchMoment, prepareLaunch, updateLaunch } from "@rocket-laboratory/contracts/launch";
import type { LaunchCapture } from "@rocket-laboratory/contracts/launch";
import { educationAssemblyFixture } from "./education-assembly-fixture";

test.use({ locale: "en-US" });

test("measures scripted scene preparation, quality, playback and bounded disposal", async ({ page, browser, context }) => {
  test.skip(process.env.RL_DEV10_TIMING !== "1", "Opt-in timing");
  const fixture = educationAssemblyFixture(128);
  const start = performance.now();
  let capture: LaunchCapture | undefined;
  for (let sample = 0; sample < 24; sample++) {
    const result = captureLaunchVehicle(fixture);
    if (!result.ok) throw new Error(result.issue.path + " " + result.issue.code);
    capture = result.value;
  }
  const captureMs = (performance.now() - start) / 24;
  const ready = prepareLaunch(capture!, "ascent");
  const command = { sessionId: ready.id };
  let run = updateLaunch(updateLaunch(ready, { ...command, type: "prepared" }), { ...command, type: "start" });
  const moments = Array.from({ length: 36 }, (_, i) => {
    run = updateLaunch(run, { ...command, type: "tick", elapsedMs: 5200 + i * 40 });
    return launchMoment(run);
  });
  const documentBytes = Buffer.byteLength(JSON.stringify(capture));
  const eventBytes = Buffer.byteLength(JSON.stringify(updateLaunch(run, { ...command, type: "tick", elapsedMs: launchBounds.visualMs }).events));
  await page.addInitScript(() => {
    const fill = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, width, height) {
      if (this.canvas.closest(".launch-viewport") && !document.body.dataset.firstPadMs) {
        document.body.dataset.firstPadMs = String(performance.now());
      }
      fill.call(this, x, y, width, height);
    };
  });
  const canvasResponse = page.waitForResponse(response => /\/assets\/canvas-[^/]+\.js$/.test(response.url()));
  await page.goto("/launch-check.html");
  const url = (await canvasResponse).url();
  const session = await context.newCDPSession(page);
  const results = await page.evaluate(async ({ url, scene, moments }) => {
    const { CanvasRenderer } = await import(/* @vite-ignore */ url) as typeof import("@rocket-laboratory/render-2d");
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "width:800px;height:460px;position:fixed;top:0;left:0";
    document.body.append(canvas);
    const renderer = new CanvasRenderer(canvas, reason => { throw new Error(reason); });
    function summary(samples: number[]) {
      return { mean: samples.reduce((a, b) => a + b, 0) / samples.length,
        p95: samples.toSorted((a, b) => a - b)[Math.ceil(samples.length * 0.95) - 1] };
    }
    function time(fn: () => void) {
      const start = performance.now();
      fn();
      return performance.now() - start;
    }
    const settings = { view: "side", quality: "low", theme: "dark", hiddenLayers: [] } as const;
    renderer.setSettings(settings);
    renderer.setAssembly(scene);
    const initMs = time(() => { renderer.initialize(); });
    renderer.resize(800, 460, 2);
    const firstMs = time(() => renderer.draw());
    const staticExterior = summary(moments.map(() => time(() => renderer.draw())));
    const mode = { facilities: true, effects: "full" as const };
    renderer.setLaunchDisplay({ ...mode, moment: moments[0]! });
    const firstStageMs = time(() => renderer.draw());
    const qualityRows = (["low", "standard", "high"] as const).map(quality => {
      renderer.setSettings({ ...settings, quality });
      const disabled = summary(moments.map(moment => time(() => {
        renderer.setLaunchDisplay({ ...mode, moment, effects: "off" });
        renderer.draw();
      })));
      const enabled = summary(moments.map(moment => time(() => {
        renderer.setLaunchDisplay({ ...mode, moment });
        renderer.draw();
      })));
      return { quality, disabled, enabled, bufferBytes: canvas.width * canvas.height * 4 };
    });
    renderer.setSettings({ ...settings, quality: "standard" });
    const frameTimes: number[] = [];
    let previous = 0;
    const paint = renderer.draw.bind(renderer);
    renderer.draw = () => {
      const now = performance.now();
      if (previous !== 0) frameTimes.push(now - previous);
      previous = now;
      paint();
    };
    for (const moment of moments) {
      renderer.setLaunchDisplay({ ...mode, moment });
      await new Promise(requestAnimationFrame);
    }
    const disposeMs = time(() => renderer.dispose());
    canvas.remove();
    let pending: { key: string; start: number } | undefined;
    document.addEventListener("click", event => {
      if (!(event.target instanceof HTMLElement) || !event.target.closest(".launch-actions")) return;
      const key = { "Prepare scene": "prepare", "Start launch scene": "start", "Cancel scene": "cancel",
        "Restart scene": "restart", "Stop scene": "stop" }[event.target.textContent ?? ""];
      if (key) pending = { key, start: performance.now() };
    }, true);
    new MutationObserver(() => {
      if (!pending) return;
      document.body.dataset[pending.key + "Ms"] = String(performance.now() - pending.start);
      pending = undefined;
    }).observe(document.querySelector(".launch-review")!, { childList: true, subtree: true, attributes: true,
      attributeFilter: ["data-launch-phase"] });
    return { initMs, firstMs, staticExterior, firstStageMs, qualityRows, frameTimes: summary(frameTimes), disposeMs };
  }, { url, scene: capture!.scene, moments });
  await session.send("HeapProfiler.collectGarbage");
  const before = await session.send("Runtime.getHeapUsage");
  const retained = await page.evaluate(async ({ url, scene, moment }) => {
    const { CanvasRenderer } = await import(/* @vite-ignore */ url) as typeof import("@rocket-laboratory/render-2d");
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "width:800px;height:460px;position:fixed;top:0;left:0";
    document.body.append(canvas);
    const buffers = Array.from({ length: 16 }, () => {
      const renderer = new CanvasRenderer(canvas, reason => { throw new Error(reason); });
      renderer.setAssembly(scene);
      renderer.setLaunchDisplay({ moment, effects: "full", facilities: true });
      renderer.initialize();
      renderer.draw();
      renderer.dispose();
      return canvas.width * canvas.height * 4;
    });
    canvas.remove();
    return buffers;
  }, { url, scene: capture!.scene, moment: moments[0]! });
  expect(retained.every(bytes => bytes === 0)).toBe(true);
  await session.send("HeapProfiler.collectGarbage");
  const after = await session.send("Runtime.getHeapUsage");
  await session.detach();
  for (const label of ["Prepare scene", "Start launch scene", "Cancel scene", "Restart scene", "Stop scene"]) {
    await page.getByRole("button", { name: label, exact: true }).click();
  }
  const ui = await page.evaluate(() => ({ ...document.body.dataset }));
  expect(Object.keys(ui)).toEqual(["firstPadMs", "prepareMs", "startMs", "cancelMs", "restartMs", "stopMs"]);
  const bounds = (["low", "standard", "high"] as const).map(quality => launchEffectBudget(quality, "full"));
  console.log("dev10-launch", JSON.stringify({ browser: browser.version(), captureMs, documentBytes, eventBytes, bounds, results,
    heapBefore: before.usedSize, heapAfter: after.usedSize, ui }));
});
