import { expect, test } from "@playwright/test";
import { productText } from "@rocket-laboratory/i18n/product";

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
