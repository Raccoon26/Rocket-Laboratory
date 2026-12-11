import { defineConfig } from "@playwright/test";

const port = process.env.RL_SMOKE_PORT ?? "4173";
const origin = "http://127.0.0.1:" + port;
const channel = process.env.RL_BROWSER_CHANNEL;
const realWebGpu = process.env.RL_REAL_WEBGPU === "1";

export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  retries: 0,
  timeout: 20_000,
  globalTimeout: 90_000,
  reporter: "line",
  use: {
    baseURL: origin,
    ...(channel ? { channel } : {}),
    headless: process.env.RL_BROWSER_HEADED !== "1",
    launchOptions: { args: realWebGpu ? [] : ["--disable-gpu"] },
    serviceWorkers: "block",
    screenshot: "off",
    video: "off",
    trace: "off",
  },
  webServer: {
    command: "node scripts/serve-static.mjs",
    url: origin,
    reuseExistingServer: false,
    timeout: 20_000,
  },
});
