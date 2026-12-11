import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { CpuFault, RunConfig } from "@rocket-laboratory/contracts/cpu";
import type { EnvironmentRequest } from "@rocket-laboratory/contracts/environment";

const rows = readFileSync(new URL("../fixtures/ussa1976-geometric.csv", import.meta.url), "utf8")
  .trim().split(/\r?\n/).slice(1).map(line => line.split(",").map(Number));
const atmosphere = { version: 1, body: { kind: "atmosphere", altitude: { basis: "geometric", value: 10, unit: "km" } } } satisfies EnvironmentRequest;
const circle = { fixture: "circular-orbit", method: "fixed", end: 2 * Math.PI, step: 0.01, min: 0, max: 0,
  absolute: 0, relative: 0, attempts: 10_000, rhs: 120_000 } satisfies RunConfig;

for (const base of ["/", "/Rocket-Laboratory/"]) {
  test("matches the offline atmosphere reference and preserves the CPU engine at " + base, async ({ page, context, baseURL }) => {
    const forbidden: string[] = [];
    context.on("request", request => {
      const url = new URL(request.url());
      if (url.origin !== baseURL || /(?:compute\.worker|compute-client|inspect\.worker|webgpu|kernel-simd)-/.test(url.pathname)) {
        forbidden.push(url.href);
      }
    });
    await context.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
    await page.goto(base + "cpu-check.html");
    const observed = await page.evaluate(async ({ heights, trial, fixture, measure }) => {
      const worker = new window.cpuCheck.CpuWorker();
      await worker.initialize();
      try {
        const pressures = [];
        for (const height of heights) {
          pressures.push(await worker.queryEnvironment({ ...trial, body: { kind: "atmosphere",
            altitude: { basis: "geometric", value: height!, unit: "m" } } }));
        }
        const errors = [];
        for (const query of [
          { ...trial, version: 2 },
          { ...trial, body: { ...trial.body, altitude: { ...trial.body.altitude, value: 80_001, unit: "m" } } },
          { ...trial, body: { ...trial.body, altitude: { ...trial.body.altitude, unit: "K_delta" } } },
          { ...trial, body: { ...trial.body, altitude: { ...trial.body.altitude, value: NaN } } },
        ]) {
          errors.push(await worker.queryEnvironment(query).then(() => null, (error: { details: CpuFault }) => error.details.fault.code));
        }
        const measurements = [];
        if (measure) {
          for (let i = 0; i < 9; i++) {
            const start = performance.now();
            const { computeMs } = await worker.queryEnvironment(trial);
            measurements.push({ wallMs: performance.now() - start, computeMs });
          }
        }
        const idle = { state: worker.state, last: await worker.poll() };
        const runAt = performance.now();
        const run = await worker.run(fixture);
        return { pressures, errors, idle, run, measurements, runWallMs: performance.now() - runAt,
          secure: isSecureContext, isolated: crossOriginIsolated, gpuExposed: Boolean(navigator.gpu) };
      } finally { await worker.dispose(); }
    }, { heights: rows.map(row => row[0]), trial: atmosphere, fixture: circle,
      measure: process.env.RL_DEV06_TIMING === "1" && base === "/" });
    expect(observed).toMatchObject({ secure: true, isolated: false, gpuExposed: false,
      errors: ["UNSUPPORTED_VERSION", "OUT_OF_RANGE", "INVALID_UNIT", "INVALID_PAYLOAD"],
      idle: { state: "READY", last: null }, run: { state: "COMPLETED", last: { accepted: 629, rhs: 2516,
        science: { time: { seconds: 2 * Math.PI }, verification: "LIMITED" } } } });
    for (const [i, response] of observed.pressures.entries()) {
      const [, temperature, pressure, density] = rows[i]!;
      expect(response.value.kind).toBe("atmosphere");
      if (response.value.kind !== "atmosphere") throw new Error("Unexpected environment response");
      const s = response.value.sample;
      expect(s.model).toMatchObject({ kind: "standardReference", modelVersion: 1, verification: "LIMITED",
        units: ["m", "K", "Pa", "kg/m^3"] });
      expect(Math.abs(s.temperatureK - temperature!)).toBeLessThan(0.001);
      expect(Math.abs(s.pressurePa - pressure!)).toBeLessThan(1e-4 * pressure!);
      expect(Math.abs(s.densityKgPerM3 - density!)).toBeLessThan(5e-5 * density!);
      expect(response.memoryBytes).toBeLessThanOrEqual(16 * 1024 * 1024);
      expect(response.wireBytes).toBeLessThanOrEqual(4096);
    }
    if (observed.measurements.length) console.log("DEV-06", JSON.stringify({ warm: observed.measurements,
      runWallMs: observed.runWallMs, bytes: observed.pressures[1]?.wireBytes,
      memory: observed.pressures[1]?.memoryBytes, backend: process.env.RL_BROWSER_CHANNEL }));
    expect(forbidden).toEqual([]);
  });
}

