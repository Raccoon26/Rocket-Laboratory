import { expect, test } from "@playwright/test";
import type { InputSnapshot, Profile } from "@rocket-laboratory/contracts/inputs";
import type { CpuFault } from "@rocket-laboratory/contracts/cpu";

const settings = { fixture: "constant-force", method: "fixed", end: 0.75, step: 0.01, min: 0, max: 0,
  absolute: 0, relative: 0, attempts: 1000, rhs: 12000 } as const;
const profiles = ["constant-force", "linear-damping", "free-rotor", "gravity-pair", "circular-orbit", "elliptic-orbit",
  "geometric-atmosphere", "geopotential-atmosphere", "wgs84", "sphere", "earth-spin", "virtual-vacuum", "virtual-gas"] as const satisfies readonly Profile[];
test.use({ locale: "en-US" });

for (const base of ["/", "/Rocket-Laboratory/"]) {
  test("checks canonical configuration in WASM and runs an immutable snapshot at " + base, async ({ page, context, baseURL }) => {
    const forbidden: string[] = [];
    context.on("request", request => {
      const url = new URL(request.url());
      if (url.origin !== baseURL || /(?:compute\.worker|compute-client|inspect\.worker|webgpu|kernel-simd)-/.test(url.pathname)) {
        forbidden.push(url.href);
      }
    });
    await context.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
    await page.goto(base + "cpu-check.html");
    const report = await page.evaluate(async ({ settings, profiles, measure }) => {
      const worker = new window.cpuCheck.CpuWorker();
      function reject(error: { details: CpuFault }) { return error.details.fault; }
      await worker.initialize();
      try {
        const catalogs = [];
        for (const profile of profiles) {
          const { value } = await worker.queryInputs({ kind: "catalog", profile });
          if (value.kind !== "catalog") throw Error("Catalog expected");
          catalogs.push(value.value);
        }
        const catalog = catalogs[0]!;
        const edited = catalog.fields.map((f, i) => ({ fieldId: f.fieldId, unit: f.unit, value: i === 0 ? 4 : 8 }));
        const initial = { version: 1, profile: catalog.profile, modelId: catalog.modelId, modelVersion: catalog.modelVersion, fields: edited };
        const accepted = await worker.queryInputs({ kind: "validate", snapshot: initial });
        if (accepted.value.kind !== "accepted") throw Error("Acceptance expected");
        const saved = accepted.value.value.snapshot;
        const invalid = [
          { ...initial, modelVersion: 2 },
          { ...initial, fields: [edited[0]!, edited[0]!] },
          { ...initial, fields: [{ ...edited[0]!, unit: "g" }, edited[1]!] },
          { ...initial, fields: [{ ...edited[0]!, value: 0 }, edited[1]!] },
        ];
        const errors = [];
        for (const input of invalid) errors.push(await worker.run({ ...settings, input }).then(() => null, reject));
        const before = { state: worker.state, last: await worker.poll() };
        const timings = [];
        const gasTimings = [];
        if (measure) {
          const gas = catalogs.find(catalog => catalog.profile === "virtual-gas")!;
          const sample = { version: 1, profile: gas.profile, modelId: gas.modelId, modelVersion: gas.modelVersion,
            fields: gas.fields.map(f => ({ fieldId: f.fieldId, unit: f.unit, value: f.defaultValue })),
            virtualDetails: { id: "virtual.test", name: "Lab", description: "", weather: "unspecified" as const,
              rows: [{ heightM: 0, temperatureK: 250, pressurePa: 75000, densityKgPerM3: 1 },
                { heightM: 100, temperatureK: 240, pressurePa: 57600, densityKgPerM3: 0.8 }] } };
          for (let i = 0; i < 9; i++) {
            const t = performance.now();
            const trial = await worker.queryInputs({ kind: "validate", snapshot: initial });
            timings.push([performance.now() - t, trial.computeMs]);
            const start = performance.now();
            const combined = await worker.queryInputs({ kind: "validate", snapshot: sample });
            gasTimings.push([performance.now() - start, combined.computeMs]);
          }
        }
        const runPromise = worker.run({ ...settings, input: initial });
        edited[0]!.value = 2; // Structured-clone dispatch has already captured the original value.
        const run = await runPromise;
        return { before, errors, saved, run, catalogs, timings, gasTimings, wireBytes: accepted.wireBytes,
          memoryBytes: accepted.memoryBytes, isolated: crossOriginIsolated };
      } finally { await worker.dispose(); }
    }, { settings, profiles, measure: base === "/" && process.env.RL_DEV07_TIMING === "1" });

    expect(report.catalogs.map(catalog => catalog.profile)).toEqual(profiles);
    expect(report.before).toEqual({ state: "READY", last: null });
    expect(report.isolated).toBe(false);
    expect(report.errors.map(error => error?.code)).toEqual(["UNSUPPORTED_VERSION", "DUPLICATE", "INVALID_UNIT", "OUT_OF_RANGE"]);
    expect(report.saved.fields[0]?.value).toBe(4);
    expect(report.run).toMatchObject({ state: "COMPLETED", last: { science: { velocity: [expect.closeTo(2.5, 12), expect.closeTo(0.125, 12), -0.25] } } });
    expect(report.memoryBytes).toBeLessThanOrEqual(16 * 1024 * 1024);
    expect(forbidden).toEqual([]);
    if (report.timings.length) {
      console.log("DEV-07", JSON.stringify({ worker: report.timings, compound: report.gasTimings,
        bytes: report.wireBytes, memory: report.memoryBytes }));
    }
  });

  test("edits and confirms quantities with a keyboard in the review at " + base, async ({ page }) => {
    await page.addInitScript(() => {
      let calls = 0;
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (message, options) {
        document.documentElement.dataset.workerCalls = String(++calls);
        post.call(this, message, options as StructuredSerializeOptions);
      };
    });
    await page.goto(base + "input-check.html");
    const mass = page.getByRole("textbox", { name: "Mass", exact: true });
    const unit = page.getByRole("combobox", { name: "Mass · Unit", exact: true });
    const model = page.getByRole("combobox", { name: "Choose a model" });
    await expect(mass).toHaveValue("2");
    await model.focus();
    await page.keyboard.press("Tab");
    await expect(mass).toBeFocused();
    await expect(mass).toHaveCSS("outline-width", "2px");
    await page.keyboard.press("Tab");
    await expect(unit).toBeFocused();
    await unit.press("ArrowDown"); await unit.press("Enter");
    await expect(mass).toHaveValue("2000");
    await mass.fill("1e+");
    await mass.press("Enter");
    await expect(mass).toBeFocused();
    await expect(mass).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("alert").getByRole("link")).toHaveText(/Finish entering the number/);
    await mass.selectText();
    await page.keyboard.insertText("２．５ｅ３");
    await expect(page.locator("html")).toHaveAttribute("data-worker-calls", "2");
    await page.getByRole("button", { name: "Check inputs" }).click();
    await expect(page.getByRole("status")).toHaveText("Inputs are ready");
    await mass.fill("2900");
    await page.getByRole("button", { name: "Cancel edits" }).click();
    await expect(mass).toHaveValue("２．５ｅ３");
    await page.getByRole("button", { name: "Start experiment" }).click();
    await expect(page.getByRole("heading", { name: "Experiment results" })).toBeVisible();
    await page.getByText("Inputs used for this result").click();
    await expect(page.getByText("2.5 kg", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Restore defaults" }).click();
    await expect(mass).toHaveValue("2");
    if (process.env.RL_DEV07_TIMING === "1" && base === "/") {
      const values = await mass.evaluate(async node => {
        const input = node as HTMLInputElement;
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
        const frame = () => new Promise<number>(resolve => requestAnimationFrame(() => resolve(performance.now())));
        const samples = [];
        for (let i = 0; i < 10; i++) {
          await frame();
          const start = performance.now();
          set.call(input, i % 2 ? "2.1" : "2.2");
          input.dispatchEvent(new InputEvent("input", { bubbles: true, data: input.value }));
          const delay = (await frame()) - start;
          if (i) samples.push(delay);
        }
        return samples;
      });
      console.log("DEV-07 input-to-frame", JSON.stringify(values));
    }
  });
}

test("keeps IME drafts intact and reports the failing virtual gas row at a narrow viewport", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 850 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/Rocket-Laboratory/input-check.html");
  await page.getByRole("button", { name: "Environment", exact: true }).click();
  await page.getByRole("combobox", { name: "Language", exact: true }).selectOption("ja");
  const altitude = page.getByRole("textbox", { name: "幾何高度" });
  await expect(altitude).toHaveValue("0");
  await altitude.focus();
  await altitude.evaluate(input => {
    input.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
  });
  await altitude.selectText();
  await page.keyboard.insertText("１．２ｅ");
  await expect(altitude).toHaveValue("１．２ｅ");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await altitude.evaluate(input => {
    input.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "１．２ｅ" }));
  });
  await altitude.fill("１．２ｅ３");
  await page.getByRole("button", { name: "入力値を確認" }).click();
  await expect(page.getByRole("status")).toHaveText("入力値を確認しました");
  await page.getByRole("button", { name: "結果を表示" }).click();
  await expect(page.getByRole("heading", { name: "実験結果" })).toBeVisible();
  const model = page.getByRole("combobox", { name: "モデルを選択" });
  await model.selectOption("virtual-gas");
  await page.getByRole("button", { name: "行を追加" }).click();
  const row = page.getByRole("group", { name: "行 2" });
  const pressure = row.getByRole("textbox", { name: "気圧", exact: true });
  await pressure.fill("70000");
  await page.getByRole("button", { name: "入力値を確認" }).click();
  await expect(pressure).toBeFocused();
  await expect(pressure).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("alert")).toContainText("圧力＝密度");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await pressure.fill("75000");
  await page.getByText("環境の詳細設定", { exact: true }).click();
  const name = page.getByRole("textbox", { name: "名前", exact: true });
  await name.fill("");
  await page.getByRole("button", { name: "入力値を確認" }).click();
  await expect(name).toBeFocused();
  await name.fill("実験");
  await expect(name).toBeVisible();
  await page.getByRole("button", { name: "入力値を確認" }).click();
  await expect(page.getByRole("status")).toHaveText("入力値を確認しました");
});

