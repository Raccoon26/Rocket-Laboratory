import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { analysisText } from "@rocket-laboratory/i18n/analysis";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { locales } from "@rocket-laboratory/i18n/locale";
import { vehicleHistoryText } from "@rocket-laboratory/i18n/vehicle-history";

test.use({ locale: "en-US" });
const words = analysisText("en");
const ui = uiText("en");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const panel = (page: Page) => page.getByRole("region", { name: words("title"), exact: true });
async function open(page: Page) {
  await page.locator("summary").getByText(words("title"), { exact: true }).click();
  await expect(panel(page)).toBeVisible();
}
async function run(page: Page, fixture: string) {
  await page.getByLabel(ui("examples")).selectOption(fixture);
  await button(page, ui("run")).click();
  await expect(button(page, ui("run"))).toBeEnabled();
}
test("reads original Worker output, converts units and compares the same input with capture off", async ({ page, context, baseURL }) => {
  const unwanted: string[] = [];
  context.on("request", request => {
    const url = new URL(request.url());
    if (url.origin !== baseURL || /webgpu|three\.js|render-3d/i.test(url.pathname)) unwanted.push(request.url());
  });
  await page.addInitScript(() => {
    const native = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message: { body?: { kind?: string } }, ...args: unknown[]) {
      if (message.body?.kind === "run") {
        document.body.dataset.analysisRunCount = String(Number(document.body.dataset.analysisRunCount ?? 0) + 1);
        this.addEventListener("message", event => {
          if (event.data.body?.kind !== "report") return;
          document.body.dataset.analysisResult = JSON.stringify(event.data.body.result, (key, value: unknown) =>
            key === "runId" || key === "workMs" ? undefined : value);
        });
      }
      Reflect.apply(native, this, [message, ...args]);
    };
  });
  await page.goto("/Rocket-Laboratory/render-check.html");
  await open(page);
  await run(page, "constant-force");
  await expect(page.locator("body")).toHaveAttribute("data-analysis-result", /COMPLETED/);
  const result = await page.locator("body").getAttribute("data-analysis-result");
  const first = await panel(page).getByRole("combobox", { name: words("run"), exact: true }).inputValue();
  const rows = panel(page).locator("[data-analysis-sample]");
  await expect.poll(() => rows.count()).toBeGreaterThan(1);
  await expect(rows.last()).toHaveAttribute("data-analysis-sample", "75");
  await expect(panel(page).getByText(words("gap"), { exact: false }).first()).toBeVisible();
  await panel(page).getByRole("combobox", { name: words("unit"), exact: true }).selectOption("km/h");
  await expect(panel(page).getByRole("columnheader", { name: /km\/h/ })).toBeVisible();
  await rows.last().getByRole("button").click();
  await expect(panel(page).locator("[data-inspected-sample]")).toHaveText(/0\.75 s/);
  await page.getByRole("checkbox", { name: words("collect") }).uncheck();
  await page.evaluate(() => { delete document.body.dataset.analysisResult; });
  await run(page, "constant-force");
  await expect(page.locator("body")).toHaveAttribute("data-analysis-result", result!);
  await expect(panel(page).getByText(words("lastOnly"))).toBeVisible();
  await panel(page).getByRole("combobox", { name: words("other"), exact: true }).selectOption(first);
  await expect(panel(page).getByRole("columnheader", { name: words("delta") })).toBeVisible();
  await expect(panel(page).locator("tbody").first().locator("td").nth(3)).toHaveText("0");
  await panel(page).getByRole("combobox", { name: words("metric"), exact: true }).selectOption("angularVelocity");
  await expect(panel(page).getByText(words("missing"), { exact: true }).first()).toBeVisible();
  await expect(page.locator("body")).toHaveAttribute("data-analysis-run-count", "2");
  expect(unwanted).toEqual([]);
});

test("preserves camera controls, releases the graph and separates different models", async ({ page }) => {
  await page.goto("/render-check.html");
  await open(page);
  await run(page, "constant-force");
  const chooser = panel(page).getByRole("combobox", { name: words("run"), exact: true });
  const first = await chooser.inputValue();
  const canvas = panel(page).locator("canvas");
  await expect.poll(() => canvas.evaluate((item: HTMLCanvasElement) => item.width * item.height)).toBeGreaterThan(0);
  const element = await canvas.elementHandle();
  await page.locator("summary").getByText(words("title"), { exact: true }).click();
  await expect(canvas).toHaveCount(0);
  await expect.poll(() => element!.evaluate((item: HTMLCanvasElement) => item.width * item.height)).toBe(0);
  await page.locator("summary").getByText("Cameras", { exact: true }).click();
  await page.getByRole("combobox", { name: "Number of views", exact: true }).selectOption("4");
  await expect(page.locator(".camera-pane")).toHaveCount(4);
  await open(page);
  await run(page, "free-rotor");
  await panel(page).getByRole("combobox", { name: words("other"), exact: true }).selectOption(first);
  await expect(panel(page).getByText(words("differentModel"))).toBeVisible();
  await expect(panel(page).getByRole("columnheader", { name: words("delta") })).toHaveCount(0);
  const search = panel(page).getByRole("searchbox");
  await search.focus();
  await page.keyboard.type("education.free-rotor");
  await expect(search).toBeFocused();
  await expect(chooser.locator("option")).toHaveCount(1);
  await expect(page.locator(".camera-pane")).toHaveCount(4);
});

test("uses tables on Canvas failure at 360px in five languages and leaves fictional history intact", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => { Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null }); });
  await page.goto("/render-check.html");
  await open(page);
  await run(page, "constant-force");
  await expect(panel(page).getByText(words("fallback"))).toBeVisible();
  let previous: (typeof locales)[number] = "en";
  for (const locale of locales) {
    await page.getByLabel(uiText(previous)("language")).selectOption(locale);
    const localized = page.getByRole("region", { name: analysisText(locale)("title"), exact: true });
    await expect(localized.locator("[data-analysis-sample]").last()).toHaveAttribute("data-analysis-sample", "75");
    await page.getByRole("combobox", { name: uiText(locale)("theme") }).selectOption("light");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    previous = locale;
  }
  await page.getByLabel(uiText(previous)("language")).selectOption("en");
  await page.goto("/launch-check.html");
  await button(page, "Prepare scene").click();
  await button(page, "Cancel scene").click();
  const history = vehicleHistoryText("en");
  await button(page, history("record")).click();
  await page.locator("summary").getByText(history("history"), { exact: true }).click();
  const total = page.locator("[data-history-total=missions]");
  await expect(total).toHaveText("1");
  await open(page);
  await panel(page).locator("summary").getByText(words("fiction"), { exact: true }).click();
  await expect(panel(page).locator("[data-analysis-fictional]").last()).toContainText("ms");
  await expect(panel(page).getByRole("table")).toHaveCount(0);
  await expect(total).toHaveText("1");
});
