import { expect, test } from "@playwright/test";
import type { RunConfig } from "@rocket-laboratory/contracts/cpu";

const adaptive: RunConfig = {
  fixture: "exponential", method: "adaptive", end: 2, step: 0.2, min: 1e-9, max: 0.4,
  absolute: 1e-12, relative: 1e-12, attempts: 10_000, rhs: 120_000,
};

for (const base of ["/", "/Rocket-Laboratory/"]) {
  test("runs Rust f64 in a private Worker with GPU disabled at " + base, async ({ page, context, baseURL }) => {
    const foreign: string[] = [];
    const paths: string[] = [];
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === baseURL) { paths.push(url.pathname); return route.continue(); }
      foreign.push(url.origin);
      return route.abort();
    });
    await context.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
    await page.goto(base + "cpu-check.html");
    const result = await page.evaluate(async (config) => {
      const runtime = new window.cpuCheck.CpuWorker();
      const start = performance.now();
      const capabilities = await runtime.initialize();
      const initializedMs = performance.now() - start;
      const pollStart = performance.now();
      const idle = await runtime.poll();
      const pollMs = performance.now() - pollStart;
      const runStart = performance.now();
      const terminal = await runtime.run(config);
      const solveMs = performance.now() - runStart;
      await runtime.dispose();
      await runtime.initialize();
      const fixed = await runtime.run({ ...config, fixture: "oscillator", method: "fixed", end: 1, step: 1 / 64 });
      await runtime.dispose();
      return { capabilities, idle, terminal, fixed, initializedMs,
        workerStartMs: capabilities.initialization.workerStartedAt - (performance.timeOrigin + start),
        pollMs, solveMs, state: runtime.state, gpu: navigator.gpu !== undefined };
    }, adaptive);
    expect(result).toMatchObject({
      capabilities: { engine: "0.1.0", scalar: true, simdEnabled: false, isolated: false, wasmThreads: false },
      idle: null, gpu: false, state: "DISPOSED",
      terminal: { state: "COMPLETED", error: null, forced: false, last: { science: { time: { seconds: 2 }, verification: "UNVERIFIED" } } },
    });
    expect(Math.abs(result.terminal.last!.values[0] - Math.exp(2))).toBeLessThan(3e-9);
    expect(result.terminal.last!.rhs).toBeLessThanOrEqual(adaptive.rhs);
    expect(result.terminal.last!.maxAcceptedError).toBeLessThanOrEqual(1);
    expect(result.fixed).toMatchObject({ state: "COMPLETED", last: { accepted: 64, rhs: 256, lastError: null } });
    expect(Math.abs(result.fixed.last!.values[0] - Math.cos(1))).toBeLessThan(6e-8);
    expect(Math.abs(result.fixed.last!.values[1] + Math.sin(1))).toBeLessThan(6e-8);
    expect(paths.some((path) => path.startsWith(base + "assets/engine-") && path.endsWith(".wasm"))).toBe(true);
    expect(paths.some((path) => path.includes("kernel-simd"))).toBe(false);
    expect(foreign).toEqual([]);
    if (process.env.RL_CPU_BENCH) console.log("cpu-science", JSON.stringify({
      base, init: result.capabilities.initialization, startMs: result.workerStartMs, readyMs: result.initializedMs,
      pollMs: result.pollMs, solveMs: result.solveMs, adaptive: result.terminal.last?.values, fixed: result.fixed.last?.values,
    }));
  });
}

