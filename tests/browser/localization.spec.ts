import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { locales } from "@rocket-laboratory/i18n/locale";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { inputText } from "@rocket-laboratory/i18n/inputs";
import { experimentText } from "@rocket-laboratory/i18n/experiments";
import { productText } from "@rocket-laboratory/i18n/product";

const preference = "rocket-laboratory.locale";

async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  const controls = await page.locator("button:visible, select:visible").evaluateAll(elements =>
    elements.map(element => ({ width: element.getBoundingClientRect().width, right: element.getBoundingClientRect().right })));
  expect(controls.every(control => control.width > 0 && control.right <= 360)).toBe(true);
  const clipped = await page.locator("select:visible").evaluateAll(selects => {
    const context = document.createElement("canvas").getContext("2d")!;
    return (selects as HTMLSelectElement[]).flatMap(select => {
      const style = getComputedStyle(select);
      const option = select.selectedOptions[0]?.text ?? "";
      context.font = style.fontSize + " " + style.fontFamily;
      const available = select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 20;
      return context.measureText(option).width > available + 1 ? [option] : [];
    });
  });
  expect(clipped).toEqual([]);
}

for (const locale of locales) {
  test("localizes the five pages and their accessible labels in " + locale, async ({ page }) => {
    const text = uiText(locale);
    const input = inputText(locale);
    const product = productText(locale);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.addInitScript(initial => {
      if (!localStorage.getItem(initial.key)) localStorage.setItem(initial.key, initial.locale);
    }, { key: preference, locale });
    await page.goto("/Rocket-Laboratory/");
    await expect(page.getByRole("combobox", { name: text("language") })).toHaveValue(locale);
    await expect(page.getByRole("navigation", { name: text("navigation") })).toBeVisible();
    await fits(page);
    for (const entry of ["cpuTitle", "gpuTitle"] as const) {
      await page.getByRole("link", { name: text(entry) }).click();
      await expect(page.getByRole("heading", { name: text(entry) })).toBeVisible();
      await expect(page.getByRole("combobox", { name: text("language") })).toHaveValue(locale);
      await expect(page).toHaveTitle(text(entry) + " · Rocket Laboratory");
      await fits(page);
      await page.getByRole("link", { name: "Rocket Laboratory" }).click();
    }
    await page.getByRole("navigation", { name: product("mobileNav") }).getByRole("button", { name: product("more") }).click();
    await page.getByRole("dialog", { name: product("more") }).getByRole("link", { name: product("physics"), exact: true }).click();
    await expect(page.getByRole("textbox", { name: input.name("mass"), exact: true })).toBeVisible();
    await expect(page.getByText(input.definition("mass")!, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: input.word("environment"), exact: true }).click();
    await expect(page.getByRole("textbox", { name: input.name("geometric-altitude"), exact: true })).toBeVisible();
    await page.getByRole("combobox", { name: input.word("model") }).selectOption("geopotential-atmosphere");
    await expect(page.getByRole("textbox", { name: input.name("geopotential-altitude"), exact: true })).toBeVisible();
    await expect(page.getByText(input.scope("geopotential-atmosphere"), { exact: true })).toBeVisible();
    await page.getByRole("textbox", { name: input.name("geopotential-altitude"), exact: true }).fill("abc");
    await page.getByRole("button", { name: input.word("validate"), exact: true }).click();
    await expect(page.getByRole("alert")).toContainText(input.issue("syntax"));
    await fits(page);
    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("link", { name: "Rocket Laboratory" }).click();

    await page.getByRole("navigation", { name: text("navigation") }).getByRole("link", { name: product("experiment"), exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    const camera = page.getByRole("group", { name: text("viewTools") });
    const front = camera.getByRole("button", { name: text("front"), exact: true });
    await expect(front).toBeEnabled();
    await front.click();
    await expect(front).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("region", { name: text("viewport") })).toBeVisible();
    await page.getByRole("button", { name: text("run"), exact: true }).click();
    await expect(page.getByRole("status")).toHaveText(text("completed", { name: experimentText(locale, "constant-force") }));
    await page.getByRole("button", { name: text("resultsSettings"), exact: true }).click();
    await expect(page.getByRole("region", { name: text("result") })).toContainText(text("speed"));
    await page.getByText(text("details"), { exact: true }).click();
    await expect(page.getByText("0.75 s", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await fits(page);
  });
}

test("changing the language keeps edited and approved inputs and the exact result", async ({ page }) => {
  const en = inputText("en");
  const zh = inputText("zh-Hant");
  const ja = inputText("ja");
  await page.goto("/input-check.html");
  await page.getByRole("textbox", { name: en.name("mass"), exact: true }).fill("2.5");
  await page.getByRole("combobox", { name: en.ui("language") }).selectOption("zh-Hant");
  await expect(page.getByRole("textbox", { name: zh.name("mass"), exact: true })).toHaveValue("2.5");
  await page.getByRole("button", { name: zh.word("validate"), exact: true }).click();
  await expect(page.getByRole("status")).toHaveText(zh.word("approved"));
  await page.getByRole("button", { name: zh.ui("run"), exact: true }).click();
  await expect(page.getByRole("heading", { name: zh.ui("result"), exact: true })).toBeVisible();
  const exact = await page.locator(".results > dl dd").allTextContents();
  await page.getByRole("combobox", { name: zh.ui("language") }).selectOption("ja");
  await expect(page.getByRole("heading", { name: ja.ui("result"), exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: ja.ui("run"), exact: true })).toBeEnabled();
  expect(await page.locator(".results > dl dd").allTextContents()).toEqual(exact);
  await page.getByText(ja.word("next"), { exact: true }).click();
  await expect(page.getByText("2.5 kg", { exact: true })).toBeVisible();
  await page.goto("/render-check.html");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.getByRole("combobox", { name: ja.ui("language") })).toHaveValue("ja");
});
