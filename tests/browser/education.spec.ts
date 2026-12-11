import { expect, test } from "@playwright/test";
import type { RunConfig } from "@rocket-laboratory/contracts/cpu";
import type { ScienceState } from "@rocket-laboratory/contracts/science";

const fixed = { fixture: "circular-orbit", method: "fixed", end: 2 * Math.PI, step: 0.01, min: 0, max: 0,
  absolute: 0, relative: 0, attempts: 10_000, rhs: 120_000 } satisfies RunConfig;
const adaptive = { ...fixed, method: "adaptive", min: 1e-8, max: 0.04, absolute: 1e-12,
  relative: 1e-12 } satisfies RunConfig;

function diagnostic(state: ScienceState, key: string) {
  const value = state.extensions?.[0]?.entries.find(entry => entry.key === key)?.value;
  if (typeof value !== "number") throw new Error("Missing diagnostic " + key);
  return value;
}

for (const base of ["/", "/Rocket-Laboratory/"]) {
  test("runs local f64 gravity and orbital education fixtures at " + base, async ({ page, context, baseURL }) => {
    const external: string[] = [];
    const gpu: string[] = [];
    context.on("request", request => {
      const url = new URL(request.url());
      if (url.origin !== baseURL) external.push(url.href);
      if (/(?:compute\.worker|compute-client|inspect\.worker|webgpu|kernel-simd)-/.test(url.pathname)) gpu.push(url.pathname);
    });
    await context.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
    await page.goto(base + "cpu-check.html");
    const result = await page.evaluate(async ([circle, options]) => {
      const worker = new window.cpuCheck.CpuWorker();
      async function run(config: typeof circle | typeof options) {
        await worker.initialize();
        try { return await worker.run(config); }
        finally { await worker.dispose(); }
      }
      return {
        secure: isSecureContext, isolated: crossOriginIsolated, gpuExposed: Boolean(navigator.gpu),
        circular: await run(circle),
        elliptic: await run({ ...options, fixture: "elliptic-orbit", end: Math.PI / 2 - 0.4 }),
        gravity: await run({ ...circle, fixture: "gravity-pair", end: 0 }),
        disposed: worker.state,
      };
    }, [fixed, adaptive] as [RunConfig, RunConfig]);
    expect(result).toMatchObject({ secure: true, isolated: false, gpuExposed: false, disposed: "DISPOSED",
      circular: { state: "COMPLETED", last: { accepted: 629, rhs: 2516,
        science: { time: { seconds: 2 * Math.PI }, verification: "LIMITED" },
        education: { modelId: "education.kepler-orbit", modelVersion: 1, componentErrors: null } } },
      elliptic: { state: "COMPLETED", last: { education: { modelId: "education.kepler-orbit" } } },
      gravity: { state: "COMPLETED", last: { accepted: 0, rhs: 0, education: { modelId: "education.two-body-gravity" } } },
    });
    const circular = result.circular.last!;
    const companion = circular.education!.companion!;
    expect(circular.science.time).toEqual(companion.time);
    expect(circular.science.runId).toBe(companion.runId);
    expect(circular.science.frameId).toBe("education-inertial");
    expect(Math.abs(companion.position[0] - circular.science.position[0] - 1)).toBeLessThan(3e-9);
    expect(Math.abs(companion.position[1] - circular.science.position[1])).toBeLessThan(3e-9);
    expect(Math.abs(diagnostic(circular.science, "periodS") - 2 * Math.PI)).toBeLessThan(1e-8);
    const ellipse = result.elliptic.last!;
    const other = ellipse.education!.companion!;
    expect(Math.abs(other.position[0] - ellipse.science.position[0] + 0.4)).toBeLessThan(2e-8);
    expect(Math.abs(other.position[1] - ellipse.science.position[1] - Math.sqrt(0.84))).toBeLessThan(2e-8);
    expect(ellipse.education!.componentErrors).toHaveLength(12);
    const gravity = result.gravity.last!.science;
    expect(diagnostic(gravity, "separationM")).toBe(1);
    expect(diagnostic(gravity, "energyJ")).toBe(diagnostic(gravity, "potentialJ"));
    expect(companion.bodyId).not.toBe(circular.science.bodyId);
    expect(circular.education!.memoryBytes).toBeLessThanOrEqual(16 * 1024 * 1024);
    expect(circular.education!.wireBytes).toBeLessThanOrEqual(4096);
    expect(gpu).toEqual([]);
    expect(external).toEqual([]);
  });
}

test("matches analytical translation, damping and torque-free rotation in the CPU Worker", async ({ page }) => {
  await page.goto("/cpu-check.html");
  const result = await page.evaluate(async config => {
    const worker = new window.cpuCheck.CpuWorker();
    const reports = [];
    for (const [fixture, end] of [["constant-force", 2], ["linear-damping", 1], ["free-rotor", Math.PI]] as const) {
      await worker.initialize();
      try { reports.push(await worker.run({ ...config, fixture, end })); }
      finally { await worker.dispose(); }
    }
    return reports;
  }, fixed);
  const [particle, damped, rotor] = result;
  for (const report of result) expect(report).toMatchObject({ state: "COMPLETED", error: null });
  const p = particle!.last!.science;
  expect(p.position).toEqual([expect.closeTo(9, 11), expect.closeTo(1, 11), expect.closeTo(2.5, 11)]);
  expect(p.velocity).toEqual([expect.closeTo(7, 11), expect.closeTo(-1.5, 11), expect.closeTo(-0.25, 11)]);
  expect(diagnostic(p, "netWorkJ")).toBeCloseTo(50, 10);
  const d = damped!.last!.science;
  expect(Math.abs(d.velocity[0] - 2 * Math.exp(-1))).toBeLessThan(1e-9);
  expect(diagnostic(d, "netWorkJ")).toBeLessThan(0);
  const attitude = rotor!.last!.science;
  expect(attitude.rotation!.orientation).toEqual([expect.closeTo(0, 10), 0, 0, expect.closeTo(1, 10)]);
  expect(attitude.rotation!.angularVelocity).toEqual([0, 0, 1]);
  expect(diagnostic(attitude, "angularMomentumZ")).toBeCloseTo(4, 10);
});

