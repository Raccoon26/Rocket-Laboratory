import { expect, test } from "@playwright/test";

const baselines = ["/", "/Rocket-Laboratory/"];

declare global {
  interface Window {
    makeGpuFixture(rows: number): Float64Array<ArrayBuffer>;
  }
}

for (const base of baselines) {
  test("keeps GPU compute lazy and returns an independent CPU answer at " + base, async ({ page, context, baseURL }) => {
    const requests: string[] = [];
    const foreign: string[] = [];
    await context.route("**/*", async (route) => {
      const address = new URL(route.request().url());
      if (address.origin !== baseURL) { foreign.push(address.origin); await route.abort(); return; }
      requests.push(address.pathname);
      if (address.pathname.includes("/compute.worker-")) {
        const response = await route.fetch();
        await route.fulfill({ response, body: 'Object.defineProperty(navigator,"gpu",{value:undefined});\n' + await response.text() });
      } else await route.continue();
    });
    await page.goto(base + "gpu-check.html");
    const cpuOnly = await page.evaluate(async () => {
      const cpu = await window.gpuCheck.cpu();
      await cpu.initialize();
      try { return Array.from((await cpu.batch(new Float64Array([3, -8, 0, 4, 15, -7]))).values); }
      finally { await cpu.dispose(); }
    });
    expect(cpuOnly).toEqual([25, 289, 49]);
    expect(requests.filter((path) => /(?:compute-client|compute\.worker|webgpu)-/.test(path))).toEqual([]);
    const result = await page.evaluate(async () => {
      const { worker, fallback } = await window.gpuCheck.compute();
      const cpu = await window.gpuCheck.cpu();
      await cpu.initialize();
      const scalar = async (input: Float64Array<ArrayBuffer>) => (await cpu.batch(input)).values;
      try {
        const missing = await fallback(worker, new Float64Array([3, -8, 0, 4, 15, -7]), scalar);
        const range = await fallback(worker, new Float64Array([1e40, 0]), scalar);
        const invalid = await fallback(worker, new Float64Array([Infinity, 0]), scalar).catch((error: Error) => error.message);
        return { secure: isSecureContext, isolated: crossOriginIsolated,
          missing: { ...missing, values: Array.from(missing.values) },
          range: { ...range, values: Array.from(range.values) }, invalid };
      } finally { await worker.dispose(); await cpu.dispose(); }
    });
    expect(result).toMatchObject({ secure: true, isolated: false, invalid: "INVALID_INPUT",
      missing: { backend: "cpu", reason: "GPU_UNAVAILABLE", values: cpuOnly },
      range: { backend: "cpu", reason: "GPU_RANGE" },
    });
    expect(result.range.values[0]).toBeCloseTo(1e80, -66);
    expect(requests.some((path) => path.startsWith(base + "assets/compute.worker-"))).toBe(true);
    expect(foreign).toEqual([]);
  });
}

// A test-only Worker executes the existing cached SIMD WASM asset for timed comparison.
// It accepts the manifest-selected asset URL observed from the existing CPU worker probe.
const simdHarness = `
let core;
self.onmessage = async ({ data }) => {
  try {
    if (data.url) {
      const address = new URL(data.url);
      if (address.origin !== self.location.origin || !/kernel-simd-[^/]+[.]wasm$/.test(address.pathname)) throw Error("asset");
      const buffer = await (await fetch(address, { redirect: "error" })).arrayBuffer();
      if (!WebAssembly.validate(buffer)) throw Error("unsupported SIMD");
      core = (await WebAssembly.instantiate(buffer)).instance.exports;
      self.postMessage("ready");
      return;
    }
    const input = new Float64Array(data.input);
    const n = input.length / 2;
    const pointer = core.kernel_reserve(n);
    if (!pointer) throw Error("reserve");
    try {
      new Float64Array(core.memory.buffer, pointer, input.length).set(input);
      if (!core.kernel_norms(n)) throw Error("kernel");
      const values = new Float64Array(core.memory.buffer, pointer + input.byteLength, n).slice();
      self.postMessage(values, [values.buffer]);
    } finally { core.kernel_release(); }
  } catch (e) { self.postMessage(String(e)); }
};
`;

