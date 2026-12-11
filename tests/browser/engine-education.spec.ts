import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { RunConfig } from "@rocket-laboratory/contracts/cpu";
import type { EngineEducation } from "@rocket-laboratory/contracts/engine-education";
import type { VehicleDesign } from "@rocket-laboratory/contracts/vehicle";
import { componentText } from "@rocket-laboratory/i18n/components";
import { locales } from "@rocket-laboratory/i18n/locale";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { propulsionText } from "@rocket-laboratory/i18n/propulsion";
import { uiText } from "@rocket-laboratory/i18n/ui";

test.use({ locale: "en-US" });

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const combo = (page: Page, name: string) => page.getByRole("combobox", { name, exact: true });
const textbox = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const part = (page: Page, id: string) => page.locator('[data-part-id="' + id + '"]');
const section = (page: Page, name: string) => page.locator("summary").getByText(name, { exact: true });
const source = (page: Page) => page.locator(".vehicle-review pre code");
const educational = (page: Page) => page.locator("[data-engine-education]");
const read = async (page: Page): Promise<EngineEducation> => JSON.parse(await educational(page).innerText());
const design = async (page: Page): Promise<VehicleDesign> => JSON.parse(await source(page).innerText());

async function catalog(page: Page, base = "/") {
  await page.goto(base + "vehicle-check.html");
  await page.getByLabel("Assembly example").selectOption("catalog");
}
async function edit(page: Page) {
  await button(page, "Engine settings").click();
  await expect(combo(page, "Propulsion type")).toBeFocused();
}

for (const base of ["/", "/Rocket-Laboratory/"]) {
  test("reads local lessons and applies or clears engine education at " + base, async ({ page, context, baseURL }) => {
    const unexpected: string[] = [];
    context.on("request", request => {
      const url = new URL(request.url());
      if (url.origin !== baseURL || /\.worker|\.wasm|webgpu|three|render-3d/i.test(url.pathname)) unexpected.push(url.href);
    });
    await page.addInitScript(() => { Object.defineProperty(navigator, "gpu", { value: undefined }); });
    await catalog(page, base);
    await expect(button(page, "Engine settings")).toHaveCount(0);
    await part(page, "engine").focus();
    await page.keyboard.press("Enter");
    await section(page, "Assembly data").click();
    await section(page, "Engine learning data").click();
    const before = await design(page);
    expect(await read(page)).toMatchObject({ educationRevision: 1, engines: [] });

    await button(page, "Engine settings").focus();
    await page.keyboard.press("Enter");
    await expect(combo(page, "Propulsion type")).toBeFocused();
    await expect(combo(page, "Propulsion type").locator("option")).toHaveCount(5);
    await combo(page, "Propulsion type").selectOption("solid");
    await expect(combo(page, "Fuel category").locator("option")).toHaveCount(5);
    await combo(page, "Fuel category").selectOption("liquid");
    await textbox(page, "Fictional engine name").fill("Paper engine");
    await textbox(page, "Learning notes").fill("<b>not plain text</b>");
    await button(page, "Apply changes").click();
    await expect(textbox(page, "Learning notes")).toHaveAttribute("aria-invalid", "true");
    expect(await read(page)).toMatchObject({ educationRevision: 1, engines: [] });
    await textbox(page, "Learning notes").fill("Start with a solid-state label.");
    await section(page, "Explore the science").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("link", { name: /OpenStax/ })).toHaveAttribute("href", /conservation-of-linear-momentum/);
    await expect(page.getByText("Momentum", { exact: true })).toBeVisible();
    await button(page, "Apply changes").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Engine settings applied.");
    await expect(button(page, "Engine settings")).toBeFocused();
    const saved = await read(page);
    expect(saved).toMatchObject({ educationRevision: 2, engines: [{ partId: "engine", preset: { id: "solid" },
      fuel: { id: "liquid" }, name: "Paper engine" }] });
    expect(await design(page)).toEqual(before);

    await edit(page);
    await button(page, "Apply changes").click();
    expect(await read(page)).toEqual(saved);
    await edit(page);
    await combo(page, "Propulsion type").selectOption("hybrid");
    await expect(combo(page, "Fuel category")).toHaveValue("liquid");
    await button(page, "Cancel changes").click();
    expect(await read(page)).toEqual(saved);
    await edit(page);
    await button(page, "Restore defaults").click();
    await expect(combo(page, "Propulsion type")).toHaveValue("");
    expect(await read(page)).toEqual(saved);
    await button(page, "Apply changes").click();
    expect(await read(page)).toMatchObject({ educationRevision: 3, engines: [] });
    await button(page, "Undo").click();
    expect((await read(page)).engines).toEqual(saved.engines);
    await button(page, "Redo").click();
    expect(await read(page)).toMatchObject({ educationRevision: 5, engines: [] });
    expect(await design(page)).toEqual(before);
    expect(unexpected).toEqual([]);
  });
}

