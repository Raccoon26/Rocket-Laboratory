import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { componentText } from "@rocket-laboratory/i18n/components";
import { locales } from "@rocket-laboratory/i18n/locale";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { uiText } from "@rocket-laboratory/i18n/ui";
import type { RunConfig } from "@rocket-laboratory/contracts/cpu";

test.use({ locale: "en-US" });

const pickPart = (page: Page, id: string) => page.locator('[data-part-id="' + id + '"]');
const committed = async (page: Page) => JSON.parse(await page.locator(".vehicle-review pre code").innerText());
const change = (page: Page, accessibleName: string) => page.getByRole("textbox", { name: accessibleName, exact: true });

for (const base of ["/", "/Rocket-Laboratory/"]) {
  test("previews and applies decorative profiles with bounded local resources at " + base, async ({ page, context, baseURL }) => {
    const disallowed: string[] = [];
    context.on("request", request => {
      const url = new URL(request.url());
      if (url.origin !== baseURL || /webgpu|gpu-check|three|render-3d|\.wasm$|\.worker/i.test(url.pathname)) disallowed.push(url.href);
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "gpu", { value: undefined });
      const nativeContext = HTMLCanvasElement.prototype.getContext;
      Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
        value(this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
          if (kind !== "2d") throw new Error("Unexpected graphics API");
          return Reflect.apply(nativeContext, this, [kind, ...args]);
        },
      });
    });
    await page.goto(base + "vehicle-check.html");
    await page.getByLabel("Assembly example").selectOption("catalog");
    await expect(page.locator("[data-part-id]")).toHaveCount(24);
    await page.getByText("Assembly data", { exact: true }).click();
    const initial = await committed(page);
    await pickPart(page, "nozzle").focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Edit shape", exact: true }).click();
    const canvas = page.locator("canvas");
    await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.width)).toBeGreaterThan(100);
    const paint = () => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
    const baseDrawing = await paint();
    await page.getByRole("combobox", { name: "Shape preset", exact: true }).selectOption("spike");
    await expect.poll(paint).not.toBe(baseDrawing);
    await page.getByRole("combobox", { name: "Shape preset", exact: true }).selectOption("custom");
    await page.getByRole("button", { name: "Add width point" }).click();
    await page.getByRole("button", { name: "Add width point" }).click();
    await expect(page.getByRole("button", { name: "Add width point" })).toBeDisabled();
    await change(page, "Width point 1").fill("7");
    await expect(change(page, "Width point 1")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("button", { name: "Apply changes", exact: true })).toBeDisabled();
    expect((await committed(page)).visualRevision).toBe(initial.visualRevision);
    await change(page, "Width point 1").fill("0.85");
    await change(page, "Display length").fill("2.2");
    await change(page, "Side rotation (°)").fill("70");
    await change(page, "Color value").fill("#339966");
    await page.getByRole("combobox", { name: "Surface look", exact: true }).selectOption("ceramic");
    await page.getByRole("combobox", { name: "Badge reference", exact: true }).selectOption("demo-badge");
    await expect(page.getByRole("status")).toHaveText("Preview · changes are pending");
    await page.getByRole("combobox", { name: "View from", exact: true }).selectOption("front");
    await page.getByRole("combobox", { name: "View from", exact: true }).selectOption("top");
    await page.getByRole("combobox", { name: "View from", exact: true }).selectOption("side");
    await page.getByRole("combobox", { name: "Color theme" }).selectOption("light");
    await page.getByRole("button", { name: "Apply changes", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText("Changes applied.");
    const applied = await committed(page);
    expect(applied.visualRevision).toBe(initial.visualRevision + 1);
    expect(applied.visual.parts.find((part: { id: string }) => part.id === "nozzle")).toMatchObject({
      name: "nozzle", appearance: { size: [1, 0.75, 2.2], color: "#339966", surface: "ceramic",
        logoId: "demo-badge", profile: { preset: "custom", widths: [0.85, 0.55, 0.75, 0.8, 0.8, 0.8] } },
    });
    expect(applied.visual.parts.find((part: { id: string }) => part.id === "engine"))
      .toEqual(initial.visual.parts.find((part: { id: string }) => part.id === "engine"));
    await page.getByRole("button", { name: "Edit shape", exact: true }).click();
    await page.getByRole("button", { name: "Reset shape", exact: true }).click();
    await expect(page.getByRole("combobox", { name: "Shape preset", exact: true })).toHaveValue("bell");
    await page.getByRole("button", { name: "Cancel changes", exact: true }).click();
    expect(await committed(page)).toEqual(applied);
    expect(disallowed).toEqual([]);
  });
}

test("preserves draft values in five languages and supports editing without Canvas at 360 px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto("/vehicle-check.html");
  await expect(page.getByRole("status")).toContainText("2D view is unavailable");
  await page.getByRole("button", { name: "Edit shape", exact: true }).click();
  await change(page, "Part name").fill("Model label");
  await change(page, "Display width").fill("2.4");
  let previous: Locale = "en";
  for (const locale of locales) {
    await page.getByRole("combobox", { name: uiText(previous)("language"), exact: true }).selectOption(locale);
    previous = locale;
    const text = componentText(locale);
    await expect(page.getByRole("heading", { name: text("heading") })).toBeVisible();
    await expect(change(page, text("partName"))).toHaveValue("Model label");
    await expect(change(page, text("width"))).toHaveValue("2.4");
    await expect(pickPart(page, "body")).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  }
  await page.getByRole("button", { name: componentText(previous)("apply"), exact: true }).click();
  await expect(page.getByText(componentText(previous)("applied"), { exact: true })).toBeVisible();
  await page.getByText("查看組裝資料", { exact: true }).click();
  expect(await committed(page)).toMatchObject({ version: 2, visualRevision: 2 });
});

test("applying an engine decoration keeps the actual CPU calculation and existing v1 fixture intact", async ({ page, context }) => {
  const cpu = await context.newPage();
  await cpu.goto("/cpu-check.html");
  const config = { fixture: "circular-orbit", method: "fixed", end: 2 * Math.PI, step: 0.01,
    min: 0, max: 0, absolute: 0, relative: 0, attempts: 5000, rhs: 20000 } satisfies RunConfig;
  function calculate() {
    return cpu.evaluate(async options => {
      const worker = new window.cpuCheck.CpuWorker();
      await worker.initialize();
      try {
        const result = await worker.run(options);
        return JSON.stringify(result, (key, value: unknown) => key === "runId" || key === "workMs" ? undefined : value);
      } finally { await worker.dispose(); }
    }, config);
  }
  const original = await calculate();
  await page.goto("/vehicle-check.html");
  await page.getByText("Assembly data", { exact: true }).click();
  expect(await committed(page)).toMatchObject({ version: 1, visualRevision: 1 });
  await page.getByLabel("Assembly example").selectOption("catalog");
  await pickPart(page, "engine").click();
  await page.getByRole("button", { name: "Edit shape", exact: true }).click();
  await page.getByRole("combobox", { name: "Shape preset", exact: true }).selectOption("bell");
  await page.getByRole("button", { name: "Apply changes", exact: true }).click();
  await expect(page.getByText("Changes applied.", { exact: true })).toBeVisible();
  expect(await calculate()).toBe(original);
  expect(JSON.parse(original)).toMatchObject({ state: "COMPLETED", last: { accepted: 629, rhs: 2516 } });
  await cpu.close();
});