test("pauses at an accepted boundary and preserves adaptive results on resume", async ({ page }) => {
  await page.goto("/cpu-check.html");
  const result = await page.evaluate(async (config) => {
    const runtime = new window.cpuCheck.CpuWorker();
    await runtime.initialize();
    const task = runtime.run(config);
    let heartbeats = 0;
    const ticker = setInterval(() => { heartbeats++; }, 5);
    try {
      // At least one accepted step, with enough remaining work for isolation and resumption checks.
      const deadline = performance.now() + 3000;
      let observed = await runtime.poll();
      while ((observed?.accepted ?? 0) === 0 && performance.now() < deadline) observed = await runtime.poll();
      await runtime.pause();
      const paused = await runtime.checkpoint();
      const again = await runtime.poll();
      const duplicate = await runtime.run(config).catch((error: Error) => error.message);
      await runtime.resume();
      const resumed = await task;
      await runtime.dispose();
      await runtime.initialize();
      const continuous = await runtime.run(config);
      return { paused, again, resumed, continuous, duplicate, heartbeats };
    } finally {
      clearInterval(ticker);
      await runtime.dispose();
    }
  }, { ...adaptive, fixture: "oscillator" as const, end: 2, step: 0.002, max: 0.002 });
  const a = result.resumed.last!;
  const b = result.continuous.last!;
  expect(result.paused?.accepted).toBeGreaterThan(0);
  expect(result.paused).toEqual(result.again);
  expect(result.duplicate).toBe("InvalidTransition");
  expect(result.heartbeats).toBeGreaterThan(0);
  expect(result.resumed.state).toBe("COMPLETED");
  expect(result.continuous.state).toBe("COMPLETED");
  expect(a).toEqual({ ...b, science: { ...b.science, runId: a.science.runId } });
  expect(Math.abs(a.values[0] - Math.cos(2))).toBeLessThan(2e-8);
  expect(Math.abs(a.values[1] + Math.sin(2))).toBeLessThan(2e-8);
  if (process.env.RL_CPU_BENCH) console.log("cpu-resume", JSON.stringify({ values: a.values, accepted: a.accepted, rhs: a.rhs, heartbeats: result.heartbeats }));
});

test("distinguishes cancellation, forced termination, events, and numeric limits", async ({ page }) => {
  await page.goto("/cpu-check.html");
  const result = await page.evaluate(async (config) => {
    const runtime = new window.cpuCheck.CpuWorker();
    const long = { ...config, method: "fixed" as const, step: 0.0005 };
    await runtime.initialize();
    const first = runtime.run(long);
    await runtime.pause();
    const checkpoint = await runtime.checkpoint();
    const cancelStart = performance.now();
    await runtime.cancel();
    const cancelled = await first;
    const cancelMs = performance.now() - cancelStart;
    await runtime.dispose();
    await runtime.initialize();
    const second = runtime.run(long);
    await runtime.pause();
    const beforeKill = await runtime.checkpoint();
    runtime.terminate();
    const forced = await second;
    await runtime.initialize();
    const event = await runtime.run({ ...config, fixture: "ramp-event" });
    await runtime.dispose();
    await runtime.initialize();
    const limit = await runtime.run({ ...long, attempts: 1 });
    await runtime.dispose();
    return { cancelled, forced, checkpoint, beforeKill, cancelMs, event, limit };
  }, adaptive);
  expect(result.cancelled).toEqual({ state: "CANCELLED", forced: false, last: result.checkpoint, error: null });
  expect(result.forced).toEqual({ state: "CANCELLED", forced: true, last: result.beforeKill, error: null });
  expect(result.checkpoint?.science.runId).not.toBe(result.event.last?.science.runId);
  expect(result.event).toMatchObject({ state: "COMPLETED", last: { eventId: 1, science: { time: { eventSeq: 1 } } } });
  expect(Math.abs(result.event.last!.science.time.seconds - 0.3)).toBeLessThan(1e-9);
  expect(result.limit).toMatchObject({ state: "FAILED", forced: false, last: { attempts: 1, accepted: 1 }, error: { kind: "AttemptLimit" } });
  if (process.env.RL_CPU_BENCH) console.log("cpu-cancel-event", JSON.stringify({
    cancelMs: result.cancelMs, eventAt: result.event.last?.science.time.seconds, eventEvaluations: result.event.last?.eventEvaluations,
  }));
});

