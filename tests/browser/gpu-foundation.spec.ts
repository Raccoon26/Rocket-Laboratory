import { expect, test } from "@playwright/test";
import type { RunConfig } from "@rocket-laboratory/contracts/cpu";

const fixture: RunConfig = { fixture: "exponential", method: "adaptive", end: 2, step: 0.2,
  min: 1e-9, max: 0.4, absolute: 1e-12, relative: 1e-12, attempts: 10_000, rhs: 120_000 };

for (const base of ["/", "/Rocket-Laboratory/"]) {
  test("loads GPU code on demand and retains CPU-only operation at " + base, async ({ page, context, baseURL }) => {
    const local: string[] = [];
    const foreign: string[] = [];
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      (url.origin === baseURL ? local : foreign).push(url.pathname);
      return url.origin === baseURL ? route.continue() : route.abort();
    });
    await context.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
    await context.route("**/inspect.worker-*.js", async (route) => {
      const original = await route.fetch();
      const body = 'Object.defineProperty(navigator, "gpu", { value: undefined });\n' + await original.text();
      await route.fulfill({ response: original, body });
    });
    await page.goto(base + "gpu-check.html");
    await expect(page.getByRole("heading", { name: "Optional WebGPU check" })).toBeVisible();

    const runCpu = async () => page.evaluate(async (config) => {
      const cpu = await window.gpuCheck.cpu();
      await cpu.initialize();
      try {
        const result = await cpu.run(config);
        const last = result.last;
        return { state: result.state, values: last?.values, time: last?.science.time.seconds, rhs: last?.rhs };
      } finally {
        await cpu.dispose();
      }
    }, fixture);

    const baseline = await runCpu();
    expect(local.filter((path) => /assets\/(?:webgpu|inspect\.worker)-/.test(path))).toEqual([]);
    const preGpuCount = local.length;
    const result = await page.evaluate(async () => ({
      page: await window.gpuCheck.window(),
      worker: await window.gpuCheck.worker(),
      secure: isSecureContext,
      isolated: crossOriginIsolated,
    }));
    expect(result).toMatchObject({ secure: true, isolated: false,
      page: { first: { scope: "window", state: "UNSUPPORTED", api: false, probe: "NOT_RUN" } },
      worker: { fault: null, result: { first: { scope: "dedicated-worker", state: "UNSUPPORTED", api: false } } },
    });
    const requests = local.slice(preGpuCount).filter((path) => path.endsWith(".js"));
    expect(requests.some((path) => /assets\/webgpu-/.test(path))).toBe(true);
    expect(requests.every((path) => path.startsWith(base + "assets/"))).toBe(true);
    expect(baseline).toMatchObject({ state: "COMPLETED", time: 2, rhs: 1287 });
    expect(Math.abs(baseline.values![0] - Math.exp(2))).toBeLessThan(3e-9);
    expect(await runCpu()).toEqual(baseline);
    expect(foreign).toEqual([]);
  });
}

test("a missing adapter, device refusal, and mocked GPU loss leave CPU results intact", async ({ page }) => {
  await page.goto("/gpu-check.html");
  const result = await page.evaluate(async (config) => {
    let requests = 0;
    const limits = { maxBufferSize: 32, maxStorageBufferBindingSize: 16, maxStorageBuffersPerShaderStage: 1,
      maxComputeWorkgroupSizeX: 4, maxComputeInvocationsPerWorkgroup: 4, maxComputeWorkgroupsPerDimension: 1,
      maxBindGroups: 1, maxBindingsPerBindGroup: 1 };
    const device = Object.assign(new EventTarget(), {
      limits, features: new Set(), lost: Promise.resolve({ reason: "unknown", message: "synthetic loss" }),
      destroy() {}, pushErrorScope() {}, async popErrorScope() { return null; },
      createShaderModule() { return { getCompilationInfo: () => new Promise(() => {}) }; },
    });
    Object.defineProperty(navigator, "gpu", { value: {
      async requestAdapter() {
        if (++requests === 1) return null;
        const fail = requests === 2;
        return { info: {}, limits, features: new Set(), async requestDevice() {
          if (fail) throw new Error("synthetic refusal");
          return device;
        } };
      },
    } });
    const cpu = await window.gpuCheck.cpu();
    await cpu.initialize();
    try {
      const job = cpu.run(config);
      const first = (await window.gpuCheck.window()).first;
      const second = (await window.gpuCheck.window()).first;
      const third = (await window.gpuCheck.window()).first;
      const science = await job;
      return { requests, codes: [first.fault?.code, second.fault?.code, third.fault?.code],
        state: science.state, values: science.last?.values, rhs: science.last?.rhs };
    } finally {
      await cpu.dispose();
    }
  }, fixture);
  expect(result).toMatchObject({
    requests: 3, codes: ["ADAPTER_MISSING", "DEVICE_REQUEST_FAILED", "DEVICE_LOST"], state: "COMPLETED", rhs: 1287,
  });
  expect(Math.abs(result.values![0] - Math.exp(2))).toBeLessThan(3e-9);
});

test("records the installed browser's real WebGPU API, adapter, device and probe", async ({ page, context, baseURL }) => {
  test.skip(process.env.RL_REAL_WEBGPU !== "1", "Local hardware inspection only");
  await context.route("**/*", (route) => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
  await page.goto("/gpu-check.html");
  const diagnostics = await page.evaluate(async () => ({
    window: await window.gpuCheck.window("default", true),
    worker: await window.gpuCheck.worker("default", true),
  }));
  expect(diagnostics.window.first.secure).toBe(true);
  expect(diagnostics.window.closed.state).toBe("DISPOSED");
  for (const probe of [diagnostics.window, diagnostics.worker.result]) {
    if (probe?.first.state === "READY") {
      expect(probe.first).toMatchObject({ api: true, adapter: expect.any(Object), device: expect.any(Object),
        lossObservable: true, probe: "PASSED" });
      expect(probe.recovered).toMatchObject({ state: "READY", generation: 2, probe: "PASSED" });
    }
  }
  const summarize = (inspection: typeof diagnostics.window | null) => inspection && ({
    first: inspection.first, disposeMs: inspection.closed.timings.dispose,
    recovered: inspection.recovered && { state: inspection.recovered.state, timings: inspection.recovered.timings },
  });
  console.log("webgpu-local", JSON.stringify({
    window: summarize(diagnostics.window), worker: summarize(diagnostics.worker.result), workerFault: diagnostics.worker.fault,
  }));
});
