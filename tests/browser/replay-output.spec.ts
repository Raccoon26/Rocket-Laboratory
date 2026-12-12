import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { launchText } from "@rocket-laboratory/i18n/launch";
import { replayText } from "@rocket-laboratory/i18n/replay";
import { vehicleHistoryText } from "@rocket-laboratory/i18n/vehicle-history";

test.use({ locale: "en-US" });
const text = replayText("en"), launch = launchText("en"), history = vehicleHistoryText("en");

test("checks actual live video profiles before reporting support", async ({ page, browser }) => {
  await page.goto("/launch-check.html");
  await page.locator(".replay-live summary").click();
  const panel = page.locator(".replay-live .replay-media");
  const results = [];
  for (const [format, index, width, height] of [["webm", 1, 1280, 720], ["mp4", 0, 854, 480], ["mp4", 1, 1280, 720]] as const) {
    await panel.getByLabel(text("resolution")).selectOption(String(index));
    await panel.getByLabel(text("format")).selectOption(format);
    const start = performance.now();
    await panel.getByRole("button", { name: text("videoLive"), exact: true }).click();
    const recording = panel.getByRole("button", { name: text("stopVideo"), exact: true });
    await expect(recording.or(panel.getByRole("alert"))).toBeVisible({ timeout: 8500 });
    if (await panel.getByRole("alert").isVisible()) {
      expect(format).toBe("mp4");
      await expect(panel.getByRole("alert")).toHaveText(text("unsupported"));
      results.push({ format, width, height, supported: false, startMs: performance.now() - start });
      continue;
    }
    const startMs = performance.now() - start;
    await expect.poll(async () => Number(await panel.getAttribute("data-video-frames")), { timeout: 2500 }).toBeGreaterThan(6);
    await recording.click();
    await expect(panel).toHaveAttribute("data-video-status", "complete");
    const download = page.waitForEvent("download");
    await panel.getByRole("button", { name: text("download") }).click();
    const file = await download;
    const bytes = await readFile((await file.path())!);
    expect(file.suggestedFilename()).toMatch(new RegExp(format + "$"));
    if (format === "mp4") {
      expect(bytes.toString("latin1", 4, 8)).toBe("ftyp");
      expect(bytes.includes("avc1") || bytes.includes("avc3")).toBe(true);
    } else expect(bytes.includes("V_VP8")).toBe(true);
    const played = await page.evaluate(async ({ raw, format }) => {
      const source = new Blob([Uint8Array.from(atob(raw), character => character.charCodeAt(0))], { type: "video/" + format });
      const video = document.createElement("video");
      const url = URL.createObjectURL(source);
      video.muted = true;
      try {
        const ended = new Promise<void>((resolve, reject) => {
          video.onended = () => resolve();
          video.onerror = () => reject(new Error("video"));
        });
        video.src = url;
        await video.play();
        await ended;
        return [video.videoWidth, video.videoHeight, video.currentTime];
      } finally { video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url); }
    }, { raw: bytes.toString("base64"), format });
    expect(played.slice(0, 2)).toEqual([width, height]);
    expect(played[2]).toBeGreaterThan(0);
    results.push({ format, width, height, startMs, supported: true, bytes: bytes.length, duration: played[2] });
  }
  if (process.env.RL_DEV15_TIMING === "1") console.log("dev15-codecs", JSON.stringify({ browser: browser.version(), results }));
});

test("seeks saved fictional events, changes camera, and cancels an offline job with an intact archive", async ({ page }) => {
  await page.addInitScript(() => {
    const flush = VideoEncoder.prototype.flush;
    VideoEncoder.prototype.flush = async function () {
      // Yield after a real native flush so Escape/cancel can be exercised during actual encoding.
      await flush.call(this);
      await new Promise(resolve => setTimeout(resolve, 24));
    };
  });
  await page.clock.install();
  await page.goto("/launch-check.html");
  await page.getByLabel(launch("scenario"), { exact: true }).selectOption("spaceflight");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button(launch("prepare")).click();
  await button(launch("start")).click();
  await page.clock.runFor(15100);
  await expect(page.locator("[data-launch-phase]")).toHaveAttribute("data-launch-phase", "completed");
  await button(history("record")).click();
  await page.locator("summary").getByText(history("history"), { exact: true }).click();
  const mission = page.locator("[data-mission-id]").first();
  await mission.locator(".history-details-button").click();
  const began = performance.now();
  await mission.locator("summary").getByText(text("replay"), { exact: true }).click();
  const player = mission.locator(".replay-player");
  const view = player.locator("canvas");
  await expect(view).toBeVisible();
  const firstMs = performance.now() - began;
  const before = await view.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const seek = performance.now();
  const chooser = player.locator("select[name=replay-event]");
  const value = await chooser.locator('[data-replay-kind="panels-deployed"]').getAttribute("value");
  await chooser.selectOption(value!);
  const marker = player.locator("[data-replay-observation]");
  await expect(marker).toHaveAttribute("data-replay-observation", "panels-deployed");
  const seekMs = performance.now() - seek;
  expect(await view.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())).not.toBe(before);
  const metrics = await player.getAttribute("data-replay-at");
  await player.locator("summary").getByText(text("camera"), { exact: true }).click();
  const cameraStart = performance.now();
  await player.getByLabel("Camera preset", { exact: true }).selectOption("cinematic");
  const cameraMs = performance.now() - cameraStart;
  await player.getByRole("button", { name: text("mark"), exact: true }).click();
  await expect(player).toHaveAttribute("data-replay-at", metrics!);
  const panel = player.locator(".replay-media");
  await panel.getByRole("button", { name: text("videoOffline") + " · WebM" }).click();
  await expect(panel).toHaveAttribute("data-video-status", "generating");
  const cancel = performance.now();
  await panel.getByRole("button", { name: text("cancel"), exact: true }).click();
  await expect(panel).toHaveAttribute("data-video-status", "cancelled");
  const cancelMs = performance.now() - cancel;
  await expect(panel.getByRole("button", { name: text("download") })).toHaveCount(0);
  await expect(page.locator("[data-history-total=missions]")).toHaveText("1");
  await expect(page.locator("[data-history-total=launches]")).toHaveText("1");
  await expect(marker).toHaveAttribute("data-replay-observation", "panels-deployed");
  await panel.getByLabel(text("format")).selectOption("mp4");
  await expect(panel.getByRole("button", { name: text("videoOffline") + " · WebM" })).toBeDisabled();
  if (process.env.RL_DEV15_TIMING === "1") console.log("dev15-fictional", JSON.stringify({ firstMs, seekMs, cameraMs, cancelMs }));
});