test("compares real WebGPU, CPU Scalar, SIMD, and independent workers", async ({ page, context, baseURL }) => {
  test.skip(process.env.RL_REAL_WEBGPU !== "1", "Local hardware only");
  test.setTimeout(55_000);
  const base = process.env.RL_GPU_COMPUTE_BASE === baselines[1] ? baselines[1] : baselines[0]!;
  const foreign: string[] = [];
  let simdUrl: string | null = null;
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) {
      if (/kernel-simd-.*[.]wasm$/.test(url.pathname)) simdUrl = url.href;
      return route.continue();
    }
    foreign.push(url.origin);
    return route.abort();
  });
  await page.addInitScript(() => {
    window.makeGpuFixture = (rows) => {
      let state = 0x491c29a1;
      return Float64Array.from({ length: rows * 2 }, (_, i) => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        const power = i % 41 === 0 ? 2 ** -55 : i % 37 === 0 ? 2 ** 55 : 1;
        const v = (state / 2 ** 32 - 0.5) * 12;
        return (i % 13 === 0 ? 0 : Math.abs(v) < 0.125 ? 0.125 : v) * power;
      });
    };
  });
  await page.goto(base + "gpu-check.html");
  const capability = await page.evaluate(async () => {
    const cpu = await window.gpuCheck.cpu();
    const caps = await cpu.initialize(true);
    await cpu.dispose();
    return { simdValidated: caps.simdValidated, simdEnabled: caps.simdEnabled, trial: caps.initialization.simdTrial };
  });
  const result = await page.evaluate(async ({ simdAsset, helper, validated }) => {
    const { worker } = await window.gpuCheck.compute();
    const cpu = await window.gpuCheck.cpu();
    const cpuStart = performance.now();
    await cpu.initialize();
    const cpuReadyMs = performance.now() - cpuStart;
    const blob = validated && simdAsset ? URL.createObjectURL(new Blob([helper], { type: "text/javascript" })) : null;
    const simd = blob ? new Worker(blob) : null;
    const simdRequest = (data: object, transfer: Transferable[] = []) => new Promise<unknown>((resolve, reject) => {
      simd!.onmessage = ({ data }: MessageEvent<unknown>) => resolve(data);
      simd!.onerror = () => reject(new Error("test SIMD Worker failed"));
      simd!.postMessage(data, transfer);
    });
    const simdStart = performance.now();
    const simdReady = simd ? (await simdRequest({ url: simdAsset })) === "ready" : false;
    const simdReadyMs = simdReady ? performance.now() - simdStart : null;
    const make = window.makeGpuFixture;
    try {
      const cold = await worker.run(new Float64Array([3, -8, 0, 4, 15, -7]));
      const timing = [];
      for (const rows of [64, 4096, 65_536]) {
        const input = make(rows);
        const repeats = [];
        for (let iteration = 0; iteration < 3; iteration++) {
          const gpu = await worker.run(input);
          const cpuInput = input.slice();
          const cpuAt = performance.now();
          const scalar = await cpu.batch(cpuInput, "scalar");
          const scalarMs = performance.now() - cpuAt;
          let simdMs: number | null = null;
          if (simdReady) {
            const input = make(rows).buffer;
            const began = performance.now();
            const vector = await simdRequest({ input }, [input]);
            simdMs = performance.now() - began;
            if (!(vector instanceof Float64Array) || !vector.every((v, i) => v === scalar.values[i])) {
              throw new Error("SIMD comparison mismatch");
            }
          }
          if (!gpu.values.every((v, i) => Math.abs(v - scalar.values[i]!) <= 6 * 2 ** -23 * scalar.values[i]!)) {
            throw new Error("independent CPU WASM comparison mismatch");
          }
          repeats.push({ gpuMs: gpu.wallMs, boundaryMs: gpu.boundaryMs, scalarMs, scalarCopyMs: scalar.copyMs,
            scalarWasmBytes: scalar.memoryBytes, simdMs, timings: gpu.timings, error: gpu.error, gpuBytes: gpu.gpuBytes });
        }
        timing.push({ rows, repeats });
      }
      const controller = new AbortController();
      const cancelledJob = worker.run(make(65_536), { signal: controller.signal });
      controller.abort();
      const cancelled = await cancelledJob.catch((error: Error) => error.message);
      const resumed = await worker.run(new Float64Array([3, 4]), { recover: true });
      return { secure: isSecureContext, isolated: crossOriginIsolated, cpuReadyMs, simdReadyMs,
        cancelled, resumed: { generation: resumed.generation, values: Array.from(resumed.values) },
        cold: { ...cold, values: Array.from(cold.values) }, timing };
    } finally {
      await worker.dispose();
      await cpu.dispose();
      simd?.terminate();
      if (blob) URL.revokeObjectURL(blob);
    }
  }, { simdAsset: simdUrl, helper: simdHarness, validated: capability.simdValidated });
  expect(result).toMatchObject({ secure: true, isolated: false,
    cancelled: "CANCELLED", resumed: { values: [25] },
    cold: { precision: "f32", generation: 1, values: [25, 289, 49],
      adapter: { vendor: "intel", architecture: "gen-12lp", fallback: false } },
  });
  if (capability.simdValidated) expect(result.simdReadyMs).not.toBeNull();

  await page.goto(base + "gpu-check.html?isolated=1");
  const parallel = await page.evaluate(async () => {
    const pool = await window.gpuCheck.cpuPool();
    const start = performance.now();
    await pool.initialize();
    const readyMs = performance.now() - start;
    try {
      const rows = 65_536;
      const original = window.makeGpuFixture(rows);
      const timedMs = [];
      let workers = 0;
      let bytes = 0;
      for (let i = 0; i < 3; i++) {
        const input = original.slice();
        const begin = performance.now();
        const batch = await pool.batch(input, "scalar", true);
        timedMs.push(performance.now() - begin);
        workers = batch.workers;
        bytes = batch.memoryBytes;
        if (!batch.values.every((v, row) => {
          const x = original[row]!;
          const y = original[row + rows]!;
          return v === x * x + y * y;
        })) {
          throw new Error("independent Worker comparison mismatch");
        }
      }
      return { isolated: crossOriginIsolated, workers, timedMs, readyMs, bytes };
    } finally { pool.dispose(); }
  });
  expect(parallel).toMatchObject({ isolated: true, workers: 2 });
  expect(foreign).toEqual([]);
  console.log("gpu-compute-measure", JSON.stringify({ base, capability, result, parallel }));
});
