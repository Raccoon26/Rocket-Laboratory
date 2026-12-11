import { expect, test } from "@playwright/test";
import type { FrameDefinition, ScienceState } from "@rocket-laboratory/contracts/science";

test.use({ locale: "ko-KR" });

test("measures renderer costs and compares the CPU experiment with Canvas unavailable", async ({ page }) => {
  test.skip(process.env.RL_DEV08_TIMING !== "1", "Opt-in timing");
  const canvasChunk = page.waitForResponse(response => /\/assets\/canvas-[^/]+\.js$/.test(response.url()));
  await page.goto("/render-check.html");
  const url = (await canvasChunk).url();
  const metrics = await page.evaluate(async source => {
    const { CanvasRenderer } = await import(/* @vite-ignore */ source) as typeof import("@rocket-laboratory/render-2d");
    const frame = { version: 1, frameId: "bench", originId: "origin", axes: ["x", "y", "z"],
      handedness: "right", positionUnit: "m" } as const satisfies FrameDefinition;
    const states: ScienceState[] = Array.from({ length: 64 }, (_, index) => ({
      version: 1, stateId: "s" + index, runId: "bench", seq: 0, frameId: frame.frameId,
      time: { version: 1, epochId: "bench", scale: "simulation", seconds: 0, outputSeq: 0, eventSeq: 0,
        validSeconds: { min: 0, max: 1, minInclusive: true, maxInclusive: true } },
      position: [(index % 8 - 3.5) / 2, ((index >> 3) - 3.5) / 2, 0],
      velocity: [0, 0, 0], units: { position: "m", velocity: "m/s" }, verification: "LIMITED",
    }));
    const longTasks: number[] = [];
    const observer = new PerformanceObserver(list => longTasks.push(...list.getEntries().map(entry => entry.duration)));
    if (PerformanceObserver.supportedEntryTypes.includes("longtask")) observer.observe({ entryTypes: ["longtask"] });
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "width:800px;height:460px;position:fixed;top:0;left:0;z-index:10";
    document.body.append(canvas);
    const memory = () => (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null;
    const heapBefore = memory();
    const targets = [];
    const initStart = performance.now();
    const renderer = new CanvasRenderer(canvas, reason => { throw new Error(reason); });
    const initialized = renderer.initialize();
    const initMs = performance.now() - initStart;
    const draw = renderer.draw.bind(renderer);
    let samples: number[] = [];
    let frameTimes: number[] = [];
    let motionTimes: number[] = [];
    let dirtyAt: number | null = null;
    renderer.draw = () => {
      const start = performance.now();
      draw();
      const end = performance.now();
      samples.push(end - start);
      frameTimes.push(start);
      if (dirtyAt !== null) motionTimes.push(end - dirtyAt);
      dirtyAt = null;
    };
    const next = () => new Promise(requestAnimationFrame);
    for (let i = 0; i < 4; i++) await next();
    const firstMs = (frameTimes[0] ?? performance.now()) - initStart;
    const stats = (values: number[]) => {
      const sorted = values.toSorted((a, b) => a - b);
      const pick = (p: number) => sorted[Math.ceil(sorted.length * p) - 1] ?? 0;
      return { mean: values.reduce((sum, value) => sum + value, 0) / values.length, median: pick(0.5), p95: pick(0.95) };
    };
    for (const quality of ["low", "standard", "high"] as const) for (const objects of [1, 64]) {
      renderer.setSettings({ view: "top", quality, theme: "dark", hiddenLayers: [] });
      renderer.begin("bench", frame);
      renderer.receive({ states: states.slice(0, objects), eventId: null });
      renderer.resize(800, 460, 2);
      for (let i = 0; i < 4; i++) await next();
      samples = [];
      frameTimes = [];
      motionTimes = [];
      for (let i = 0; i < 38; i++) {
        await next();
        dirtyAt ??= performance.now();
        renderer.pan(i % 2 ? 1 : -1, 0);
      }
      for (let i = 0; i < 3; i++) await next();
      targets.push({ quality, objects, frames: samples.length, drawMs: stats(samples),
        frameIntervalMs: stats(frameTimes.slice(1).map((value, index) => value - frameTimes[index]!)),
        inputToDrawMs: stats(motionTimes), bufferBytes: canvas.width * canvas.height * 4 });
    }
    const beforeIdle = samples.length;
    for (let i = 0; i < 8; i++) await next();
    const idleFrames = samples.length - beforeIdle;
    const repeats = [];
    renderer.dispose();
    for (let i = 0; i < 5; i++) {
      const start = performance.now();
      renderer.initialize();
      renderer.dispose();
      repeats.push(performance.now() - start);
    }
    const releasedBytes = canvas.width * canvas.height * 4;
    const heapAfter = memory();
    canvas.remove();
    observer.disconnect();
    return { initialized, initMs, firstMs, targets, repeats, releasedBytes, idleFrames, longTasks, heapBefore, heapAfter };
  }, url);
  expect(metrics.initialized).toBe(true);
  expect(metrics.targets.every(target => target.frames > 0)).toBe(true);
  expect(metrics.releasedBytes).toBe(0);
  expect(metrics.idleFrames).toBe(0);

  await page.addInitScript(() => {
    if (location.search === "?canvas=off") {
      Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null });
    }
  });
  const comparison = [];
  for (const mode of ["off", "on", "on", "off", "off", "on"]) {
    await page.goto("/render-check.html?canvas=" + mode);
    if (mode === "on") await expect(page.getByLabel("보는 방향")).toBeEnabled();
    else await expect(page.getByText("이 브라우저에서 2D 화면을 열 수 없습니다. 실험을 시작하고 결과를 읽을 수 있습니다.")).toBeVisible();
    await page.getByLabel("실험 예제").selectOption("circular-orbit");
    const measurement = await page.evaluate(async () => {
      const status = document.querySelector('.experiment-panel [role="status"]')!;
      const start = performance.now();
      const button = document.querySelector<HTMLButtonElement>(".experiment-controls button")!;
      await new Promise<void>(resolve => {
        const observer = new MutationObserver(() => {
          if (status.textContent?.endsWith("완료")) { observer.disconnect(); resolve(); }
        });
        observer.observe(status, { childList: true, subtree: true, characterData: true });
        button.click();
      });
      return { timeMs: performance.now() - start, result: document.querySelector('[aria-label="실험 결과"]')!.textContent };
    });
    comparison.push({ mode, ...measurement });
  }
  expect(new Set(comparison.map(item => item.result)).size).toBe(1);
  console.log("dev08-render", JSON.stringify({ ...metrics, comparison: comparison.map(({ mode, timeMs }) => ({ mode, timeMs })) }));
});