test("validates atmosphere JSON in the preview before executing", async ({ page }) => {
  await page.goto("/cpu-check.html");
  const observed = await page.evaluate(async () => {
    const worker = new window.cpuCheck.CpuWorker();
    await worker.initialize();
    try {
      const response = await worker.queryInputs({ kind: "catalog", profile: "geometric-atmosphere" });
      if (response.value.kind !== "catalog") throw Error("Catalog expected");
      const { modelId, modelVersion, profile, fields } = response.value.value;
      const make = (value: number): InputSnapshot => ({ version: 1, modelId, modelVersion, profile,
        fields: [{ fieldId: fields[0]!.fieldId, unit: "m", value }] });
      const approved = await worker.queryInputs({ kind: "validate", snapshot: make(10000) });
      if (approved.value.kind !== "accepted") throw Error("Acceptance expected");
      const result = await worker.queryInputs({ kind: "query", snapshot: approved.value.value.snapshot });
      const error = await worker.queryInputs({ kind: "query", snapshot: make(80001) }).then(() => null,
        (error: { details: CpuFault }) => error.details.fault);
      return { result: result.value, error, state: worker.state, last: await worker.poll() };
    } finally { await worker.dispose(); }
  });
  expect(observed).toMatchObject({ error: { code: "OUT_OF_RANGE", field: "geometric-altitude" }, state: "READY", last: null,
    result: { kind: "sample", value: { kind: "atmosphere", sample: { geometricM: 10000, temperatureK: expect.closeTo(223.252, 3) } } } });
});

test("uses a supported first-visit language and shares an explicit choice across pages", async ({ page, context, baseURL }) => {
  const external: string[] = [];
  context.on("request", request => {
    if (new URL(request.url()).origin !== baseURL) external.push(request.url());
  });
  await context.addInitScript(() => {
    const preferences = location.search.includes("unsupported") ? ["es-MX", "de-DE"] : ["es-MX", "zh-TW"];
    Object.defineProperty(navigator, "languages", { value: preferences });
    Object.defineProperty(navigator, "language", { value: preferences[0] });
  });
  await page.goto("/?unsupported");
  await expect(page.getByRole("button", { name: "Check calculation setup" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.goto("/Rocket-Laboratory/");
  await expect(page.getByRole("button", { name: "檢查運算環境" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hant");
  await page.goto("/Rocket-Laboratory/input-check.html");
  await expect(page.getByRole("heading", { name: "設定實驗條件" })).toBeVisible();
  await page.getByRole("combobox", { name: "語言", exact: true }).selectOption("ko");
  await expect(page.getByRole("heading", { name: "실험 조건 설정" })).toBeVisible();
  await page.goto("/?unsupported");
  await expect(page.getByRole("button", { name: "계산 준비 확인" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  expect(external).toEqual([]);
});
