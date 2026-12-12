import { expect, it } from "vitest";
import { offlineFrameCount, reserveVideo, videoLimits } from "./replay-video";
import { vp8Webm } from "./replay-webm";

it("bounds one video job and restores the permit after release", () => {
  const first = reserveVideo();
  expect(() => reserveVideo()).toThrow("busy");
  first();
  const second = reserveVideo();
  first();
  expect(() => reserveVideo()).toThrow("busy");
  second();
});

it("bounds output time and frame count for supported frame rates", () => {
  expect(offlineFrameCount(15, 30)).toBe(videoLimits.frames);
  expect(offlineFrameCount(15, 24)).toBe(360);
  expect(offlineFrameCount(0.001, 24)).toBe(1);
  for (const value of [0, -1, 15.01, NaN, Infinity]) expect(() => offlineFrameCount(value, 30)).toThrow("capacity");
  expect(() => offlineFrameCount(1, 60)).toThrow("capacity");
});

it("writes WebM container and VP8 track metadata, rejecting a missing initial keyframe", async () => {
  const frames = [{ timestamp: 0, key: true, bytes: Uint8Array.of(0xaa, 0xbd) },
    { timestamp: 41667, key: false, bytes: Uint8Array.of(0xbf, 0xcd) }];
  const blob = vp8Webm(frames, 854, 480, 24);
  expect(blob.type).toBe("video/webm");
  expect(new Uint8Array(await blob.slice(0, 4).arrayBuffer())).toEqual(Uint8Array.of(0x1a, 0x45, 0xdf, 0xa3));
  expect(await blob.text()).toContain("V_VP8");
  expect(() => vp8Webm(frames.slice(1), 854, 480, 24)).toThrow("encode");
});
