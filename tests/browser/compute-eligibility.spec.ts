import { expect, test } from "@playwright/test";
import type { TaskRequest } from "@rocket-laboratory/compute-manager/contracts";

declare global {
  interface Window {
    makeEligibilityFixture(rows: number): Float64Array<ArrayBuffer>;
  }
}

function installFixture(): void {
  window.makeEligibilityFixture = (rows: number) => {
    let seed = 0x04d5eed;
    return Float64Array.from({ length: rows * 2 }, (_, i) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const v = seed / 2 ** 32 * 12 - 6;
      const magnitude = i % 41 === 0 ? 2 ** -55 : i % 37 === 0 ? 2 ** 55 : 1;
      return (i % 13 === 0 ? (i % 2 ? -0 : 0) : Math.abs(v) < 0.125 ? 0.125 : v) * magnitude;
    });
  };
}

const task = { protocolVersion: 1, kernel: "squared-norm-2", kernelVersion: 1, kind: "synthetic-batch",
  inputSchemaVersion: 1, accuracyId: "squared-norm-2-reference-v1", priority: "normal", inputId: "seeded",
  allowCpuFallback: false, timeoutMs: 15_000,
} satisfies Omit<TaskRequest, "runId" | "taskId" | "input" | "precision">;

test("measures paired end-to-end synthetic execution and verifies independent results", async ({ page, context, baseURL }) => {
  test.skip(process.env.RL_ELIGIBILITY_MEASURE !== "1" || process.env.RL_REAL_WEBGPU !== "1", "Opt-in physical GPU measurement");
  test.setTimeout(75_000);
  const base = process.env.RL_GPU_COMPUTE_BASE === "/Rocket-Laboratory/" ? "/Rocket-Laboratory/" : "/";
  const foreign: string[] = [];
  // Observe only the application page and its workers. Keep the browser's normal local cache policy.
  context.on("request", request => {
    if (new URL(request.url()).origin !== baseURL) foreign.push(request.url());
  });
  await page.addInitScript(installFixture);
  await page.goto(base + "gpu-check.html");
  const result = await page.evaluate(async metadata => {
    const cpu = await window.gpuCheck.cpu();
    const direct = (await window.gpuCheck.compute()).worker;
    const scalar = await window.gpuCheck.manager({ runId: "scalar", mode: "cpu" });
    const gpu = await window.gpuCheck.manager({ runId: "gpu", mode: "gpu-priority", diagnostic: "intel-fixture" });

    const summarize = (xs: number[]) => {
      const values = [...xs].sort((a, b) => a - b);
      return [values[0], (values[Math.floor((values.length - 1) / 2)]! + values[Math.floor(values.length / 2)]!) / 2, values.at(-1)];
    };
    const submit = async (manager: typeof scalar, runId: string, taskId: string, input: Float64Array<ArrayBuffer>) => {
      const at = performance.now();
      const result = manager.submit({ ...metadata, runId, taskId, input, precision: runId === "scalar" ? "f64" : "f32" });
      if (!result.accepted) throw new Error(result.code);
      const outcome = await result.result;
      if (outcome.state !== "COMPLETED" || outcome.diagnostics.actualPath !== runId) {
        throw new Error(JSON.stringify(outcome.diagnostics));
      }
      return { ...outcome, wall: performance.now() - at };
    };
    try {
      const tiny = new Float64Array([3, 0, 4, -0]);
      const initAt = performance.now();
      await cpu.initialize();
      const directCpuInit = performance.now() - initAt;
      const coldCpu = await submit(scalar, "scalar", "cold", tiny);
      const coldGpu = await submit(gpu, "gpu", "cold", tiny);
      const device = await direct.prepare();
      const rowsResults = [];
      for (const rows of [64, 4096, 65_536]) {
        const input = window.makeEligibilityFixture(rows);
        const reference = Float64Array.from({ length: rows }, (_, i) => input[i]! ** 2 + input[i + rows]! ** 2);
        const assertCpu = (values: Float64Array<ArrayBufferLike> | Float32Array<ArrayBufferLike>) => {
          if (!(values instanceof Float64Array) || values.length !== rows || !values.every((value, i) => value === reference[i])) {
            throw new Error("CPU f64 reference mismatch");
          }
        };
        let maxRelative = 0;
        let maxConversion = 0;
        let maxArithmetic = 0;
        let maxAbsolute = 0;
        let absNearZero = 0;
        const assertGpu = (values: Float64Array<ArrayBufferLike> | Float32Array<ArrayBufferLike>) => {
          if (!(values instanceof Float32Array) || values.length !== rows) throw new Error("GPU shape or precision");
          for (let i = 0; i < rows; i++) {
            const original = reference[i]!;
            const converted = Math.fround(input[i]!) ** 2 + Math.fround(input[i + rows]!) ** 2;
            const value = values[i]!;
            const absolute = Math.abs(value - original);
            if (!Number.isFinite(value) || absolute > 6 * 2 ** -23 * original
              || Math.abs(value - converted) > 3 * 2 ** -23 * converted) throw new Error("GPU reference mismatch");
            maxAbsolute = Math.max(maxAbsolute, absolute);
            if (original < 2 ** -96) absNearZero = Math.max(absNearZero, absolute);
            if (original) maxRelative = Math.max(maxRelative, absolute / original);
            if (original) maxConversion = Math.max(maxConversion, Math.abs(converted - original) / original);
            if (converted) maxArithmetic = Math.max(maxArithmetic, Math.abs(value - converted) / converted);
          }
        };
        await cpu.batch(input.slice());
        await direct.run(input, { prepared: device });
        await submit(scalar, "scalar", "warm-" + rows, input);
        await submit(gpu, "gpu", "warm-" + rows, input);
        const samples = [];
        for (let i = 0; i < 12; i++) {
          const id = rows + "-" + i;
          const at = performance.now();
          const bareCpu = await cpu.batch(input.slice());
          const bareCpuMs = performance.now() - at;
          const bareGpu = await direct.run(input, { prepared: device });
          const cpuCall = () => submit(scalar, "scalar", id, input);
          const gpuCall = () => submit(gpu, "gpu", id, input);
          const [a, b] = i % 2 ? [await cpuCall(), await gpuCall()] : [await gpuCall(), await cpuCall()].reverse();
          assertCpu(bareCpu.values);
          assertCpu(a!.values);
          assertGpu(bareGpu.values);
          assertGpu(b!.values);
          samples.push({ bareCpuMs, bareGpuMs: bareGpu.wallMs, gpuReadMs: bareGpu.timings.readCopy,
            scalarMs: a!.wall, candidateMs: b!.wall, queue: b!.diagnostics.queueMs, policy: b!.diagnostics.policyMs,
            managerValidationMs: b!.diagnostics.inputValidationMs ?? 0,
            managerSnapshotMs: b!.diagnostics.inputSnapshotMs ?? 0,
            managerVerificationMs: b!.diagnostics.verificationMs ?? 0,
            cpuVerificationMs: a!.diagnostics.verificationMs ?? 0,
            transfer: b!.diagnostics.timing.transferMs, execution: b!.diagnostics.timing.executionMs,
            init: b!.diagnostics.timing.initializationMs, referenceMs: bareGpu.timings.reference,
            conversionMs: bareGpu.timings.conversion, orchestratorCpuBytes: a!.diagnostics.peakReservedBytes,
            orchestratorGpuBytes: b!.diagnostics.peakReservedBytes, gpuBytes: bareGpu.gpuBytes });
        }
        const complete = samples.slice();
        const first = complete[0]!;
        const metrics = Object.keys(first) as (keyof typeof first)[];
        const spread = Object.fromEntries(metrics.map(key => [key, summarize(complete.map(sample => sample[key]))]));
        const pairBlocks = [complete.slice(0, 6), complete.slice(6)].map(block =>
          block.map(({ scalarMs, candidateMs }) => ({ scalarMs, candidateMs })));
        rowsResults.push({ rows, maxRelative, maxConversion, maxArithmetic, maxAbsolute, absNearZero, spread, pairBlocks });
      }
      return { ua: navigator.userAgent, secure: isSecureContext, isolated: crossOriginIsolated, adapter: device.adapter,
        directCpuInit, coldCpu: coldCpu.diagnostics, coldGpu: coldGpu.diagnostics, ready: device.initializeMs, rowsResults };
    } finally {
      await gpu.close();
      await scalar.close();
      await direct.dispose();
      await cpu.dispose();
    }
  }, task);
  expect(result).toMatchObject({ secure: true, isolated: false, adapter: { vendor: "intel", architecture: "gen-12lp", fallback: false } });
  expect(foreign).toEqual([]);
  console.log("dev04d-paired", JSON.stringify({ base, ...result }));
});

