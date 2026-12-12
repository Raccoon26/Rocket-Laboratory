import { expect, test } from "@playwright/test";
import { analysisText } from "@rocket-laboratory/i18n/analysis";
import { uiText } from "@rocket-laboratory/i18n/ui";

test.use({ locale: "en-US" });
const text = analysisText("en"), ui = uiText("en");

function stats(values: readonly number[]) {
  const sorted = values.toSorted((a, b) => a - b);
  const n = sorted.length;
  return { n, mean: values.reduce((sum, x) => sum + x, 0) / n, median: (sorted[Math.floor((n - 1) / 2)]! + sorted[Math.floor(n / 2)]!) / 2,
    p95: sorted[Math.ceil(n * 0.95) - 1], max: sorted.at(-1) };
}

test("measures bounded analysis from a real education snapshot and the GPU-disabled review page", async ({ page, browser, context }) => {
  test.skip(process.env.RL_DEV13_TIMING !== "1", "Opt-in timing");
  test.setTimeout(35_000);
  const cdp = await context.newCDPSession(page);
  const heap = async () => {
    await cdp.send("HeapProfiler.collectGarbage");
    return (await cdp.send("Runtime.getHeapUsage")).usedSize;
  };
  await page.goto("/render-check.html");
  const beginHeap = await heap();
  const summary = page.locator("summary").getByText(text("title"), { exact: true });
  const panel = page.getByRole("region", { name: text("title"), exact: true });
  const first = performance.now();
  await summary.click();
  await expect(panel).toBeVisible();
  const openMs = performance.now() - first;
  const run = page.getByRole("button", { name: ui("run"), exact: true });
  const start = performance.now();
  await run.click();
  const canvas = panel.locator("canvas");
  await expect(canvas).toBeVisible();
  const frame = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await frame();
  const graphFirstMs = performance.now() - start;
  await expect(run).toBeEnabled();
  const visualBuffer = await canvas.evaluate((node: HTMLCanvasElement) => node.width * node.height * 4);
  const metric = panel.getByRole("combobox", { name: text("metric"), exact: true });
  const search = panel.getByRole("searchbox");
  const paint = [], inspect = [], filter = [], tables = [];
  for (const key of ["position", "speed", "kinetic", "distance", "velocity", "acceleration"]) {
    const update = performance.now();
    await metric.selectOption(key);
    const button = panel.locator("[data-analysis-sample]").last().getByRole("button");
    await expect(button).toBeVisible();
    tables.push(performance.now() - update);
    await frame();
    paint.push(performance.now() - update);
    const select = performance.now();
    await button.click();
    await expect(panel.locator("[data-inspected-sample]")).toBeVisible();
    inspect.push(performance.now() - select);
    const change = performance.now();
    await search.fill("nonexistent");
    await expect(panel.getByText(text("noMatches"))).toBeVisible();
    await search.fill("");
    await expect(panel.locator("[data-analysis-sample]").last()).toBeVisible();
    filter.push(performance.now() - change);
  }
  const openedCanvas = await canvas.elementHandle();
  await summary.click();
  await expect(canvas).toHaveCount(0);
  const bufferRemaining = () => openedCanvas!.evaluate((node: HTMLCanvasElement) => node.width * node.height * 4);
  await expect.poll(bufferRemaining).toBe(0);
  const released = await bufferRemaining();
  const endHeap = await heap();
  await cdp.detach();
  console.log("dev13-analysis", JSON.stringify({ browser: browser.version(), openMs, graphFirstMs, visualBuffer, released, beginHeap,
    endHeap, plot: stats(paint), sample: stats(inspect), filter: stats(filter), table: stats(tables) }));
});
