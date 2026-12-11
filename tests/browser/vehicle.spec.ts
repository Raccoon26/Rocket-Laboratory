import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { RunConfig } from "@rocket-laboratory/contracts/cpu";
import { locales } from "@rocket-laboratory/i18n/locale";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { vehicleText } from "@rocket-laboratory/i18n/vehicle";

test.use({ locale: "en-US" });

const viewport = (page: Page) => page.getByRole("region", { name: "Observation area" });
const part = (page: Page, id: string) => page.locator('[data-part-id="' + id + '"]');
const canvas = (page: Page) => page.locator(".viewport canvas");

async function traceCanvas(page: Page) {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(navigator, "gpu", { value: undefined });
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value(this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
        if (kind !== "2d") throw new Error("Unexpected display API " + kind);
        return Reflect.apply(getContext, this, [kind, ...args]);
      },
    });
    const fill = CanvasRenderingContext2D.prototype.fill;
    const clearRect = CanvasRenderingContext2D.prototype.clearRect;
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    Object.defineProperty(CanvasRenderingContext2D.prototype, "fill", {
      value(this: CanvasRenderingContext2D, ...args: unknown[]) {
        this.canvas.dataset.colors = (this.canvas.dataset.colors ?? "") + this.fillStyle + ";";
        return Reflect.apply(fill, this, args);
      },
    });
    CanvasRenderingContext2D.prototype.clearRect = function (x, y, width, height) {
      this.canvas.dataset.colors = "";
      this.canvas.dataset.labels = "";
      clearRect.call(this, x, y, width, height);
    };
    CanvasRenderingContext2D.prototype.fillText = function (label, x, y, maxWidth) {
      this.canvas.dataset.labels = (this.canvas.dataset.labels ?? "") + label + ";";
      if (maxWidth === undefined) fillText.call(this, label, x, y);
      else fillText.call(this, label, x, y, maxWidth);
    };
  });
}