test("keeps per-engine settings through duplicate, removal, visual edits and whole-rocket copies", async ({ page }) => {
  await catalog(page);
  await part(page, "engine").click();
  await section(page, "Assembly data").click();
  await section(page, "Engine learning data").click();
  await edit(page);
  await combo(page, "Propulsion type").selectOption("hybrid");
  await textbox(page, "Fictional engine name").fill("First classroom engine");
  await button(page, "Apply changes").click();
  const first = (await read(page)).engines[0]!;
  await button(page, "Duplicate").click();
  const second = (await read(page)).engines.find(entry => entry.partId !== first.partId)!;
  expect(second.name).toBe(first.name);
  expect(second.id).not.toBe(first.id);
  await edit(page);
  await combo(page, "Propulsion type").selectOption("liquid");
  await combo(page, "Fuel category").selectOption("custom");
  await textbox(page, "Name of the fictional fuel").fill("Learning label");
  await textbox(page, "Fictional engine name").fill("Second classroom engine");
  await button(page, "Apply changes").click();
  const both = await read(page);
  expect(both.engines[0]).toEqual(first);
  expect(both.engines[1]).toMatchObject({ preset: { id: "liquid" }, customFuel: "Learning label" });
  await button(page, "Edit shape").click();
  await textbox(page, "Color value").fill("#449966");
  await button(page, "Apply changes").click();
  expect(await read(page)).toEqual(both);
  const old = await design(page);
  await button(page, "Remove").click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
  expect((await read(page)).engines).toEqual([first]);
  await button(page, "Undo").click();
  expect((await read(page)).engines).toEqual(both.engines);
  expect((await design(page)).visualRevision).toBe(old.visualRevision + 2);

  await section(page, "Open rockets").click();
  await button(page, "Duplicate rocket").click();
  await expect(combo(page, "My rocket")).not.toHaveValue(old.designId);
  if (!(await educational(page).isVisible())) await section(page, "Engine learning data").click();
  const copy = await read(page);
  expect(copy).toMatchObject({ educationRevision: 1 });
  expect(copy.designId).not.toBe(old.designId);
  expect(copy.engines.map(entry => entry.designId)).toEqual([copy.designId, copy.designId]);
  expect(copy.engines.map(entry => entry.partId)).toEqual(both.engines.map(entry => entry.partId));
  expect(copy.engines[0]!.id).not.toBe(first.id);
});

test("keeps drafts and shared history through five languages and Canvas fallback at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 820 });
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await catalog(page);
  await expect(page.getByRole("status")).toContainText("2D view is unavailable");
  await part(page, "engine").click();
  await section(page, "Engine learning data").click();
  await edit(page);
  await combo(page, "Propulsion type").selectOption("solid");
  await button(page, "Apply changes").click();
  await edit(page);
  await combo(page, "Propulsion type").selectOption("custom");
  await textbox(page, "Name of the fictional type").fill("Classroom fiction");
  await combo(page, "Fuel category").selectOption("mixed");
  await textbox(page, "Learning notes").fill("Keep draft \n during language changes");
  const saved = await read(page);
  await page.getByLabel("Assembly example").selectOption("stack");
  await page.getByRole("dialog").getByRole("button", { name: "Keep editing", exact: true }).click();

  let current: Locale = "en";
  for (const locale of locales) {
    await combo(page, uiText(current)("language")).selectOption(locale);
    current = locale;
    const text = propulsionText(locale);
    await expect(textbox(page, text("customMethod"))).toHaveValue("Classroom fiction");
    await expect(textbox(page, text("description"))).toHaveValue("Keep draft \n during language changes");
    await expect(combo(page, text("fuel"))).toHaveValue("mixed");
    await expect(part(page, "engine")).toHaveAttribute("aria-pressed", "true");
    expect(await read(page)).toEqual(saved);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  }
  await combo(page, uiText(current)("theme")).selectOption("light");
  await button(page, componentText(current)("apply")).click();
  expect((await read(page)).engines[0]).toMatchObject({ preset: { id: "custom" }, customMethod: "Classroom fiction", fuel: { id: "mixed" } });
});

test("keeps the exact CPU solution and visual reference after educational choices", async ({ page, context }) => {
  const cpu = await context.newPage();
  await cpu.goto("/cpu-check.html");
  const config = { fixture: "circular-orbit", method: "fixed", end: 2 * Math.PI, step: 0.01,
    min: 0, max: 0, absolute: 0, relative: 0, attempts: 5000, rhs: 20000 } satisfies RunConfig;
  function calculate() {
    return cpu.evaluate(async options => {
      const worker = new window.cpuCheck.CpuWorker();
      await worker.initialize();
      try { return JSON.stringify(await worker.run(options), (key, value: unknown) =>
        key === "runId" || key === "workMs" ? undefined : value); }
      finally { await worker.dispose(); }
    }, config);
  }
  const before = await calculate();
  await catalog(page);
  await part(page, "engine").click();
  await section(page, "Assembly data").click();
  const visual = await design(page);
  await edit(page);
  await combo(page, "Propulsion type").selectOption("hybrid");
  await combo(page, "Fuel category").selectOption("mixed");
  await button(page, "Apply changes").click();
  await button(page, "Undo").click();
  await button(page, "Redo").click();
  expect(await design(page)).toEqual(visual);
  expect(await calculate()).toBe(before);
  expect(JSON.parse(before)).toMatchObject({ state: "COMPLETED", last: { accepted: 629, rhs: 2516 } });
  await cpu.close();
});
