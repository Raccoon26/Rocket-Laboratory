import { expect, test } from "@playwright/test";
import type { TaskRequest } from "@rocket-laboratory/compute-manager/contracts";

const bases = ["/", "/Rocket-Laboratory/"] as const;
const task = { protocolVersion: 1, kernel: "squared-norm-2", kernelVersion: 1, kind: "synthetic-batch",
  inputSchemaVersion: 1, accuracyId: "squared-norm-2-reference-v1", priority: "normal",
  inputId: "checked-array", allowCpuFallback: true, timeoutMs: 20_000,
} satisfies Omit<TaskRequest, "runId" | "taskId" | "input" | "precision">;

for (const base of bases) {
  test("keeps CPU-only manager requests lazy and local at " + base, async ({ page, context, baseURL }) => {
    const gpu: string[] = [];
    const foreign: string[] = [];
    await context.route("**/*", (route) => {
      const address = new URL(route.request().url());
      if (address.origin !== baseURL) {
        foreign.push(address.href);
        return route.abort();
      }
      if (/(?:webgpu|compute-client|compute\.worker|inspect\.worker)-/.test(address.pathname)) gpu.push(address.pathname);
      return route.continue();
    });
    await context.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
    await page.goto(base + "gpu-check.html");
    const observed = await page.evaluate(async (metadata) => {
      const auto = await window.gpuCheck.manager({ runId: "default" });
      const cpu = await window.gpuCheck.manager({ runId: "explicit", mode: "cpu" });
      try {
        const input = new Float64Array([3, -8, 0, 4, 15, -7]);
        const submit = (manager: typeof auto, runId: string) => {
          const request = manager.submit({ ...metadata, runId, taskId: "sum", input, precision: "f64" });
          if (!request.accepted) throw new Error(request.code);
          return request.result;
        };
        const a = await submit(auto, "default");
        const b = await submit(cpu, "explicit");
        const analyze = (result: typeof a) => ({ diagnostics: result.diagnostics,
          values: result.state === "COMPLETED" ? [...result.values] : null });
        return { auto: analyze(a), cpu: analyze(b), secure: isSecureContext, isolated: crossOriginIsolated };
      } finally {
        await auto.close();
        await cpu.close();
      }
    }, task);
    expect(observed).toMatchObject({
      auto: { diagnostics: { mode: "auto", actualPath: "scalar", accuracy: "exact-f64" }, values: [25, 289, 49] },
      cpu: { diagnostics: { mode: "cpu", actualPath: "scalar", reason: "CPU_MODE" }, values: [25, 289, 49] },
      secure: true, isolated: false,
    });
    expect(gpu).toEqual([]);
    expect(foreign).toEqual([]);
  });
}

test("uses one CPU fallback when an eligible GPU Worker reports an unavailable API", async ({ page, context }) => {
  // The host reports an exposed API, while the actual dedicated Worker reports absence.
  await context.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: { requestAdapter() {} } }));
  const routeGlob = "**/compute.worker-*.js";
  await context.route(routeGlob, async route => {
    const response = await route.fetch();
    const body = 'Object.defineProperty(navigator,"gpu",{value:undefined});\n' + await response.text();
    await route.fulfill({ response, body });
  });
  await page.goto("/gpu-check.html");
  const outcome = await page.evaluate(async metadata => {
    const manager = await window.gpuCheck.manager({ runId: "fallback", mode: "gpu-priority", diagnostic: "intel-fixture" });
    try {
      const first = manager.submit({ ...metadata, runId: "fallback", taskId: "test", precision: "f32",
        input: new Float64Array([3, 4]) });
      if (!first.accepted) throw new Error(first.code);
      const result = await first.result;
      const duplicate = manager.submit({ ...metadata, runId: "fallback", taskId: "test", precision: "f32",
        input: new Float64Array([1, 1]) });
      return { state: result.state, diagnostics: result.diagnostics, duplicate,
        values: result.state === "COMPLETED" ? [...result.values] : null };
    } finally { await manager.close(); }
  }, task);
  expect(outcome).toMatchObject({ state: "COMPLETED", diagnostics: { requestedPath: "gpu", actualPath: "scalar",
    fallback: "GPU_UNAVAILABLE", attemptedPaths: ["gpu", "scalar"], resultSequence: 1 },
  duplicate: { accepted: false, code: "DUPLICATE_TASK" }, values: [25] });
  if (process.env.RL_MANAGER_TIMINGS === "1") console.log("manager-fallback", JSON.stringify(outcome.diagnostics));
});

