import { expect, test } from "@playwright/test";
import { libraryText } from "@rocket-laboratory/i18n/science-library";
import { locales } from "@rocket-laboratory/i18n/locale";
import { uiText } from "@rocket-laboratory/i18n/ui";

test.use({ locale: "en-US" });

test("audits all library entries and their local destinations without running a model", async ({ page, baseURL }) => {
  test.setTimeout(30_000);
  const outside: string[] = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.origin !== baseURL || /\.worker-|\.wasm$|webgpu|render-3d/.test(url.pathname)) outside.push(url.pathname);
  });
  await page.goto("/Rocket-Laboratory/science-library.html");
  const candidates = page.locator('[data-science-status="UNVERIFIED"]');
  const models = page.locator('[data-science-status="LIMITED"]');
  await expect(candidates).toHaveCount(26);
  await expect(models).toHaveCount(7);
  await page.locator(".science-entry details").evaluateAll(items => {
    for (const item of items) (item as HTMLDetailsElement).open = true;
  });
  for (const candidate of await candidates.all()) {
    await expect(candidate.getByText(libraryText("en")("libraryUnavailable"), { exact: true })).toBeVisible();
    await expect(candidate.getByRole("link")).toHaveCount(0);
  }
  const expectedDestinations = new Map([
    ["education.particle", ["constant-force", "linear-damping"]],
    ["education.free-rotor", ["free-rotor"]],
    ["education.two-body-gravity", ["gravity-pair"]],
    ["education.kepler-orbit", ["circular-orbit", "elliptic-orbit"]],
    ["environment.ussa1976-lower", ["geometric-atmosphere", "geopotential-atmosphere"]],
    ["environment.earth-shape", ["wgs84", "sphere"]],
    ["environment.nominal-earth-spin", ["earth-spin"]],
  ]);
  for (const [model, profiles] of expectedDestinations) {
    const entry = models.and(page.locator(`[data-science-model="${model}"]`));
    const science = model.startsWith("education.");
    await expect(entry.locator("p").first()).toContainText("v1");
    await expect(entry.locator(".science-equation code")).not.toBeEmpty();
    await expect(entry.locator('a[href^="https://"][rel="noreferrer"]')).toHaveCount(1);
    const destinations = await entry.locator('a[href^="./"]').evaluateAll(anchors => anchors.map(anchor => anchor.getAttribute("href")));
    expect(destinations).toEqual(profiles.map(profile => science ?
      "./render-check.html#experiment=" + profile : "./input-check.html#profile=" + profile));
  }
  let previous: typeof locales[number] = "en";
  for (const locale of locales) {
    await page.getByLabel(uiText(previous)("language")).selectOption(locale);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(candidates.last().getByText(libraryText(locale)("libraryUnavailable"), { exact: true })).toBeVisible();
    await expect(models.last().getByText(libraryText(locale)("libraryEvidence"), { exact: true })).toBeVisible();
    previous = locale;
  }
  expect(outside).toEqual([]);
});
