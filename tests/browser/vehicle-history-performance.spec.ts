import { expect, test } from "@playwright/test";

test.use({ locale: "en-US" });
test("measures vehicle history list and detail views at the mission limit", async ({ page, context, browser }) => {
  test.skip(process.env.RL_DEV11B_TIMING !== "1", "Opt-in timing");
  await page.addInitScript(() => { Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null }); });
  await page.goto("/launch-check.html");
  const cdp = await context.newCDPSession(page);
  const heap = async () => {
    await cdp.send("HeapProfiler.collectGarbage");
    return (await cdp.send("Runtime.getHeapUsage")).usedSize;
  };
  const theBefore = await heap();
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  for (let i = 0; i < 16; i++) {
    await click("Prepare scene");
    await click("Cancel scene");
    await click("Record mission");
  }
  const listStart = performance.now();
  await page.getByText("Vehicle history", { exact: true }).click();
  const rows = page.locator("[data-mission-id]");
  await expect(rows).toHaveCount(16);
  const listMs = performance.now() - listStart;
  const detailsStart = performance.now();
  await rows.last().getByRole("button").click();
  await expect(rows.last().getByText("No experiment attached", { exact: true })).toBeVisible();
  const detailsMs = performance.now() - detailsStart;
  const after = await heap();
  await cdp.detach();
  console.log("dev11b-browser-history", JSON.stringify({
    browser: browser.version(), listMs, detailsMs, heapBefore: theBefore, heapAfter: after, missionCount: 16,
  }));
});