test("checks bounded pool and SIMD-enabled pool against the identical isolated f64 fixture", async ({ page, context, baseURL }) => {
  test.skip(process.env.RL_ELIGIBILITY_MEASURE !== "1", "Opt-in local CPU measurement");
  test.setTimeout(65_000);
  const base = process.env.RL_GPU_COMPUTE_BASE === "/Rocket-Laboratory/" ? "/Rocket-Laboratory/" : "/";
  const foreign: string[] = [];
  context.on("request", request => {
    if (new URL(request.url()).origin !== baseURL) foreign.push(request.url());
  });
  await page.addInitScript(installFixture);
  await page.goto(base + "gpu-check.html?isolated=1");
  const result = await page.evaluate(async () => {
    const primary = await window.gpuCheck.cpu();
    const pool = await window.gpuCheck.cpuPool();
    try {
      const before = performance.now();
      const capabilities = await primary.initialize(true);
      const cpuInit = performance.now() - before;
      const begin = performance.now();
      await pool.initialize(true);
      const poolInit = performance.now() - begin;
      const measurement = [];
      for (const rows of [64, 4096, 65_536]) {
        const input = window.makeEligibilityFixture(rows);
        const bench = async (poolRun: boolean, mode: "auto" | "scalar") => {
          const start = performance.now();
          const result = poolRun ? await pool.batch(input.slice(), mode, true) : await primary.batch(input.slice(), mode);
          const wall = performance.now() - start;
          if (result.values.length !== rows || !result.values.every((value, i) => value === input[i]! ** 2 + input[i + rows]! ** 2)) {
            throw new Error("CPU pool/SIMD reference mismatch");
          }
          return { wall, mode: result.mode, workers: "workers" in result ? result.workers : 1, bytes: result.memoryBytes };
        };
        await bench(false, "scalar");
        await bench(false, "auto");
        await bench(true, "scalar");
        await bench(true, "auto");
        const samples = [];
        for (let i = 0; i < 12; i++) {
          const order = i % 2 ? [true, false] : [false, true];
          const sample = [];
          for (const parallel of order) {
            sample.push([await bench(parallel, "scalar"), await bench(parallel, "auto")]);
          }
          const [direct, pooled] = i % 2 ? sample.reverse() : sample;
          samples.push({ scalar: direct![0], optionalSimd: direct![1], pool: pooled![0], optionalSimdPool: pooled![1] });
        }
        measurement.push({ rows, samples });
      }
      return { secure: isSecureContext, isolated: crossOriginIsolated, sharedBufferApi: typeof SharedArrayBuffer === "function",
        cpuInit, poolInit, simdValidated: capabilities.simdValidated, simdEnabled: capabilities.simdEnabled,
        trial: capabilities.initialization.simdTrial, independentlyCalibratedPool: pool.automaticParallel, measurement };
    } finally {
      pool.dispose();
      await primary.dispose();
    }
  });
  expect(result).toMatchObject({ secure: true, isolated: true, sharedBufferApi: true });
  expect(result.measurement[2]!.samples.every(sample => sample.pool?.workers === 2 && sample.optionalSimdPool?.workers === 2)).toBe(true);
  expect(foreign).toEqual([]);
  console.log("dev04d-pool", JSON.stringify({ base, ...result }));
});

