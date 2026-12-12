import { expect, test } from "@playwright/test";
import { captureLaunchVehicle, launchMoment, prepareLaunch, updateLaunch } from "@rocket-laboratory/contracts/launch";
import type { LaunchSession } from "@rocket-laboratory/contracts/launch";
import { captureRecovery } from "@rocket-laboratory/contracts/recovery";
import type { VehicleResult } from "@rocket-laboratory/contracts/vehicle";
import { educationAssemblyFixture } from "./education-assembly-fixture";

test.use({ locale: "en-US" });

function unwrap<T>(result: VehicleResult<T>) {
  if (!result.ok) throw new Error(result.issue.path + " " + result.issue.code);
  return result.value;
}

function mean(operation: () => unknown) {
  const start = performance.now();
  for (let i = 0; i < 24; i++) operation();
  return (performance.now() - start) / 24;
}

test("measures maximum visual layouts and their control-room handoff", async ({ page, browser, context }) => {
  test.skip(process.env.RL_DEV10A_TIMING !== "1", "Opt-in timing");
  const begin = performance.now();
  const { captureSpaceport, createFacility, createSpaceport, decodeSpaceport, encodeSpaceport, facilityKinds, spaceportLimits } =
    await import("@rocket-laboratory/contracts/spaceport");
  const registryMs = performance.now() - begin;
  const { editSpaceport, startSpaceportHistory, travelSpaceport } = await import("@rocket-laboratory/contracts/spaceport-editor");
  const base = createSpaceport("Timing layout", "coast");
  const facilities = [...base.facilities, ...Array.from({ length: spaceportLimits.facilities - base.facilities.length }, (_, index) =>
    createFacility(facilityKinds[index % facilityKinds.length]!, [index % 8 - 4, Math.floor(index / 8) - 3, 0.25]))];
  const design = { ...base, environment: { ...base.environment, daylight: "night", sky: "rain" } as const, facilities };
  const captured = unwrap(captureSpaceport(design));
  const vehicle = unwrap(captureLaunchVehicle(educationAssemblyFixture(128)));
  const startScene = (prepared: LaunchSession) => updateLaunch(updateLaunch(prepared, { type: "prepared", sessionId: prepared.id }),
    { type: "start", sessionId: prepared.id });
  const running = startScene(prepareLaunch(vehicle, "spaceflight"));
  const deck = startScene(prepareLaunch(vehicle, "deck", { spaceport: captured,
    initialView: { view: "side", quality: "standard", theme: "dark", hiddenLayers: [] },
    recovery: unwrap(captureRecovery("deck", vehicle.scene, captured)) }));
  const framesOf = (running: LaunchSession, start: number) => Array.from({ length: 36 }, (_, i) => launchMoment(updateLaunch(running,
    { type: "tick", sessionId: running.id, elapsedMs: start + 40 * i })));
  const flightFrames = { atmosphere: framesOf(running, 7100), deployment: framesOf(running, 12500), recovery: framesOf(deck, 5650) };
  const previous = startSpaceportHistory({ ...design, facilities: facilities.slice(0, -1) });
  const selected = facilities[0]!.id;
  const add = { type: "add", kind: "camera" } as const;
  const remove = { type: "remove", ids: [selected] } as const;
  const clone = { type: "clone", ids: [selected] } as const;
  const changed = unwrap(editSpaceport(previous, add));
  const movedBack = unwrap(travelSpaceport(changed, "undo"));
  const wire = unwrap(encodeSpaceport(design));
  const data = { registryMs, facilityCount: facilities.length, wireBytes: Buffer.byteLength(wire),
    sceneBytes: Buffer.byteLength(JSON.stringify(captured.scene)),
    validateMs: mean(() => unwrap(decodeSpaceport(wire))), captureMs: mean(() => unwrap(captureSpaceport(design))),
    addMs: mean(() => unwrap(editSpaceport(previous, add))), removeMs: mean(() => unwrap(editSpaceport(changed, remove))),
    cloneMs: mean(() => unwrap(editSpaceport(previous, clone))), undoMs: mean(() => unwrap(travelSpaceport(changed, "undo"))),
    redoMs: mean(() => unwrap(travelSpaceport(movedBack, "redo"))) };

  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, width, height) {
      if (this.canvas.closest(".launch-viewport") && !document.body.dataset.firstPadMs) {
        document.body.dataset.firstPadMs = String(performance.now());
      }
      draw.call(this, x, y, width, height);
    };
  });
  const canvasResponse = page.waitForResponse(response => /\/assets\/canvas-[^/]+\.js$/.test(response.url()));
  await page.goto("/launch-check.html");
  const url = (await canvasResponse).url();
  const cdp = await context.newCDPSession(page);
  await cdp.send("HeapProfiler.collectGarbage");
  const before = await cdp.send("Runtime.getHeapUsage");
  const graphics = await page.evaluate(async ({ url, captured, vehicle, flightFrames }) => {
    const { CanvasRenderer } = await import(/* @vite-ignore */ url) as typeof import("@rocket-laboratory/render-2d");
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "width:800px;height:460px;position:fixed;top:0;left:0";
    document.body.append(canvas);
    const renderer = new CanvasRenderer(canvas, reason => { throw new Error(reason); });
    const initial = { view: "side", quality: "standard", theme: "dark", hiddenLayers: [] } as const;
    const display = { moment: { lift: 0.2, plume: 0.8, sceneMs: 5500 }, effects: "full", facilities: true, spaceport: captured } as const;
    renderer.setSettings(initial);
    renderer.setAssembly(vehicle.scene);
    renderer.setLaunchDisplay(display);
    renderer.initialize();
    renderer.resize(800, 460, 2);
    const begin = performance.now();
    renderer.draw();
    const firstMs = performance.now() - begin;
    function stats(values: number[]) {
      return { mean: values.reduce((sum, item) => sum + item, 0) / values.length,
        p95: values.toSorted((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1] };
    }
    const qualities = (["low", "standard", "high"] as const).map(quality => {
      renderer.setSettings({ ...initial, quality });
      const times: number[] = [];
      for (let i = 0; i < 36; i++) {
        const start = performance.now();
        renderer.setLaunchDisplay({ ...display, moment: { ...display.moment, sceneMs: 5500 + 12 * i, lift: i / 36 } });
        renderer.draw();
        times.push(performance.now() - start);
      }
      return { quality, buffer: canvas.width * canvas.height * 4, ...stats(times) };
    });
    renderer.setSettings(initial);
    const frames: number[] = [];
    let last = 0;
    const draw = renderer.draw.bind(renderer);
    renderer.draw = () => {
      const now = performance.now();
      if (last) frames.push(now - last);
      last = now;
      draw();
    };
    for (let i = 0; i < 36; i++) {
      renderer.setLaunchDisplay({ ...display, moment: { ...display.moment, sceneMs: 5500 + 12 * i, lift: i / 36 } });
      await new Promise(requestAnimationFrame);
    }
    const groundIntervals = stats(frames);
    const firstStart = performance.now();
    renderer.setLaunchDisplay({ ...display, moment: flightFrames.atmosphere[0]! });
    renderer.draw();
    const firstFlightMs = performance.now() - firstStart;
    const flightQualities = (["low", "standard", "high"] as const).map(quality => {
      renderer.setSettings({ ...initial, quality });
      const measure = (segment: typeof flightFrames.atmosphere) => stats(segment.map(moment => {
        const start = performance.now();
        renderer.setLaunchDisplay({ ...display, moment });
        renderer.draw();
        return performance.now() - start;
      }));
      return { quality, atmosphere: measure(flightFrames.atmosphere), deployment: measure(flightFrames.deployment) };
    });
    renderer.setSettings(initial);
    frames.length = 0;
    last = 0;
    for (const moment of flightFrames.deployment) {
      renderer.setLaunchDisplay({ ...display, moment });
      await new Promise(requestAnimationFrame);
    }
    const flightIntervals = stats(frames);
    renderer.resize(800, 460, 2);
    const firstRecovery = performance.now();
    renderer.setLaunchDisplay({ ...display, moment: flightFrames.recovery[0]! });
    renderer.draw();
    const firstRecoveryMs = performance.now() - firstRecovery;
    const recoveryQualities = (["low", "standard", "high"] as const).map(quality => {
      renderer.setSettings({ ...initial, quality });
      const timing = stats(flightFrames.recovery.map(moment => {
        const start = performance.now();
        renderer.setLaunchDisplay({ ...display, moment });
        renderer.draw();
        return performance.now() - start;
      }));
      return { quality, buffer: canvas.width * canvas.height * 4, ...timing };
    });
    renderer.setSettings(initial);
    frames.length = 0;
    last = 0;
    for (const moment of flightFrames.recovery) {
      renderer.setLaunchDisplay({ ...display, moment });
      await new Promise(requestAnimationFrame);
    }
    const recoveryIntervals = stats(frames);
    renderer.dispose();
    const released = canvas.width * canvas.height * 4;
    const repeated = [];
    for (let i = 0; i < 16; i++) {
      renderer.setAssembly(vehicle.scene);
      renderer.setLaunchDisplay({ ...display, moment: flightFrames.recovery.at(-1)! });
      renderer.initialize();
      renderer.draw();
      renderer.dispose();
      repeated.push(canvas.width * canvas.height * 4);
    }
    canvas.remove();
    let pending: { code: string; time: number } | null = null;
    document.addEventListener("click", event => {
      if (!(event.target instanceof HTMLElement)) return;
      const code = { "Add facility": "add", "Undo": "undo", "Redo": "redo", "Pause scene": "pause", "Continue scene": "resume" }[
        event.target.textContent ?? ""];
      if (code) pending = { code, time: performance.now() };
    }, true);
    new MutationObserver(() => {
      if (!pending) return;
      document.body.dataset[pending.code + "Ms"] = String(performance.now() - pending.time);
      pending = null;
    }).observe(document.body, { subtree: true, childList: true, attributes: true,
      attributeFilter: ["data-spaceport-revision", "data-held"] });
    return { firstMs, qualities, groundIntervals, firstFlightMs, flightQualities, flightIntervals,
      firstRecoveryMs, recoveryQualities, recoveryIntervals, released, repeated };
  }, { url, captured, vehicle, flightFrames });
  expect(graphics.released).toBe(0);
  expect(graphics.recoveryQualities.map(quality => quality.buffer)).toEqual([1_472_000, 3_312_000, 5_888_000]);
  expect(graphics.repeated).toEqual(Array<number>(16).fill(0));
  await cdp.send("HeapProfiler.collectGarbage");
  const after = await cdp.send("Runtime.getHeapUsage");
  await cdp.detach();
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  for (const action of ["Design a spaceport", "Add facility", "Undo", "Redo", "Mission Control", "Prepare scene",
    "Start launch scene", "Pause scene", "Continue scene", "Stop scene"]) await click(action);
  const ui = await page.evaluate(() => ({ ...document.body.dataset }));
  expect(Object.keys(ui)).toEqual(["firstPadMs", "addMs", "undoMs", "redoMs", "pauseMs", "resumeMs"]);
  console.log("dev10a-spaceport", JSON.stringify({ browser: browser.version(), data, graphics,
    heapBefore: before.usedSize, heapAfter: after.usedSize, ui }));
});
