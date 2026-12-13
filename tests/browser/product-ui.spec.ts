import { expect, test } from "@playwright/test";
import { productText } from "@rocket-laboratory/i18n/product";
import { replayText } from "@rocket-laboratory/i18n/replay";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { launchText } from "@rocket-laboratory/i18n/launch";
import { spaceportText } from "@rocket-laboratory/i18n/spaceport";
import { vehicleHistoryText } from "@rocket-laboratory/i18n/vehicle-history";
import { projectText } from "@rocket-laboratory/i18n/project";

const text = productText("en");
test.use({ locale: "en-US" });

test("navigates all approved workspaces on the static subpath", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/Rocket-Laboratory/");
  const navigation = page.getByRole("navigation", { name: text("mobileNav") });
  await navigation.getByRole("button", { name: text("more") }).click();
  const menu = page.getByRole("dialog", { name: text("more") });
  await expect(menu.getByRole("link")).toHaveCount(20);
  for (const name of ["cameras", "analysis", "projects", "settings"] as const) {
    await menu.getByRole("link", { name: text(name), exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-product-screen", name);
    await expect(page.locator("main:not([hidden])").getByRole("heading", { name: text(name), exact: true })).toBeVisible();
    await navigation.getByRole("button", { name: text("more") }).click();
  }
  await page.keyboard.press("Escape");
  await expect(navigation.getByRole("button", { name: text("more") })).toBeFocused();
});

test("keeps an edited rocket while switching theme and opening its mobile inspector", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/vehicle-check.html#screen=vehicle");
  const stage = page.getByRole("button", { name: "Add stage", exact: true });
  await stage.click();
  const inspect = page.getByRole("button", { name: text("partsSheet"), exact: true });
  await inspect.click();
  const dialog = page.getByRole("dialog", { name: text("partsSheet") });
  await expect(dialog.locator("[data-part-id]")).not.toHaveCount(0);
  const count = await dialog.locator("[data-part-id]").count();
  await page.keyboard.press("Escape");
  await expect(inspect).toBeFocused();
  await page.getByRole("button", { name: text("themeToggle"), exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-product-theme", "light");
  await expect(page.locator(".vehicle-review")).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".site-tools")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await inspect.click();
  await expect(dialog.locator("[data-part-id]")).toHaveCount(count);
  await page.keyboard.press("Escape");
  for (const width of [360, 390, 640, 720, 1024, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

async function startsAboveWorkbar(locator: import("@playwright/test").Locator, bar: import("@playwright/test").Locator) {
  await expect(locator).toBeVisible();
  const rect = await locator.boundingBox();
  const workbar = await bar.boundingBox();
  expect(rect).not.toBeNull();
  expect(rect!.y).toBeGreaterThanOrEqual(0);
  expect(rect!.y + rect!.height, locator.toString()).toBeLessThanOrEqual(workbar!.y);
}

test("exposes replay and real export controls on the first mobile screen", async ({ page }) => {
  const replay = replayText("en");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/render-check.html#screen=experiment");
  await page.getByRole("button", { name: uiText("en")("run"), exact: true }).click();
  await expect(page.locator(".experiment-panel [role=status]")).toContainText(/complete/i);
  await page.evaluate(() => { location.hash = "screen=replay"; });
  const player = page.locator(".replay-player");
  await expect(player).toHaveAttribute("data-replay-layout", "replay");
  const bar = player.locator(".product-workbar");
  const preview = player.locator(".replay-view canvas:visible");
  for (const control of [
    page.getByLabel(text("recordSelect"), { exact: true }), preview,
    player.getByRole("button", { name: replay("play"), exact: true }),
    player.getByRole("button", { name: replay("pause"), exact: true }),
    player.getByRole("button", { name: replay("stop"), exact: true }),
    player.getByRole("slider", { name: new RegExp(replay("seek")) }),
  ]) await startsAboveWorkbar(control, bar);
  await player.getByRole("button", { name: replay("play"), exact: true }).click();
  await player.getByRole("button", { name: replay("pause"), exact: true }).click();
  await expect(player).toHaveAttribute("data-replay-state", "paused");
  await player.getByRole("slider").press("ArrowRight");
  const position = await player.getAttribute("data-replay-at");
  await bar.getByRole("link", { name: text("exportAction") }).click();
  await expect(player).toHaveAttribute("data-replay-layout", "export");
  await expect(player).toHaveAttribute("data-replay-at", position!);
  const exportBar = player.locator(".product-workbar");
  for (const control of [page.getByLabel(text("exportTarget"), { exact: true }), preview, player.locator(".replay-format-grid")])
    await startsAboveWorkbar(control, exportBar);
  await expect(player.locator("[data-export-format]")).toHaveCount(6);
  const settings = exportBar.getByRole("button", { name: text("exportSettings") });
  await settings.click();
  await expect(page.getByRole("dialog", { name: text("exportSettings") })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(settings).toBeFocused();
  for (const extension of ["png", "csv"]) {
    const download = page.waitForEvent("download");
    await player.locator(`[data-export-format="${extension}"]`).click();
    await exportBar.getByRole("button", { name: text("exportAction") }).click();
    expect((await download).suggestedFilename()).toMatch(new RegExp(`\\.${extension}$`));
  }
});

test("releases the closed experiment canvas on replay and restores the last observation", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/render-check.html#screen=experiment");
  await page.getByRole("button", { name: uiText("en")("run"), exact: true }).click();
  const result = page.locator(".experiment-panel [role=status]");
  await expect(result).toContainText(/complete/i);
  const screen = (name: string) => page.evaluate(value => { location.hash = "screen=" + value; }, name);
  await screen("replay");
  const details = page.locator(".record-experiment");
  const canvas = details.locator(".camera-workspace canvas");
  await expect(page.locator(".replay-player .replay-view canvas")).toBeVisible();
  await expect(canvas).toHaveCount(0);
  await details.locator(":scope > summary").click();
  await expect(result).toContainText(/complete/i);
  await expect.poll(() => canvas.evaluate(element => (element as HTMLCanvasElement).width)).toBeGreaterThan(0);
  const opened = await canvas.elementHandle();
  await details.locator(":scope > summary").click();
  await expect(canvas).toHaveCount(0);
  await expect.poll(() => opened!.evaluate(element => (element as HTMLCanvasElement).width)).toBe(0);
  await opened!.dispose();
  await screen("export");
  await expect(canvas).toHaveCount(0);
  await screen("experiment");
  await expect(result).toContainText(/complete/i);
  await expect(page.locator(".camera-workspace canvas")).toBeVisible();
});

test("shares one vehicle between the two desktop inspection views and releases the second view", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/vehicle-check.html#screen=section");
  const pair = page.locator("[data-matched-views]");
  const explosion = pair.locator(".exploded-view canvas");
  await expect(pair.locator('canvas:visible')).toHaveCount(2);
  await expect.poll(() => explosion.evaluate(canvas => (canvas as HTMLCanvasElement).width)).toBeGreaterThan(0);
  const removed = await explosion.elementHandle();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(pair).toHaveCount(0);
  await expect.poll(() => removed!.evaluate(canvas => (canvas as HTMLCanvasElement).width)).toBe(0);
  await expect(page.locator(".vehicle-view-pair canvas:visible")).toHaveCount(1);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(pair.locator("canvas:visible")).toHaveCount(2);
  await page.locator(".vehicle-review summary").getByText(uiText("en")("display"), { exact: true }).click();
  await page.locator(".vehicle-review").getByRole("combobox", { name: uiText("en")("quality"), exact: true }).selectOption("low");
  await expect(pair).toHaveCount(0);
  await expect(page.locator(".vehicle-view-pair canvas:visible")).toHaveCount(1);
});

test("opens a recorded mission from the product history table and keeps its saved revision", async ({ page }) => {
  const history = vehicleHistoryText("en");
  const launch = launchText("en");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await page.goto("/vehicle-check.html#screen=history");
  const pane = page.locator(".product-history");
  await expect(pane.getByText(text("noMissions"))).toBeVisible();
  await expect(pane.getByRole("table")).toHaveCount(0);
  await page.evaluate(() => { location.hash = ""; });
  await page.getByRole("button", { name: launch("open"), exact: true }).click();
  const scene = page.locator(".launch-review");
  await scene.getByRole("button", { name: launch("prepare"), exact: true }).click();
  await scene.getByRole("button", { name: launch("start"), exact: true }).click();
  await page.clock.runFor(8500);
  await scene.getByRole("button", { name: history("record"), exact: true }).click();
  await scene.getByRole("button", { name: launch("back"), exact: true }).click();
  await page.evaluate(() => { location.hash = "screen=history"; });
  const row = pane.getByRole("table").locator("[data-mission-id]");
  await expect(row).toHaveCount(1);
  const revision = await row.getAttribute("data-mission-revision");
  const entry = row.getByRole("button");
  await entry.click();
  const details = page.getByRole("dialog", { name: text("missionDetail"), exact: true });
  await details.getByText(text("shapePreview"), { exact: true }).click();
  await expect(details.locator(".project-preview canvas")).toBeVisible();
  await details.getByText(replayText("en")("replay"), { exact: true }).click();
  await expect(details.locator(".replay-player")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(entry).toBeFocused();
  await expect(row).toHaveAttribute("data-mission-revision", revision!);
  await pane.getByText(text("recordService"), { exact: true }).click();
  await pane.getByLabel(history("memo")).fill("Checked the display");
  await pane.getByRole("button", { name: history("save"), exact: true }).click();
  await expect(pane.locator('[data-service-kind="inspection"]')).toHaveAttribute("data-service-after", revision!);
});

test("keeps mission controls above the mobile work bar and preserves the running scene in its sheet", async ({ page }) => {
  const launch = launchText("en"), port = spaceportText("en");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  for (const screen of ["control", "cameras", "space", "recovery"] as const) {
    await page.goto(`/launch-check.html?review=${screen}#screen=${screen}`);
    const mission = page.locator("[data-product-mission]");
    const panel = mission.locator(".viewport-panel");
    await expect(panel).toBeVisible();
    expect((await panel.boundingBox())?.y).toBeLessThan(295);
    const canvas = panel.locator("canvas").first();
    await expect(canvas).toBeInViewport();
    const hold = mission.getByRole("button", { name: port("hold"), exact: true });
    const stop = mission.getByRole("button", { name: launch("stop"), exact: true });
    await expect(hold).toBeDisabled();
    const workBar = mission.locator(".product-workbar");
    const transport = await mission.locator(".mission-transport").boundingBox();
    expect(transport!.y + transport!.height).toBeLessThanOrEqual((await workBar.boundingBox())!.y);
    await workBar.getByRole("button", { name: launch("prepare") }).click();
    await mission.getByRole("button", { name: launch(screen === "recovery" ? "recoveryStart" : "start"), exact: true }).click();
    await hold.click();
    const recordedTime = await mission.locator("[data-mission-time]").textContent();
    const details = workBar.locator(".product-inspector-trigger");
    await details.click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    await expect(sheet.locator("[data-launch-event]").first()).toBeVisible();
    await page.clock.runFor(200);
    await expect(mission.locator("[data-mission-time]")).toHaveText(recordedTime!);
    await page.keyboard.press("Escape");
    await expect(details).toBeFocused();
    await stop.click();
    await expect(mission.locator("[data-launch-phase]")).toHaveAttribute("data-launch-phase", "stopped");
  }
});

test("shows the assembly drawing and edits rotation without covering the view tools", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/vehicle-check.html#screen=vehicle");
  const panel = page.locator(".vehicle-review .viewport-panel");
  await expect(panel.locator("canvas")).toBeInViewport();
  expect((await panel.boundingBox())?.y).toBeLessThan(285);
  const viewTools = panel.getByRole("group", { name: uiText("en")("viewTools") });
  await viewTools.getByRole("button", { name: uiText("en")("front"), exact: true }).click();
  await expect(viewTools.getByRole("button", { name: uiText("en")("front"), exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: text("rotateTool"), exact: true }).click();
  const sheet = page.getByRole("dialog", { name: text("partsSheet") });
  await expect(sheet.locator("form.shape-editor")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: text("rotateTool"), exact: true })).toBeFocused();
});

test("lists actual saved projects with a selectable card and working backup", async ({ page }) => {
  const words = projectText("en");
  await page.goto("/index.html#screen=projects");
  const board = page.locator(".project-board");
  await expect(board.locator(".project-preview-card")).toHaveCount(0);
  await board.getByRole("button", { name: words("new"), exact: true }).click();
  const create = board.getByRole("dialog", { name: words("new") });
  await create.getByRole("textbox", { name: words("name") }).fill("M1 workspace check");
  await create.getByRole("button", { name: words("new"), exact: true }).click();
  await expect(board.locator("[data-project-entry]")).toHaveCount(1);
  const card = board.locator(".project-preview-card");
  await expect(card.getByRole("button", { name: /M1 workspace check/ })).toHaveAttribute("aria-pressed", "true");
  await expect(card.locator("[data-preview]")).toHaveAttribute("data-preview", "unavailable");
  const downloaded = page.waitForEvent("download");
  await board.getByRole("button", { name: words("backup"), exact: true }).click();
  expect((await downloaded).suggestedFilename()).toBe("M1 workspace check.rlproject");
  await board.getByRole("searchbox", { name: words("search") }).fill("missing item");
  await expect(board.getByText(words("noRows"))).toBeVisible();
});