test("keeps the product on Scalar in every mode even when the browser exposes a GPU API", async ({ page, context }) => {
  const gpuRequests: string[] = [];
  context.on("request", request => {
    if (/(?:compute-client|compute\.worker|inspect\.worker|webgpu)-/.test(request.url())) gpuRequests.push(request.url());
  });
  await context.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: { requestAdapter() {} } }));
  await page.goto("/Rocket-Laboratory/gpu-check.html");
  const results = await page.evaluate(async metadata => {
    const outcomes = [];
    for (const mode of ["auto", "cpu", "gpu-priority", "hybrid"] as const) {
      const manager = await window.gpuCheck.manager({ runId: mode, mode, lowSpec: true });
      try {
        const request = manager.submit({ ...metadata, runId: mode, taskId: "sample", precision: "f32",
          input: new Float64Array([3, 4]) });
        if (!request.accepted) throw new Error(request.code);
        const result = await request.result;
        outcomes.push({ mode, reportedApi: manager.snapshot().capabilities.gpuApi, state: result.state,
          path: result.diagnostics.actualPath, values: result.state === "COMPLETED" ? [...result.values] : [] });
      } finally { await manager.close(); }
    }
    return outcomes;
  }, task);
  expect(results).toEqual(["auto", "cpu", "gpu-priority", "hybrid"].map(mode => ({
    mode, reportedApi: true, state: "COMPLETED", path: "scalar", values: [25],
  })));
  expect(gpuRequests).toEqual([]);
});

