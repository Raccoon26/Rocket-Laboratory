import { expect, test } from "@playwright/test";
import { productText } from "@rocket-laboratory/i18n/product";
import { replayText } from "@rocket-laboratory/i18n/replay";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { launchText } from "@rocket-laboratory/i18n/launch";
import { spaceportText } from "@rocket-laboratory/i18n/spaceport";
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

test("makes the real record available at the top of replay and export", async ({ page }) => {
  const replay = replayText("en");
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/render-check.html#screen=replay");
  await page.getByRole("button", { name: uiText("en")("run"), exact: true }).click();
  const player = page.locator(".replay-player");
  await expect(player).toHaveAttribute("data-replay-layout", "replay");
  const timeline = player.getByRole("slider", { name: new RegExp(replay("seek")) });
  await expect(timeline).toBeInViewport();
  await timeline.press("ArrowRight");
  const position = await player.getAttribute("data-replay-at");
  await page.evaluate(() => { location.hash = "screen=export"; });
  await expect(player).toHaveAttribute("data-replay-layout", "export");
  await expect(player).toHaveAttribute("data-replay-at", position!);
  await page.setViewportSize({ width: 390, height: 844 });
  const capture = player.getByRole("button", { name: replay("capture"), exact: true });
  await capture.click();
  await expect(page.getByRole("dialog", { name: replay("capture") })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(capture).toBeFocused();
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
