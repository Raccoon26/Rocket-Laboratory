import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { RunConfig } from "@rocket-laboratory/contracts/cpu";
import type { VehicleDesign } from "@rocket-laboratory/contracts/vehicle";
import { assemblyText } from "@rocket-laboratory/i18n/assembly";
import { componentText } from "@rocket-laboratory/i18n/components";
import { locales } from "@rocket-laboratory/i18n/locale";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { vehicleText } from "@rocket-laboratory/i18n/vehicle";

test.use({ locale: "en-US" });

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const combo = (page: Page, name: string) => page.getByRole("combobox", { name, exact: true });
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const part = (page: Page, id: string) => page.locator('[data-part-id="' + id + '"]');
const view = (page: Page) => page.getByRole("region", { name: "Observation area" });
const source = (page: Page) => page.locator(".vehicle-review pre code");
async function design(page: Page): Promise<VehicleDesign> { return JSON.parse(await source(page).innerText()); }
async function open(page: Page, label: string) { await page.locator("summary").getByText(label, { exact: true }).click(); }

for (const base of ["/", "/Rocket-Laboratory/"]) {
  test("creates and restores a staged assembly using keyboard controls at " + base, async ({ page, context, baseURL }) => {
    const unexpected: string[] = [];
    context.on("request", request => {
      const url = new URL(request.url());
      if (url.origin !== baseURL || /\.worker|\.wasm|webgpu|three|render-3d/i.test(url.pathname)) unexpected.push(url.href);
    });
    await page.addInitScript(() => { Object.defineProperty(navigator, "gpu", { value: undefined }); });
    await page.goto(base + "vehicle-check.html");
    await button(page, "New rocket").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText(/This rocket is empty/)).toBeVisible();
    await open(page, "Assembly data");
    const blank = await design(page);
    expect(blank.visual.parts).toHaveLength(1);
    expect(blank.visualRevision).toBe(1);
    expect(blank.designId).not.toBe("sample-single");

    await button(page, "Rocket name and ID").click();
    await field(page, "Rocket name").fill("Paper model");
    await field(page, "Identifier").fill("LAB-B");
    await button(page, "Apply changes").click();
    await button(page, "Add stage").focus();
    await page.keyboard.press("Enter");
    const stage = (await design(page)).visual.parts.at(-1)!;
    await button(page, "Add stage").click();
    const second = (await design(page)).visual.parts.at(-1)!;
    await button(page, "Move up in list").focus();
    await page.keyboard.press("Enter");
    expect((await design(page)).visual.parts.find(item => item.id === second.id)!.order).toBe(0);
    await part(page, stage.id).focus();
    await page.keyboard.press("Enter");
    await open(page, "Part library");
    await combo(page, "Part type").selectOption("solar-panel");
    await button(page, "Add part").focus();
    await page.keyboard.press("Enter");
    const leaf = (await design(page)).visual.parts.at(-1)!;
    expect(leaf).toMatchObject({ parentId: stage.id, kind: "solar-panel" });
    await expect(part(page, leaf.id)).toHaveAttribute("aria-pressed", "true");
    await button(page, "Change position").click();
    await field(page, "X offset").fill("99");
    await expect(field(page, "X offset")).toHaveAttribute("aria-invalid", "true");
    await field(page, "X offset").fill("1.5");
    await combo(page, "Rotation axis").selectOption("2");
    await field(page, "Turn by (°)").fill("90");
    await button(page, "Apply changes").focus();
    await page.keyboard.press("Enter");
    const placed = await design(page);
    expect(placed.visual.parts.find(item => item.id === leaf.id)!.pose.offset).toEqual([1.5, 0, 0]);
    expect(placed.visual.parts.find(item => item.id === leaf.id)!.pose.orientation[3]).toBeCloseTo(Math.SQRT1_2);
    await button(page, "Undo").click();
    expect((await design(page)).visual.parts.find(item => item.id === leaf.id)!.pose).toEqual(leaf.pose);
    await button(page, "Redo").click();
    expect((await design(page)).visualRevision).toBe(placed.visualRevision + 2);
    expect((await design(page)).visual.parts.find(item => item.id === leaf.id)!.pose.offset).toEqual([1.5, 0, 0]);
    await open(page, "Open rockets");
    await button(page, "Duplicate rocket").click();
    const duplicate = await design(page);
    expect(duplicate).toMatchObject({ name: "Paper model", identifier: "LAB-B", visualRevision: 1 });
    expect(duplicate.designId).not.toBe(placed.designId);
    await combo(page, "My rocket").selectOption(placed.designId);
    expect((await design(page)).visualRevision).toBe(placed.visualRevision + 2);
    expect(unexpected).toEqual([]);
  });
}

