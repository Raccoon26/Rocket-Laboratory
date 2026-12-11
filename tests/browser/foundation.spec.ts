import { expect, test } from "@playwright/test";

const check = "Check calculation setup";
const ready = "The local calculation tools are ready.";

for (const base of ["/", "/Rocket-Laboratory/"]) {
  test("serves local scripts, a CPU Worker and WASM at " + base, async ({ page, context, baseURL }) => {
    if (!baseURL) throw new Error("Static test URL is missing.");
    const errors: string[] = [];
    const external: string[] = [];
    const scripts = new Set<string>();
    page.on("pageerror", (error) => errors.push(error.message));
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== baseURL) {
        external.push(url.origin);
        return route.abort();
      }
      if (url.pathname.endsWith(".js")) scripts.add(url.pathname);
      return route.continue();
    });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "gpu", { value: undefined });
    });

    const document = await page.goto(base);
    expect(document?.status()).toBe(200);
    expect(document?.headers()["cross-origin-opener-policy"]).toBeUndefined();
    expect(document?.headers()["cross-origin-embedder-policy"]).toBeUndefined();
    expect(await page.evaluate(() => ({ isolated: crossOriginIsolated, gpu: "gpu" in navigator && navigator.gpu !== undefined }))).toEqual({
      isolated: false,
      gpu: false,
    });

    await expect(page.getByRole("heading", { name: "Rocket Laboratory" })).toBeVisible();
    await expect(page.getByRole("status")).toHaveText("The calculation setup has not been checked yet.");
    const worker = page.waitForEvent("worker");
    const wasm = page.waitForResponse((response) => new URL(response.url()).pathname.endsWith(".wasm"));
    await page.getByRole("button", { name: check }).press("Enter");
    const workerResponse = await worker;
    const wasmResponse = await wasm;
    expect(new URL(workerResponse.url()).pathname).toMatch(new RegExp("^" + base + "assets/"));
    expect(new URL(wasmResponse.url()).pathname).toMatch(new RegExp("^" + base + "assets/"));
    expect(wasmResponse.status()).toBe(200);
    expect(wasmResponse.headers()["content-type"]).toBe("application/wasm");
    await expect(page.getByRole("status")).toHaveText(ready);
    expect(scripts.size).toBeGreaterThanOrEqual(2);
    expect([...scripts].every((script) => script.startsWith(base + "assets/"))).toBe(true);
    expect(external).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("announces a missing WASM file and allows retry", async ({ page, context }) => {
  const missing = "**/*.wasm";
  await context.route(missing, (route) => route.fulfill({ status: 404 }));
  await page.goto("/Rocket-Laboratory/");
  await page.getByRole("button", { name: check }).click();
  await expect(page.getByRole("status")).toHaveText("The calculation tools could not load. Reload the page and check again.");
  await context.unroute(missing);
  await page.getByRole("button", { name: check }).click();
  await expect(page.getByRole("status")).toHaveText(ready);
});
