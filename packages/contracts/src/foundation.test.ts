import { describe, expect, it } from "vitest";
import { matchesFoundationFixture } from "./foundation";

describe("the synthetic Worker reply", () => {
  it("accepts the expected result", () => {
    expect(matchesFoundationFixture({ status: "ready", result: 42 })).toBe(true);
  });

  it.each([null, "ready", {}, { status: "failed" }, { status: "ready" }, { status: "ready", result: "42" }, { status: "ready", result: 41 }])(
    "rejects an invalid reply (%j)",
    (reply) => {
      expect(matchesFoundationFixture(reply)).toBe(false);
    },
  );
});