test("rejects a failed initializer then starts a fresh generation", async ({ page, context }) => {
  const missing = "**/engine-*.wasm";
  await context.route(missing, (route) => route.fulfill({ status: 503 }));
  await page.goto("/Rocket-Laboratory/cpu-check.html");
  const first = await page.evaluate(async () => {
    const worker = new window.cpuCheck.CpuWorker();
    Object.assign(window, { failedCpu: worker });
    const initializing = worker.initialize();
    const collision = await worker.initialize().catch((error: Error) => error.message);
    const failure = await initializing.catch((error: Error) => error.message);
    return { collision, failure, state: worker.state };
  });
  expect(first).toEqual({ collision: "InvalidTransition", failure: "WasmUnavailable", state: "FAILED" });
  await context.unroute(missing);
  const recovered = await page.evaluate(async () => {
    const worker = (window as unknown as { failedCpu: InstanceType<typeof window.cpuCheck.CpuWorker> }).failedCpu;
    const result = await worker.initialize();
    await worker.dispose();
    return result.scalar;
  });
  expect(recovered).toBe(true);
});

test("rejects duplicate and out-of-order commands without changing the current generation", async ({ page }) => {
  await page.goto("/cpu-check.html");
  const created = page.waitForEvent("worker");
  await page.evaluate(async () => {
    const runtime = new window.cpuCheck.CpuWorker();
    await runtime.initialize();
    await runtime.dispose();
  });
  const address = (await created).url();
  const replies = await page.evaluate(async (url) => {
    const worker = new Worker(url, { type: "module" });
    const values: unknown[] = [];
    const message = (seq: number, kind: string, runId = "current", protocolVersion = 2) => ({
      protocolVersion, runId, commandId: "c" + seq, seq, body: kind === "init" ? { kind, simd: false } : { kind },
    });
    try {
      await new Promise<void>((resolve, reject) => {
        worker.onerror = () => reject(new Error("Unexpected Worker error"));
        worker.onmessage = ({ data }: MessageEvent<{ commandId: string; body: { kind: string } }>) => {
          values.push(data);
          if (data.commandId === "c1" && data.body.kind === "ack") {
            worker.postMessage(message(2, "close", "older"));
            worker.postMessage(message(2, "close", "current", 1));
            worker.postMessage(message(1, "cancel"));
            worker.postMessage(message(3, "close"));
            worker.postMessage(message(2, "poll"));
            worker.postMessage(message(3, "close"));
          } else if (data.commandId === "c3" && data.body.kind === "ack") resolve();
        };
        worker.postMessage(message(1, "init"));
      });
      return values;
    } finally {
      worker.terminate();
    }
  }, address);
  expect(replies).toMatchObject([
    { runId: "current", seq: 1, commandId: "c1", body: { kind: "ack", state: "READY" } },
    { runId: "current", seq: 2, commandId: "c1", body: { kind: "rejected", error: { kind: "CommandSequence" } } },
    { runId: "current", seq: 3, commandId: "c3", body: { kind: "rejected", error: { kind: "CommandSequence" } } },
    { runId: "current", seq: 4, commandId: "c2", body: { kind: "snapshot", state: "READY", last: null } },
    { runId: "current", seq: 5, commandId: "c3", body: { kind: "ack", state: "DISPOSED" } },
  ]);
});

test("reports a Worker script failure and releases the failed generation", async ({ page, context }) => {
  const broken = "**/cpu.worker-*.js";
  await context.route(broken, (route) => route.fulfill({ status: 503 }));
  await page.goto("/cpu-check.html");
  expect(await page.evaluate(async () => {
    const worker = new window.cpuCheck.CpuWorker();
    Object.assign(window, { failedCpu: worker });
    const error = await worker.initialize().catch((error: Error) => error.message);
    return { error, state: worker.state };
  })).toEqual({ error: "WorkerError", state: "FAILED" });
  await context.unroute(broken);
  expect(await page.evaluate(async () => {
    const worker = (window as unknown as { failedCpu: InstanceType<typeof window.cpuCheck.CpuWorker> }).failedCpu;
    const caps = await worker.initialize();
    await worker.dispose();
    return caps.scalar;
  })).toBe(true);
});

