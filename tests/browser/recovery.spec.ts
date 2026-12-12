import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { launchText } from "@rocket-laboratory/i18n/launch";
import { locales } from "@rocket-laboratory/i18n/locale";
import { spaceportText } from "@rocket-laboratory/i18n/spaceport";
import { uiText } from "@rocket-laboratory/i18n/ui";

test.use({ locale: "en-US" });
const words = launchText("en");
const spaceport = spaceportText("en");
const mission = (page: Page) => page.locator(".launch-review");
const edit = (page: Page) => page.locator(".spaceport-review");
const phase = (page: Page) => mission(page).locator("[data-launch-phase]");
const event = (page: Page, kind: string) => mission(page).locator(`[data-launch-event="${kind}"]`);
const button = (page: Page, name: string) => mission(page).getByRole("button", { name, exact: true });
const canvas = (page: Page) => mission(page).locator("canvas");

async function addFacility(page: Page, kind: string) {
  await button(page, spaceport("designer")).click();
  await edit(page).getByLabel(spaceport("type"), { exact: true }).selectOption(kind);
  await edit(page).getByRole("button", { name: spaceport("add"), exact: true }).click();
  await edit(page).getByRole("button", { name: spaceport("controlRoom"), exact: true }).click();
  await expect(mission(page).getByRole("heading", { level: 1 })).toBeFocused();
}

async function start(page: Page) {
  await button(page, words("prepare")).focus();
  await page.keyboard.press("Enter");
  await expect(button(page, words("recoveryStart"))).toBeFocused();
  await page.keyboard.press("Enter");
}

test("uses the captured recovery vessel while the new layout is edited and draws transport locally", async ({ page, context, baseURL }) => {
  await page.clock.install();
  const requests: string[] = [];
  context.on("request", request => {
    if (new URL(request.url()).origin !== baseURL || /\.worker|\.wasm|webgpu|render-3d|three\./i.test(request.url())) requests.push(request.url());
  });
  await page.goto("/Rocket-Laboratory/launch-check.html");
  await addFacility(page, "recoveryShip");
  await mission(page).getByLabel(words("scenario")).selectOption("transport");
  await mission(page).getByLabel(words("example")).selectOption("catalog");
  await start(page);
  await page.clock.runFor(3700);
  const target = mission(page).locator("[data-recovery-target]");
  const id = await target.getAttribute("data-recovery-target");
  await expect(event(page, "recovery-secured")).toHaveAttribute("data-facility-ref", id!);
  await expect(event(page, "recovery-secured")).toHaveAttribute("data-part-ref", "recovery-hook");
  await button(page, spaceport("designer")).click();
  await edit(page).getByLabel("Time of day", { exact: true }).selectOption("night");
  await edit(page).getByRole("button", { name: spaceport("controlRoom"), exact: true }).click();
  await expect(phase(page)).toHaveAttribute("data-held", "true");
  await expect(mission(page).locator("[data-launch-site-revision]")).toHaveAttribute("data-launch-site-revision", "2");
  await expect(mission(page).getByLabel("View from")).toBeEnabled();
  const image = () => canvas(page).evaluate((element: HTMLCanvasElement) => element.toDataURL());
  // A restored context can enable the controls before the first frame has been drawn.
  await expect.poll(image).not.toBe("data:,");
  const before = await image();
  await button(page, spaceport("resume")).click();
  await page.clock.runFor(4900);
  await expect(phase(page)).toHaveText(words("completed"));
  await expect(event(page, "recovery-transport")).toHaveAttribute("data-facility-ref", id!);
  await expect.poll(async () => {
    const frame = await image();
    return frame !== "data:," && frame !== before;
  }).toBe(true);
  expect(requests).toEqual([]);
});

test("reports missing facilities and scripted failure, freezes display loss and allows a fresh session", async ({ page }) => {
  await page.clock.install();
  await page.goto("/launch-check.html");
  await mission(page).getByLabel(words("scenario")).selectOption("recovery-failed");
  await button(page, words("prepare")).click();
  await expect(mission(page).getByRole("alert")).toContainText(spaceport("landing"));
  await expect(event(page, "preparing")).toHaveCount(0);
  await addFacility(page, "landing");
  await start(page);
  await button(page, words("cancel")).click();
  await expect(phase(page)).toHaveText(words("canceled"));
  await button(page, words("restart")).click();
  await page.clock.runFor(7200);
  await expect(phase(page)).toHaveText(words("failed"));
  await expect(mission(page).getByText(words("recoveryFailureReason"))).toBeVisible();
  await expect(event(page, "recovery-contact")).toHaveCount(0);
  const original = await event(page, "preparing").getAttribute("data-event-id");
  await mission(page).getByLabel(words("scenario")).selectOption("land");
  await button(page, words("restart")).click();
  await page.clock.runFor(4600);
  await canvas(page).dispatchEvent("contextlost");
  await expect(phase(page)).toHaveText(words("displayError"));
  await expect(event(page, "preparing")).not.toHaveAttribute("data-event-id", original!);
  expect(await canvas(page).evaluate((element: HTMLCanvasElement) => element.width * element.height)).toBe(0);
  await button(page, words("restart")).click();
  await page.clock.runFor(9000);
  await expect(event(page, "recovery-contact")).toBeVisible();
  await expect(phase(page)).toHaveText(words("completed"));
});

test("retains the recovery timeline with keyboard, tab suspension and five languages at 360px without Canvas", async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => { Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null }); });
  await page.goto("/launch-check.html");
  await expect(mission(page).getByText(words("unavailable"))).toBeVisible();
  await mission(page).getByText("Display settings", { exact: true }).click();
  await expect(mission(page).getByLabel(words("effects"))).toHaveValue("reduced");
  await mission(page).getByLabel(words("effects")).selectOption("off");
  await mission(page).getByLabel(words("scenario")).selectOption("parachute-return");
  await start(page);
  await page.clock.runFor(5600);
  await expect(event(page, "recovery-equipment")).toBeVisible();
  const id = await event(page, "recovery-equipment").getAttribute("data-event-id");
  await button(page, spaceport("hold")).click();
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  });
  await page.clock.runFor(10000);
  await expect(event(page, "recovery-contact")).toHaveCount(0);
  let previous: (typeof locales)[number] = "en";
  for (const locale of locales) {
    await mission(page).getByLabel(uiText(previous)("language")).selectOption(locale);
    await mission(page).getByRole("combobox", { name: uiText(locale)("theme") }).selectOption("light");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    await mission(page).getByRole("combobox", { name: uiText(locale)("theme") }).selectOption("dark");
    await expect(event(page, "recovery-equipment")).toContainText(launchText(locale)("recovery-equipment"));
    await expect(event(page, "recovery-equipment")).toHaveAttribute("data-event-id", id!);
    await expect(phase(page)).toHaveAttribute("data-held", "true");
    previous = locale;
  }
  await button(page, spaceportText(previous)("resume")).click();
  await page.clock.runFor(3700);
  await expect(phase(page)).toHaveText(launchText(previous)("completed"));
});
