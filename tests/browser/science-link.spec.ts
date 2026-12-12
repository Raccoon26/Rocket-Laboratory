import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { Terminal } from "@rocket-laboratory/contracts/cpu";
import { experimentCatalog } from "@rocket-laboratory/contracts/experiment-catalog";
import type { ExperimentProfile, Profile } from "@rocket-laboratory/contracts/inputs";
import type { LinkedRun, ScienceLinks } from "@rocket-laboratory/contracts/science-link";
import type { PhysicsProfile } from "@rocket-laboratory/contracts/vehicle";
import { locales } from "@rocket-laboratory/i18n/locale";
import { scienceLinkText } from "@rocket-laboratory/i18n/science-link";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { experimentText } from "@rocket-laboratory/i18n/experiments";

test.use({ locale: "en-US" });

const panel = (page: Page) => page.locator(".science-link-panel");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const mass = (page: Page) => page.locator('[id="value-education.particle.mass"]');
const unit = (page: Page) => page.locator(".science-quantity-grid select").first();
const run = (page: Page) => button(page, "Start experiment");
const records = (page: Page) => page.locator("[data-linked-record]");
const choice = (page: Page) => page.getByLabel("Choose experiment", { exact: true });
const approval = async (page: Page): Promise<PhysicsProfile> =>
  JSON.parse((await page.locator("[data-science-approval]").textContent())!);
const links = async (page: Page): Promise<ScienceLinks> => JSON.parse((await page.locator("[data-science-link]").textContent())!);

async function open(page: Page, base = "/") {
  await page.goto(base + "vehicle-check.html");
  await button(page, "Physics experiments").click();
  await expect(choice(page)).toBeFocused();
}

async function check(page: Page) {
  await button(page, "Check input values").click();
  await expect(panel(page).getByRole("status").first()).toHaveText("Input values checked by the CPU.");
}

async function attach(page: Page) {
  await button(page, "Link experiment").click();
  await expect(run(page)).toBeEnabled();
}

function physical(outcome: Terminal) {
  return JSON.parse(JSON.stringify(outcome, (key, value: unknown) => key === "runId" || key === "workMs" ? undefined : value)) as unknown;
}

test("matches the whole local experiment catalog to the real CPU Worker", async ({ page }) => {
  const runnable = Object.keys(experimentCatalog) as ExperimentProfile[];
  const profiles: Profile[] = [...runnable, "geometric-atmosphere", "geopotential-atmosphere", "wgs84", "sphere", "earth-spin",
    "virtual-vacuum", "virtual-gas"];
  await page.goto("/cpu-check.html");
  const entries = await page.evaluate(async profiles => {
    const cpu = new window.cpuCheck.CpuWorker();
    try {
      await cpu.initialize();
      const result = [];
      for (const profile of profiles) result.push((await cpu.queryInputs({ kind: "catalog", profile })).value);
      return result;
    } finally { cpu.terminate(); }
  }, profiles);
  expect(entries).toHaveLength(13);
  entries.forEach((entry, index) => {
    expect(entry.kind).toBe("catalog");
    if (entry.kind === "catalog") {
      const profile = runnable[index];
      expect(entry.value.executable).toBe(Boolean(profile));
      if (profile) expect(entry.value).toEqual(experimentCatalog[profile]);
    }
  });
});

test("checks manual SI values only on request, runs the same science and preserves the completed record", async ({ page, context, baseURL }) => {
  const requested: string[] = [];
  context.on("request", request => requested.push(request.url()));
  await page.addInitScript(() => {
    const stop = Worker.prototype.terminate;
    Worker.prototype.terminate = function () {
      document.body.dataset.terminated = String(Number(document.body.dataset.terminated ?? 0) + 1);
      stop.call(this);
    };
  });
  await open(page);
  await expect(choice(page).locator("option")).toHaveCount(6);
  await expect(button(page, "Link experiment")).toBeDisabled();
  await expect(panel(page).getByRole("link", { name: "Open environmental checks" })).toHaveAttribute("href", "./input-check.html");
  await mass(page).fill("4e0");
  expect(requested.filter(url => /\.worker|\.wasm/i.test(url))).toEqual([]);
  await check(page);
  const accepted = await approval(page);
  expect(accepted.approved.snapshot.fields[0]).toMatchObject({ unit: "kg", value: 4 });
  await expect(page.locator("body")).toHaveAttribute("data-terminated", "1");
  await unit(page).selectOption("g");
  await expect(mass(page)).toHaveValue("4000");
  expect(await approval(page)).toEqual(accepted);
  await attach(page);
  const initial = await links(page);
  await page.locator(".linked-observation").getByLabel("View from").selectOption("front");
  await button(page, "Zoom in").last().click();
  await run(page).click();
  await expect(records(page)).toHaveCount(1);
  await expect(page.locator("body")).toHaveAttribute("data-terminated", "2");
  const original = (await records(page).textContent())!;
  const record = JSON.parse(original) as LinkedRun;
  expect(record.record.input).toEqual(accepted.approved.snapshot);
  expect(record.record.outcome.state).toBe("COMPLETED");
  await expect(panel(page).getByText("Direction of motion", { exact: true })).toBeVisible();
  await expect(panel(page).getByText("Calculation details", { exact: true })).toBeVisible();
  await button(page, "Add stage").click();
  expect(await links(page)).toEqual(initial);
  await button(page, "Unlink experiment").click();
  expect((await links(page)).current).toBeNull();
  await expect(run(page)).toBeDisabled();
  await button(page, "Undo").click();
  expect((await links(page)).current?.profile).toEqual(accepted);
  expect(await records(page).textContent()).toBe(original);
  await mass(page).fill("1e");
  await button(page, "Check input values").click();
  await expect(mass(page)).toHaveAttribute("aria-invalid", "true");
  await expect(mass(page)).toBeFocused();
  await expect(run(page)).toBeDisabled();
  expect(await approval(page)).toEqual(accepted);
  expect(await records(page).textContent()).toBe(original);
  await button(page, "Restore checked values").click();
  await expect(run(page)).toBeEnabled();
  expect(requested.filter(value => new URL(value).origin !== baseURL || /webgpu|render-3d|three\./i.test(value))).toEqual([]);

  const independentCheck = await context.newPage();
  await independentCheck.goto("/cpu-check.html");
  const independent = await independentCheck.evaluate(async input => {
    const cpu = new window.cpuCheck.CpuWorker();
    try {
      await cpu.initialize();
      return await cpu.run({ fixture: "constant-force", input, method: "fixed", end: 0.75, step: 0.01,
        min: 0, max: 0, absolute: 0, relative: 0, attempts: 1000, rhs: 12000 });
    } finally { cpu.terminate(); }
  }, accepted.approved.snapshot);
  expect(physical(record.record.outcome)).toEqual(physical(independent));
  await independentCheck.close();
});