for (const base of ["/", "/Rocket-Laboratory/"]) {
  test("draws visual parts with the CPU and no external or GPU assets at " + base, async ({ page, context, baseURL }) => {
    const external: string[] = [];
    const gpu: string[] = [];
    context.on("request", request => {
      const url = new URL(request.url());
      if (url.origin !== baseURL) external.push(url.href);
      if (/three|render-3d|webgpu|gpu-check|inspect\.worker|compute\.worker|\.wasm$/i.test(url.pathname)) gpu.push(url.pathname);
    });
    await traceCanvas(page);
    await page.goto(base + "vehicle-check.html");
    await expect(page.getByRole("combobox", { name: "View from", exact: true })).toBeEnabled();
    await expect(canvas(page)).toHaveAttribute("data-colors", /#557ba5/);
    await expect(canvas(page)).toHaveAttribute("data-labels", /Main body/);
    await page.getByLabel("Assembly example").selectOption("stack");
    await expect(part(page, "lower-body")).toBeVisible();
    await expect(canvas(page)).toHaveAttribute("data-colors", /#a88aba/);
    await part(page, "lower-body").focus();
    await page.keyboard.press("Enter");
    await expect(part(page, "lower-body")).toHaveAttribute("aria-pressed", "true");
    await expect(canvas(page)).toHaveAttribute("data-labels", /Lower body/);
    await expect(page.getByText("Attached to · Lower group")).toBeVisible();

    for (const view of ["front", "top", "side"]) {
      await page.getByRole("combobox", { name: "View from", exact: true }).selectOption(view);
      await expect(page.getByRole("combobox", { name: "View from", exact: true })).toHaveValue(view);
    }
    await viewport(page).focus();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("+");
    await page.keyboard.press("Home");
    await page.getByRole("button", { name: "Zoom out", exact: true }).click();
    await page.getByRole("button", { name: "Reset view", exact: true }).click();
    await page.getByLabel("Show this part").uncheck();
    await expect(part(page, "lower-body")).toContainText("Hidden");
    await expect(canvas(page)).not.toHaveAttribute("data-colors", /#a88aba/);
    await page.getByText("Assembly data", { exact: true }).click();
    const design = JSON.parse(await page.locator("pre code").innerText());
    expect(design).toMatchObject({ designId: "sample-stack", visualRevision: 2 });
    expect(design.visual.parts.find((item: { id: string }) => item.id === "lower-body").visible).toBe(false);
    expect(external).toEqual([]);
    expect(gpu).toEqual([]);
  });
}

test("keeps assembly data across five locales and fits keyboard controls at 360 px", async ({ page }) => {
  await traceCanvas(page);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/vehicle-check.html");
  await page.getByLabel("Assembly example").selectOption("stack");
  await part(page, "cap").click();
  await page.getByText("Assembly data", { exact: true }).click();
  const original = await page.locator("pre code").innerText();
  let current: Locale = "en";
  for (const locale of locales) {
    await page.getByRole("combobox", { name: uiText(current)("language"), exact: true }).selectOption(locale);
    current = locale;
    const text = uiText(locale);
    const vehicle = vehicleText(locale);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("heading", { name: text("vehicleTitle") })).toBeVisible();
    await expect(page.getByLabel(vehicle("example"))).toHaveValue("stack");
    await expect(part(page, "cap")).toHaveAttribute("aria-pressed", "true");
    await expect(part(page, "cap")).toContainText(vehicle("cap"));
    await expect(canvas(page)).toHaveAttribute("data-labels", new RegExp(vehicle("cap")));
    await expect(page.locator("pre code")).toHaveText(original);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  }
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", current);
});

test("keeps the parts list when Canvas is unavailable and releases the buffer on page exit", async ({ page }) => {
  await page.goto("/vehicle-check.html");
  await expect(page.getByRole("combobox", { name: "View from", exact: true })).toBeEnabled();
  await canvas(page).evaluate((element: HTMLCanvasElement) => {
    if (element.width <= 0) throw new Error("Missing buffer");
    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
  });
  expect(await canvas(page).evaluate((element: HTMLCanvasElement) => [element.width, element.height])).toEqual([0, 0]);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await expect(page.getByRole("combobox", { name: "View from", exact: true })).toBeEnabled();

  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.reload();
  await expect(page.getByRole("status")).toHaveText(vehicleText("en")("noCanvas"));
  await expect(page.getByRole("combobox", { name: "View from", exact: true })).toBeDisabled();
  await page.getByLabel("Assembly example").selectOption("stack");
  await part(page, "lower-body").click();
  await expect(part(page, "lower-body")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Attached to · Lower group")).toBeVisible();
});

test("changing assembly, camera, quality and locale preserves authoritative CPU output", async ({ page, context }) => {
  const cpuPage = await context.newPage();
  await cpuPage.goto("/cpu-check.html");
  const config = { fixture: "circular-orbit", method: "fixed", end: 2 * Math.PI, step: 0.01, min: 0, max: 0,
    absolute: 0, relative: 0, attempts: 5000, rhs: 20000 } satisfies RunConfig;
  async function calculate() {
    return cpuPage.evaluate(async options => {
      const worker = new window.cpuCheck.CpuWorker();
      await worker.initialize();
      try {
        const result = await worker.run(options);
        return JSON.stringify(result, (key, value: unknown) => key === "runId" || key === "workMs" ? undefined : value);
      } finally {
        await worker.dispose();
      }
    }, config);
  }
  const before = await calculate();
  await page.goto("/vehicle-check.html");
  await page.getByLabel("Assembly example").selectOption("stack");
  await page.getByRole("combobox", { name: "View from", exact: true }).selectOption("top");
  await page.getByText("Display settings", { exact: true }).click();
  await page.getByLabel("Display quality").selectOption("low");
  await page.getByRole("combobox", { name: "Language", exact: true }).selectOption("ja");
  await page.getByLabel(vehicleText("ja")("showPart")).uncheck();
  expect(await calculate()).toBe(before);
  expect(JSON.parse(before)).toMatchObject({ state: "COMPLETED", last: { accepted: 629, rhs: 2516, eventId: null } });
  await cpuPage.close();
});