test("round-trips geographic data and validates educational rotation and fictional profiles over WASM", async ({ page }) => {
  await page.goto("/Rocket-Laboratory/cpu-check.html");
  const result = await page.evaluate(async () => {
    const worker = new window.cpuCheck.CpuWorker();
    async function observe() {
      await worker.initialize();
      try {
        const layers = await worker.queryEnvironment({ version: 1, body: { kind: "layers" } });
        const forward = await worker.queryEnvironment({ version: 1, body: { kind: "geodeticToCartesian", surface: "wgs84",
          coordinate: { latitudeDeg: 53 + 48 / 60 + 33.82 / 3600, longitudeDeg: 2 + 7 / 60 + 46.38 / 3600, heightM: 73 } } });
        if (forward.value.kind !== "geodeticToCartesian") throw new Error("Geographic response missing");
        const reverse = await worker.queryEnvironment({ version: 1, body: { kind: "cartesianToGeodetic", surface: "wgs84",
          positionM: forward.value.sample.positionM } });
        const seconds = Math.PI / 2 / 7.292115e-5;
        const spin = await worker.queryEnvironment({ version: 1, body: { kind: "earthSpin", time: { version: 1,
          epochId: "education-spin-zero-v1", scale: "simulation", seconds, outputSeq: 0, eventSeq: 0,
          validSeconds: { min: 0, max: 604800, minInclusive: true, maxInclusive: true } } } });
        const profile = { version: 1, id: "virtual.browser", name: "Fictional lab", description: "",
          radiusM: 1e3, surfaceGravityMPerS2: 0, weather: "unspecified", atmosphere: { kind: "vacuum" } } as const;
        const virtual = await worker.queryEnvironment({ version: 1, body: { kind: "validateVirtual", profile } });
        const badWeather = await worker.queryEnvironment({ version: 1, body: { kind: "validateVirtual",
          profile: { ...profile, weather: "cloudyIllustration" } } }).then(() => null, (error: { details: CpuFault }) => error.details.fault.code);
        const invalidCenter = await worker.queryEnvironment({ version: 1, body: { kind: "cartesianToGeodetic",
          surface: "wgs84", positionM: [0, 0, 0] } }).then(() => null, (error: { details: CpuFault }) => error.details.fault.code);
        return { layers, forward, reverse, spin, virtual, badWeather, invalidCenter };
      } finally { await worker.dispose(); }
    }
    const records = await observe();
    return { ...records, disposed: worker.state };
  });
  expect(result).toMatchObject({ disposed: "DISPOSED", badWeather: "INVALID_PAYLOAD", invalidCenter: "INVALID_FRAME",
    layers: { value: { kind: "layers", sample: { overviewOnly: ["thermosphere", "exosphere"] } } },
    forward: { value: { sample: { frame: { frameId: "reference-wgs84-fixed", handedness: "right", positionUnit: "m" },
      positionM: [expect.closeTo(3771793.97, 2), expect.closeTo(140253.34, 2), expect.closeTo(5124304.35, 2)] } } },
    reverse: { value: { kind: "cartesianToGeodetic", sample: { coordinate: { heightM: expect.closeTo(73, 6) } } } },
    spin: { value: { kind: "earthSpin", sample: { angleRad: expect.closeTo(Math.PI / 2, 12),
      orientationAtTime: { sourceFrameId: "education-spin-fixed", targetFrameId: "education-spin-inertial" } } } },
    virtual: { value: { kind: "validateVirtual", sample: { medium: "vacuum", availableHeightsM: null,
      model: { kind: "virtual", verification: "LIMITED" } } } },
  });
});