test("opens from a saved engine lesson in the Pages build and detaches stale lesson attribution", async ({ page }) => {
  await page.goto("/Rocket-Laboratory/vehicle-check.html");
  await page.getByLabel("Assembly example").selectOption("catalog");
  await page.locator('[data-part-id="engine"]').click();
  await button(page, "Engine settings").click();
  await page.getByLabel("Propulsion type").selectOption("solid");
  await button(page, "Apply changes").click();
  await button(page, "Engine settings").click();
  await page.locator("summary").getByText("Explore the science", { exact: true }).click();
  await button(page, scienceLinkText("en")("openRelated", { name: experimentText("en", "constant-force") })).click();
  await expect(choice(page)).toHaveValue("constant-force");
  await check(page);
  await attach(page);
  const attached = (await links(page)).current!;
  expect(attached.origin).toMatchObject({ partId: "engine", lessonId: "solid", lessonVersion: 1, settingId: expect.any(String) });
  await button(page, "Engine settings").click();
  await page.getByLabel("Propulsion type").selectOption("hybrid");
  await button(page, "Apply changes").click();
  await expect.poll(async () => (await links(page)).current?.origin).toBeNull();
  expect((await links(page)).current?.profile).toEqual(attached.profile);
});

test("keeps edited and approved values accessible across five locales with 360px and no Canvas", async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null }); });
  await page.setViewportSize({ width: 360, height: 720 });
  await open(page);
  await page.keyboard.press("ArrowDown");
  await expect(choice(page)).toHaveValue("linear-damping");
  await page.keyboard.press("ArrowUp");
  await check(page);
  await attach(page);
  const attached = await links(page);
  await mass(page).dispatchEvent("compositionstart");
  await expect(mass(page)).toHaveAttribute("data-composing", "true");
  await expect(unit(page)).toBeDisabled();
  await mass(page).dispatchEvent("compositionend");
  await mass(page).fill("2.5");
  let previous = "en" as (typeof locales)[number];
  for (const locale of locales) {
    await page.getByLabel(uiText(previous)("language")).selectOption(locale);
    previous = locale;
    await expect(panel(page).getByRole("heading", { name: scienceLinkText(locale)("open"), exact: true })).toBeVisible();
    await expect(mass(page)).toHaveValue("2.5");
    await expect(button(page, uiText(locale)("run"))).toBeDisabled();
    expect(await links(page)).toEqual(attached);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  }
  await page.getByLabel(uiText(previous)("language")).selectOption("en");
  await page.getByRole("combobox", { name: "Color theme" }).selectOption("light");
  await expect(page.locator(".linked-observation")).toHaveAttribute("data-theme", "light");
  await expect(panel(page).getByText(uiText("en")("initialization"), { exact: true })).toBeVisible();
  await button(page, "Restore checked values").click();
  await run(page).click();
  await expect(records(page)).toHaveCount(1);
  await expect(panel(page).getByText("Speed", { exact: true })).toBeVisible();
});

test("aborts and releases a Worker on cancel during initialization", async ({ page }) => {
  await page.addInitScript(() => {
    const send = Worker.prototype.postMessage;
    const stop = Worker.prototype.terminate;
    Worker.prototype.postMessage = function (message: { body?: { kind?: string } }, ...args: unknown[]) {
      if (document.body.dataset.hold === "true" && message.body?.kind === "init") {
        document.body.dataset.held = "true";
        return;
      }
      Reflect.apply(send, this, [message, ...args]);
    };
    Worker.prototype.terminate = function () {
      document.body.dataset.terminated = String(Number(document.body.dataset.terminated ?? 0) + 1);
      stop.call(this);
    };
  });
  await open(page);
  await check(page);
  await attach(page);
  await page.evaluate(() => { document.body.dataset.hold = "true"; });
  await run(page).click();
  await expect(page.locator("body")).toHaveAttribute("data-held", "true");
  await button(page, "Cancel experiment").click();
  await expect(run(page)).toBeEnabled();
  await expect(panel(page).getByText("Experiment cancelled.")).toBeVisible();
  await expect(page.locator("body")).toHaveAttribute("data-terminated", "2");
  await expect(records(page)).toHaveCount(0);
});