test("drags a library item, reparents and reorders the tree, and commits a single Canvas move", async ({ page }) => {
  await page.setViewportSize({ width: 1350, height: 980 });
  await page.goto("/vehicle-check.html");
  await expect(combo(page, "View from")).toBeEnabled();
  await open(page, "Assembly data");
  await page.getByLabel("Assembly example").selectOption("stack");
  const initial = await design(page);

  await part(page, "cap").dragTo(part(page, "lower-group"));
  expect((await design(page)).visual.parts.find(item => item.id === "cap")!.parentId).toBe("lower-group");
  await part(page, "fin-right").dragTo(part(page, "fin-left"));
  const ordered = await design(page);
  expect(ordered.visual.parts.find(item => item.id === "fin-right")!.order)
    .toBeLessThan(ordered.visual.parts.find(item => item.id === "fin-left")!.order);

  await open(page, "Part library");
  await combo(page, "Part type").selectOption("probe");
  await combo(page, "Add to").selectOption("root");
  await button(page, "Add part").dragTo(view(page), { targetPosition: { x: 100, y: 108 } });
  const dropped = await design(page);
  expect(dropped.visual.parts.at(-1)).toMatchObject({ parentId: "root", kind: "probe" });
  expect(dropped.visualRevision).toBe(initial.visualRevision + 3);

  await part(page, "body").click();
  await button(page, "Center object").click();
  await button(page, "Move parts in the view").click();
  const canvas = page.locator("canvas");
  await canvas.scrollIntoViewIfNeeded();
  const rect = (await canvas.boundingBox())!;
  const x = rect.x + rect.width / 2;
  const y = rect.y + rect.height / 2;
  const picture = () => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
  const beforeMove = await picture();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 48, y - 16, { steps: 6 });
  await expect.poll(picture).not.toBe(beforeMove);
  expect((await design(page)).visualRevision).toBe(dropped.visualRevision);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect((await design(page)).visualRevision).toBe(dropped.visualRevision);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 20, { steps: 7 });
  await page.mouse.up();
  const moved = await design(page);
  expect(moved.visualRevision).toBe(dropped.visualRevision + 1);
  expect(moved.visual.parts.find(item => item.id === "body")!.pose.offset).not.toEqual([0, 0, 0]);
  await view(page).focus();
  await page.keyboard.press("ArrowRight");
  expect((await design(page)).visualRevision).toBe(moved.visualRevision + 1);
  await page.keyboard.press("Control+z");
  expect((await design(page)).visual.parts).toEqual(moved.visual.parts);
});

test("applies atomic group actions, confirms branch removal, and handles slots in the DOM", async ({ page }) => {
  await page.goto("/vehicle-check.html");
  await page.getByLabel("Assembly example").selectOption("stack");
  await open(page, "Assembly data");
  await page.getByRole("checkbox", { name: "Select multiple parts" }).check();
  await button(page, "Clear selection").click();
  await part(page, "lower-group").click();
  await part(page, "lower-body").click();
  await expect(page.getByText("Selected parts: 2")).toBeVisible();
  const initial = await design(page);
  await button(page, "Hide selected").click();
  expect((await design(page)).visualRevision).toBe(initial.visualRevision + 1);
  expect((await design(page)).visual.parts.filter(item => !item.visible).map(item => item.id)).toEqual(["lower-group", "lower-body"]);
  await button(page, "Show selected").click();
  await button(page, "Duplicate").click();
  const duplicated = await design(page);
  expect(duplicated.visual.parts).toHaveLength(initial.visual.parts.length + 2);
  await button(page, "Remove").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Remove 2 parts");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(await design(page)).toEqual(duplicated);
  await button(page, "Remove").click();
  await dialog.getByRole("button", { name: "Remove", exact: true }).click();
  expect((await design(page)).visual.parts).toHaveLength(initial.visual.parts.length);

  await page.getByRole("checkbox", { name: "Select multiple parts" }).uncheck();
  await part(page, "lower-group").click();
  await open(page, "Connection points");
  await button(page, "Add connection point").click();
  await part(page, "body").click();
  await open(page, "Connection points");
  await combo(page, "Connect to").selectOption("lower-group");
  const slot = (await design(page)).visual.slots.at(-1)!;
  await combo(page, "Choose a connection point").selectOption(slot.id);
  await button(page, "Connect part").click();
  expect((await design(page)).visual.parts.find(item => item.id === "body")).toMatchObject({ parentId: "lower-group", slotId: slot.id });
  await open(page, "Connection points");
  await button(page, "Detach to rocket").click();
  expect((await design(page)).visual.parts.find(item => item.id === "body")!.parentId).toBe("root");
  await expect(part(page, "lower-group")).toBeVisible();
  await page.getByRole("button", { name: "Collapse Lower group", exact: true }).click();
  await expect(part(page, "lower-body")).toHaveCount(0);
  await page.getByRole("button", { name: "Expand Lower group", exact: true }).click();
  await expect(part(page, "lower-body")).toBeVisible();
});

