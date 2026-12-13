import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { launchText } from "@rocket-laboratory/i18n/launch";
import { locales } from "@rocket-laboratory/i18n/locale";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { vehicleHistoryText } from "@rocket-laboratory/i18n/vehicle-history";

test.use({ locale: "en-US" });
const words = vehicleHistoryText("en");
const scene = (page: Page) => page.locator(".launch-review");
const editor = (page: Page) => page.locator(".vehicle-review");
const timeline = (page: Page) => page.getByRole("region", { name: words("history"), exact: true });
const action = (page: Page, area: "assembly" | "scene", name: string) =>
  (area === "assembly" ? editor(page) : scene(page)).getByRole("button", { name, exact: true });
const phase = (page: Page) => scene(page).locator("[data-launch-phase]");
const total = (page: Page, field: string) => timeline(page).locator(`[data-history-total="${field}"]`);

async function openHistory(page: Page, area: "assembly" | "scene") {
  await (area === "assembly" ? editor(page) : scene(page)).locator("summary").getByText(words("history"), { exact: true }).click();
  await expect(timeline(page)).toBeVisible();
}

async function prepare(page: Page) {
  await action(page, "scene", "Prepare scene").click();
  await expect(phase(page)).toHaveAttribute("data-launch-phase", "ready");
}

test("records a mission and its real linked experiment, then keeps the old revision through replacement and duplication", async ({ page }) => {
  await page.clock.install();
  await page.goto("/vehicle-check.html");
  await action(page, "assembly", "Physics experiments").click();
  await action(page, "assembly", "Check input values").click();
  await action(page, "assembly", "Link experiment").click();
  await action(page, "assembly", "Start experiment").click();
  const science = page.locator("[data-linked-record]");
  await expect(science).toHaveCount(1);
  const measured = await science.textContent();
  await action(page, "assembly", "View launch scene").click();
  await prepare(page);
  await action(page, "scene", "Start launch scene").click();
  await page.clock.runFor(8500);
  await expect(phase(page)).toHaveText("Scene complete");
  await scene(page).getByLabel(words("experiment")).selectOption({ index: 1 });
  await action(page, "scene", words("record")).click();
  await expect(scene(page).locator("[data-mission-recorded]")).toHaveCount(1);
  await action(page, "scene", launchText("en")("back")).click();
  await openHistory(page, "assembly");
  await expect(total(page, "launches")).toHaveText("1");
  await expect(science).toHaveText(measured!);
  const record = timeline(page).locator("[data-mission-revision]");
  const revision = await record.getAttribute("data-mission-revision");
  await record.getByRole("button").click();
  await record.getByText(words("experimentData"), { exact: true }).click();
  await expect(record.locator("pre")).toContainText('"state": "COMPLETED"');
  const savedResult = await record.locator("pre").textContent();

  await timeline(page).getByLabel(words("serviceMethod")).selectOption("inspection");
  await timeline(page).getByLabel(words("memo")).fill("Checked the display");
  await timeline(page).getByRole("button", { name: words("save"), exact: true }).click();
  await expect(timeline(page).locator("[data-service-kind=inspection]")).toHaveAttribute("data-service-after", revision!);
  await timeline(page).getByLabel(words("serviceMethod")).selectOption("replacement");
  await timeline(page).getByLabel(words("relatedPart")).selectOption("body");
  await timeline(page).getByRole("button", { name: words("save"), exact: true }).click();
  await expect(timeline(page).locator("[data-service-kind=replacement]")).toHaveAttribute("data-service-after", String(Number(revision) + 1));
  await expect(record).toHaveAttribute("data-mission-revision", revision!);
  await expect(record.locator("pre")).toHaveText(savedResult!);
  await action(page, "assembly", "Undo").click();
  await expect(timeline(page).locator("[data-history-revision]")).toHaveAttribute("data-history-revision", String(Number(revision) + 2));
  await action(page, "assembly", "Redo").click();
  await record.getByRole("button", { name: words("restore"), exact: true }).click();
  await expect(timeline(page).locator("[data-history-revision]")).toHaveAttribute("data-history-revision", String(Number(revision) + 4));
  await expect(record).toHaveAttribute("data-mission-revision", revision!);

  const primaryId = await timeline(page).locator("[data-history-vehicle]").getAttribute("data-history-vehicle");
  await editor(page).locator("summary").getByText("Open rockets", { exact: true }).click();
  await action(page, "assembly", "Duplicate rocket").click();
  await expect(timeline(page).locator("[data-history-vehicle]")).not.toHaveAttribute("data-history-vehicle", primaryId!);
  await expect(total(page, "missions")).toHaveText("0");
  await timeline(page).getByLabel(words("chooseVehicle")).selectOption(primaryId!);
  await expect(total(page, "missions")).toHaveText("1");
});

test("keeps formal missions after the rolling archive expires and reports a full 16-record history", async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null }); });
  await page.goto("/Rocket-Laboratory/launch-check.html");
  await openHistory(page, "scene");
  let first: string | null = null;
  for (let i = 0; i < 17; i++) {
    await prepare(page);
    await action(page, "scene", "Cancel scene").click();
    await action(page, "scene", words("record")).click();
    if (i === 0) first = await scene(page).locator("[data-mission-recorded]").getAttribute("data-mission-recorded");
  }
  await expect(scene(page).getByRole("alert")).toHaveText(words("limit"));
  await expect(total(page, "missions")).toHaveText("16");
  await expect(total(page, "launches")).toHaveText("0");
  await expect(scene(page).locator("[data-archived-scene]")).toHaveCount(2);
  const oldest = timeline(page).locator(`[data-mission-id="${first}"]`);
  await oldest.getByRole("button").click();
  await expect(oldest.getByText(words("noExperiment"))).toBeVisible();
  await oldest.getByText(words("exterior"), { exact: true }).click();
  await expect(oldest.locator("pre")).toContainText('"designId": "sample-single"');
});

test("uses the keyboard and preserves mission IDs in all five languages at 360px without Canvas", async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => { Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null }); });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/launch-check.html");
  await scene(page).getByLabel("Scene script").selectOption("splash");
  await prepare(page);
  await action(page, "scene", "Start recovery scene").click();
  await page.clock.runFor(9300);
  await action(page, "scene", words("record")).focus();
  await page.keyboard.press("Enter");
  await openHistory(page, "scene");
  const row = timeline(page).locator("[data-mission-id]");
  const id = await row.getAttribute("data-mission-id");
  await expect(total(page, "recoveries")).toHaveText("1");
  await expect(total(page, "launches")).toHaveText("0");
  let previous: (typeof locales)[number] = "en";
  for (const locale of locales) {
    await scene(page).getByLabel(uiText(previous)("language")).selectOption(locale);
    await scene(page).getByRole("combobox", { name: uiText(locale)("theme") }).selectOption("light");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    await scene(page).getByRole("combobox", { name: uiText(locale)("theme") }).selectOption("dark");
    const history = page.getByRole("region", { name: vehicleHistoryText(locale)("history") });
    await expect(history.locator("[data-mission-id]")).toHaveAttribute("data-mission-id", id!);
    previous = locale;
  }
});