test("measures the real compute manager on CPU and independent Hybrid lanes", async ({ page, context, baseURL }) => {
  test.skip(process.env.RL_REAL_WEBGPU !== "1", "Local hardware only");
  test.setTimeout(45_000);
  const base = process.env.RL_MANAGER_BASE === bases[1] ? bases[1] : bases[0];
  const foreign: string[] = [];
  await context.route("**/*", (route) => {
    const address = new URL(route.request().url());
    if (address.origin === baseURL) return route.continue();
    foreign.push(address.href);
    return route.abort();
  });
  await page.goto(base + "gpu-check.html");
  const measured = await page.evaluate(async metadata => {
    const auto = await window.gpuCheck.manager({ runId: "compare", diagnostic: "intel-fixture" });
    const direct = await window.gpuCheck.cpu();
    const directMs: number[] = [];
    const indirect: { wall: number; policy: number; queue: number }[] = [];
    const original = Float64Array.from({ length: 4096 * 2 }, (_, i) => (i % 137 - 68) / 8);
    const submit = (instance: typeof auto, runId: string, taskId: string, precision: "f64" | "f32", input = original) => {
      const request = instance.submit({ ...metadata, runId, taskId, precision, input });
      if (!request.accepted) throw new Error(request.code);
      return request.result;
    };
    try {
      await direct.initialize();
      await direct.batch(original.slice());
      await submit(auto, "compare", "warm", "f32");
      for (let iteration = 0; iteration < 3; iteration++) {
        let start = performance.now();
        const bare = await direct.batch(original.slice());
        directMs.push(performance.now() - start);
        start = performance.now();
        const result = await submit(auto, "compare", "run-" + iteration, "f32");
        if (result.state !== "COMPLETED" || result.diagnostics.actualPath !== "scalar"
          || !result.values.every((value, i) => value === bare.values[i])) throw new Error("CPU comparison");
        indirect.push({ wall: performance.now() - start, policy: result.diagnostics.policyMs, queue: result.diagnostics.queueMs });
      }
    } finally { await auto.close(); await direct.dispose(); }

    const hybrid = await window.gpuCheck.manager({ runId: "hybrid", mode: "hybrid", diagnostic: "intel-fixture" });
    try {
      const samples = [];
      for (let i = 0; i < 4; i++) {
        const start = performance.now();
        const cpu = submit(hybrid, "hybrid", "cpu-" + i, "f64");
        const gpu = submit(hybrid, "hybrid", "gpu-" + i, "f32");
        await Promise.resolve();
        const snapshot = hybrid.snapshot();
        const pair = await Promise.all([cpu, gpu]);
        const cp = pair[0];
        const gp = pair[1];
        if (cp.state !== "COMPLETED" || gp.state !== "COMPLETED" || cp.diagnostics.actualPath !== "scalar"
          || gp.diagnostics.actualPath !== "gpu" || !gp.values.every((value, j) => value === cp.values[j])) {
          throw new Error("Hybrid result " + JSON.stringify(pair.map(result => result.diagnostics)));
        }
        samples.push({ overlap: Boolean(snapshot.cpuTask && snapshot.gpuTask), wall: performance.now() - start,
          budgetBytes: snapshot.ownedBytes + snapshot.activeReservedBytes, cpu: cp.diagnostics, gpu: gp.diagnostics });
      }
      const start = performance.now();
      const pending = submit(hybrid, "hybrid", "cancel", "f32");
      await Promise.resolve();
      const cancelledActive = hybrid.snapshot().gpuTask === "cancel";
      hybrid.cancel("cancel");
      const cancelled = await pending;
      return { secure: isSecureContext, isolated: crossOriginIsolated,
        directMs, indirect, samples, cancellation: { active: cancelledActive, state: cancelled.state, ms: performance.now() - start },
        capabilities: hybrid.snapshot().capabilities };
    } finally { await hybrid.close(); }
  }, task);
  expect(measured).toMatchObject({ secure: true, isolated: false,
    cancellation: { active: true, state: "CANCELLED" }, capabilities: { gpuStatus: "ready" } });
  expect(measured.samples.every(item => item.overlap)).toBe(true);
  expect(foreign).toEqual([]);
  console.log("manager-real", JSON.stringify({ base, measured }));
});