for (const isolated of [false, true]) {
  test("validates ordered independent batches with optional isolation " + isolated, async ({ page, context }) => {
    await context.addInitScript(() => Object.defineProperty(navigator, "hardwareConcurrency", { value: 4 }));
    await page.goto("/cpu-check.html" + (isolated ? "?isolated=1" : ""));
    const result = await page.evaluate(async () => {
      const worker = new window.cpuCheck.CpuWorker();
      const pool = new window.cpuCheck.CpuPool();
      const start = performance.now();
      const caps = await worker.initialize(true);
      const initMs = performance.now() - start;
      try {
        const odd = new Float64Array([3, -8, 0, 4, 15, -7]);
        const smallStart = performance.now();
        const small = await worker.batch(odd, "auto");
        const smallMs = performance.now() - smallStart;
        const detached = odd.byteLength === 0;
        const invalid = await worker.batch(new Float64Array([1e200, 0])).catch((error: Error) => error.message);
        const rows = 65_536;
        const make = () => Float64Array.from({ length: rows * 2 }, (_, i) => ((i % 113) - 56) / 8);
        const timed = async (mode: "auto" | "scalar") => {
          const data = make();
          const start = performance.now();
          const output = await worker.batch(data, mode);
          return { ...output, wallMs: performance.now() - start };
        };
        const scalar = await timed("scalar");
        const selected = await timed("auto");
        await pool.initialize(true);
        const poolInput = make();
        const busyInput = make();
        const poolStart = performance.now();
        const parallelRequest = pool.batch(poolInput, "auto", true);
        const busy = await pool.batch(busyInput).catch((error: Error) => error.message);
        const parallel = await parallelRequest;
        const parallelMs = performance.now() - poolStart;
        const check = make();
        const exact = scalar.values.every((v, i) => {
          const x = check[i]!;
          const y = check[rows + i]!;
          return v === x * x + y * y && selected.values[i] === v && parallel.values[i] === v;
        });
        const stat = ({ values, ...p }: typeof scalar) => ({ ...p, n: values.length });
        const { values: parallelValues, ...poolStats } = parallel;
        return { caps, initMs, smallMs, small: [...small.values], detached, invalid, busy, exact, isolated: crossOriginIsolated,
          poolSize: pool.size, automaticParallel: pool.automaticParallel, scalar: stat(scalar), selected: stat(selected),
          pool: { ...poolStats, n: parallelValues.length, wallMs: parallelMs } };
      } finally {
        pool.dispose();
        await worker.dispose();
      }
    });
    expect(result).toMatchObject({
      caps: { isolated, sharedBuffer: isolated, wasmSharedMemory: isolated, wasmThreads: false, simdSupported: true, simdValidated: true },
      small: [25, 289, 49], detached: true, invalid: "InvalidBatch", busy: "PoolInputOrBackpressure", exact: true, isolated,
      poolSize: isolated ? 2 : 1, pool: { workers: isolated ? 2 : 1 },
    });
    expect(result.selected.mode).toBe(result.caps.simdEnabled ? "simd" : "scalar");
    if (process.env.RL_CPU_BENCH) console.log("cpu-batch", JSON.stringify(result));
    if (!isolated) {
      await context.route("**/kernel-simd-*.wasm", (route) => route.fulfill({ status: 404 }));
      const fallback = await page.evaluate(async () => {
        const worker = new window.cpuCheck.CpuWorker();
        const caps = await worker.initialize(true);
        try {
          const output = await worker.batch(new Float64Array([3, 4]), "auto");
          return { caps, mode: output.mode, value: output.values[0] };
        } finally {
          await worker.dispose();
        }
      });
      expect(fallback).toMatchObject({ caps: { scalar: true, simdSupported: false, simdValidated: false, simdEnabled: false },
        mode: "scalar", value: 25 });
    }
  });
}