test("preserves education checkpoints across pause, resume, cancel, failure and close", async ({ page }) => {
  await page.goto("/Rocket-Laboratory/cpu-check.html");
  const observed = await page.evaluate(async config => {
    const worker = new window.cpuCheck.CpuWorker();
    await worker.initialize();
    try {
      const invalid = await worker.run({ ...config, step: 0.5 }).catch((error: Error) => error.message);
      const long = { ...config, end: 2, step: 0.002 };
      const task = worker.run(long);
      const deadline = performance.now() + 3000;
      let last = await worker.poll();
      while ((last?.accepted ?? 0) === 0 && performance.now() < deadline) last = await worker.poll();
      await worker.pause();
      const paused = await worker.checkpoint();
      const same = await worker.poll();
      const resumeAt = performance.now();
      await worker.resume();
      const resumeMs = performance.now() - resumeAt;
      const resumed = await task;
      await worker.dispose();

      await worker.initialize();
      const continuous = await worker.run(long);
      await worker.dispose();

      await worker.initialize();
      const active = worker.run(long);
      await worker.pause();
      const beforeCancel = await worker.checkpoint();
      const at = performance.now();
      await worker.cancel();
      const cancelMs = performance.now() - at;
      const cancelled = await active;
      await worker.dispose();

      await worker.initialize();
      const limited = await worker.run({ ...long, attempts: 2 });
      await worker.dispose();

      await worker.initialize();
      const separated = await worker.run({ ...config, fixture: "gravity-pair", end: 2 });
      await worker.dispose();
      return { invalid, paused, same, resumed, continuous, cancelled, beforeCancel, limited, separated,
        resumeMs, cancelMs, state: worker.state };
    } finally { await worker.dispose(); }
  }, fixed);
  expect(observed.invalid).toBe("InvalidConfiguration");
  expect(observed.paused?.accepted).toBeGreaterThan(0);
  expect(observed.same).toEqual(observed.paused);
  const a = observed.resumed.last!;
  const b = observed.continuous.last!;
  expect(observed.resumed.state).toBe("COMPLETED");
  expect(observed.continuous.state).toBe("COMPLETED");
  expect(a.science).toEqual({ ...b.science, runId: a.science.runId });
  expect(a.education!.companion).toEqual({ ...b.education!.companion, runId: a.science.runId });
  expect(a.rhs).toBe(b.rhs);
  expect(observed.cancelled).toEqual({ state: "CANCELLED", last: observed.beforeCancel, forced: false, error: null });
  expect(observed.limited).toMatchObject({ state: "FAILED", last: { accepted: 2, rhs: 8 }, error: { kind: "AttemptLimit" } });
  expect(observed.separated).toMatchObject({ state: "FAILED", error: { kind: "Singularity", fault: { field: "separation" } } });
  expect(diagnostic(observed.separated.last!.science, "separationM")).toBeGreaterThan(0.25);
  expect(observed.state).toBe("DISPOSED");
  if (process.env.RL_DEV05_TIMING === "1") console.log("dev05-control", JSON.stringify({
    cancelMs: observed.cancelMs, resumeMs: observed.resumeMs, paused: observed.paused?.accepted, rhs: a.rhs,
  }));
});

test("measures the educational WASM workload with one warmup and five local samples", async ({ page }) => {
  test.skip(process.env.RL_DEV05_TIMING !== "1", "Opt-in timing");
  const base = process.env.RL_DEV05_BASE === "/Rocket-Laboratory/" ? "/Rocket-Laboratory/" : "/";
  await page.goto(base + "cpu-check.html");
  const outputs = await page.evaluate(async config => {
    const worker = new window.cpuCheck.CpuWorker();
    const samples = [];
    for (let i = 0; i < 6; i++) {
      const coldAt = performance.now();
      await worker.initialize();
      const start = performance.now();
      try {
        const result = await worker.run(config);
        const wallMs = performance.now() - start;
        if (result.state !== "COMPLETED" || !result.last?.education?.companion) throw new Error(JSON.stringify(result));
        if (i) samples.push({ initMs: start - coldAt, wallMs, workMs: result.last.education.workMs,
          memoryBytes: result.last.education.memoryBytes, wireBytes: result.last.education.wireBytes,
          rhs: result.last.rhs, accepted: result.last.accepted,
          relative: result.last.education.companion.position.map((v, j) => v - result.last!.science.position[j]!) });
      } finally { await worker.dispose(); }
    }
    return samples;
  }, fixed);
  expect(outputs).toHaveLength(5);
  for (const sample of outputs) {
    expect(sample).toMatchObject({ rhs: 2_516, accepted: 629 });
    expect(Math.abs(sample.relative[0]! - 1)).toBeLessThan(3e-9);
    expect(Math.abs(sample.relative[1]!)).toBeLessThan(3e-9);
  }
  console.log("dev05-wasm", JSON.stringify({ base, outputs }));
});