test("protects a draft across languages, sample switches and keyboard commands without Canvas at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 820 });
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto("/vehicle-check.html");
  await expect(page.getByRole("status")).toContainText("2D view is unavailable");
  await open(page, "Assembly data");
  await button(page, "Add stage").click();
  await button(page, "Change position").click();
  await field(page, "Z offset").fill("-2.75");
  const saved = await design(page);
  await page.getByLabel("Assembly example").selectOption("catalog");
  await page.getByRole("dialog").getByRole("button", { name: "Keep editing" }).click();
  await expect(field(page, "Z offset")).toHaveValue("-2.75");
  expect(await design(page)).toEqual(saved);

  let previous: Locale = "en";
  for (const locale of locales) {
    await combo(page, uiText(previous)("language")).selectOption(locale);
    previous = locale;
    const text = assemblyText(locale);
    await expect(button(page, text("undo"))).toBeEnabled();
    await expect(field(page, text("posZ"))).toHaveValue("-2.75");
    await expect(part(page, saved.visual.parts.at(-1)!.id)).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  }
  const editor = assemblyText(previous);
  await field(page, editor("posZ")).focus();
  await page.keyboard.press("Control+z");
  expect(await design(page)).toEqual(saved);
  await field(page, editor("posZ")).fill("-2.75");
  await button(page, componentText(previous)("apply")).click();
  await button(page, editor("undo")).click();
  expect((await design(page)).visual.parts).toEqual(saved.visual.parts);
  await expect(button(page, editor("redo"))).toBeEnabled();
  await button(page, editor("addStage")).click();
  await expect(button(page, editor("redo"))).toBeDisabled();
  await page.getByLabel(vehicleText(previous)("example")).selectOption("stack");
  expect((await design(page)).designId).toBe("sample-stack");
});

test("keeps authoritative science output and prior visual revisions across stage edits and undo", async ({ page, context }) => {
  const cpu = await context.newPage();
  await cpu.goto("/cpu-check.html");
  const config = { fixture: "circular-orbit", method: "fixed", end: 2 * Math.PI, step: 0.01,
    min: 0, max: 0, absolute: 0, relative: 0, attempts: 5000, rhs: 20000 } satisfies RunConfig;
  function run() {
    return cpu.evaluate(async options => {
      const worker = new window.cpuCheck.CpuWorker();
      await worker.initialize();
      try { return JSON.stringify(await worker.run(options), (key, value: unknown) =>
        key === "runId" || key === "workMs" ? undefined : value); }
      finally { await worker.dispose(); }
    }, config);
  }
  const baseline = await run();
  await page.goto("/vehicle-check.html");
  await open(page, "Assembly data");
  const original = await design(page);
  await button(page, "Add stage").click();
  await button(page, "Duplicate").click();
  await button(page, "Undo").click();
  await button(page, "Undo").click();
  expect(await design(page)).toEqual({ ...original, visualRevision: 5 });
  expect(await run()).toBe(baseline);
  expect(JSON.parse(baseline)).toMatchObject({ state: "COMPLETED", last: { accepted: 629, rhs: 2516 } });
  await cpu.close();
});