test("reuses one prepared GPU lease and falls back once on simulated loss", async ({ page, context }) => {
  await context.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: { requestAdapter() {} } }));
  await context.route("**/compute.worker-*.js", route => route.fulfill({
    contentType: "text/javascript",
    body: `
let prepares = 0;
let runs = 0;
const adapter = { vendor: "intel", architecture: "gen-12lp", fallback: false };
onmessage = ({ data }) => {
  const reply = response => postMessage({ v: 1, id: data.id, ...response });
  if (data.kind === "close") return reply({ kind: "closed" });
  if (data.kind === "prepare") {
    if (++prepares > 1) return reply({ kind: "failure", code: "GPU_INITIALIZATION" });
    return reply({ kind: "ready", report: { adapter, generation: 1, initializeMs: 1 } });
  }
  if (data.generation !== 1 || ++runs === 3) return reply({ kind: "failure", code: "DEVICE_LOST" });
  return reply({ kind: "result", result: { adapter, generation: 1, kernel: "squared-norm-2", precision: "f32",
    values: new Float32Array([25]), gpuBytes: 16, timings: { initialize: 0, writeBuffer: 0, readCopy: 0, workerTotal: 0 } } });
};
`,
  }));
  await page.goto("/gpu-check.html");
  const observed = await page.evaluate(async metadata => {
    const manager = await window.gpuCheck.manager({ runId: "loss", mode: "gpu-priority", diagnostic: "intel-fixture" });
    try {
      const outcomes = [];
      for (let i = 0; i < 4; i++) {
        const job = manager.submit({ ...metadata, runId: "loss", taskId: "job-" + i, precision: "f32",
          allowCpuFallback: true, input: new Float64Array([3, 4]) });
        if (!job.accepted) throw new Error(job.code);
        const result = await job.result;
        outcomes.push({ path: result.diagnostics.actualPath, attempts: result.diagnostics.attemptedPaths,
          reason: result.diagnostics.fallback, values: result.state === "COMPLETED" ? [...result.values] : [] });
      }
      return { outcomes, gpuStatus: manager.snapshot().capabilities.gpuStatus };
    } finally { await manager.close(); }
  }, task);
  expect(observed).toEqual({ gpuStatus: "lost", outcomes: [
    { path: "gpu", attempts: ["gpu"], reason: null, values: [25] },
    { path: "gpu", attempts: ["gpu"], reason: null, values: [25] },
    { path: "scalar", attempts: ["gpu", "scalar"], reason: "GPU_LOST", values: [25] },
    { path: "scalar", attempts: ["scalar"], reason: null, values: [25] },
  ] });
});
