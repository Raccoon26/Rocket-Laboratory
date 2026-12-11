import { expect, it } from "vitest";
import { isLocale, preferredLocale } from "./locale";

it("uses English when none of the browser preferences are supported", () => {
  expect(preferredLocale([])).toBe("en");
  expect(preferredLocale(["es-MX", "fr-CA", "bad_tag"])).toBe("en");
  expect(isLocale("ko-KR")).toBe(false);
  expect(isLocale("ko")).toBe(true);
});

it("matches the first supported browser language in preference order", () => {
  expect(preferredLocale(["fr-CA", "ko-KR", "en-US"])).toBe("ko");
  expect(preferredLocale(["en-AU", "ja-JP"])).toBe("en");
  expect(preferredLocale(["ja-JP", "ko-KR"])).toBe("ja");
});

it("uses the Chinese script before the region and keeps a regional fallback", () => {
  expect(["zh-TW", "zh-HK", "zh-Hans-TW", "zh-Hant-CN", "zh-SG", "zh"].map(tag => preferredLocale([tag])))
    .toEqual(["zh-Hant", "zh-Hant", "zh-Hans", "zh-Hant", "zh-Hans", "zh-Hans"]);
});
