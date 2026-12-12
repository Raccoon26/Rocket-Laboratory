import { describe, expect, it } from "vitest";
import { decimalFor, defaultQuantity, displayQuantity, normalizeQuantity, parseNumber, validInputSnapshot } from "./inputs";
import { convertUnit } from "./units";
import type { InputField } from "./science";

const field: InputField = { version: 1, fieldId: "altitude", labelKey: "altitude", unit: "m", displayUnits: ["m", "km", "cm"],
  dimension: [1, 0, 0, 0, 0, 0, 0], defaultValue: 10, range: { min: 0, max: 80000, minInclusive: true, maxInclusive: true },
  errorCodes: ["INVALID_UNIT", "OUT_OF_RANGE"], warningCodes: [], modelId: "test.altitude", verification: "LIMITED" };

describe("scientific decimal input", () => {
  it.skipIf(process.env.RL_DEV07_TIMING !== "1")("measures local numeric operations", () => {
    function measure(operation: () => { ok: boolean }) {
      const samples: number[] = [];
      for (let batch = 0; batch < 6; batch++) {
        const start = performance.now();
        let successes = 0;
        for (let i = 0; i < 2000; i++) successes += Number(operation().ok);
        if (batch) samples.push((performance.now() - start) / 2000);
        expect(successes).toBe(2000);
      }
      return samples;
    }
    process.stdout.write("DEV-07 numeric " + JSON.stringify({
      parseMs: measure(() => parseNumber("1.2e1", ".")),
      convertMs: measure(() => convertUnit(12, "km", "m")),
      fieldMs: measure(() => normalizeQuantity(field, { unit: "km", text: "1.2e1" }, ".")),
    }) + "\n");
  });
  it("reads the whole signed decimal and exponent including full-width CJK forms", () => {
    expect(["0", "-12", "+.125", "−1.2e+3", "＋１．２Ｅ－３"].map(value => parseNumber(value, ".")))
      .toEqual([0, -12, 0.125, -1200, 0.0012].map(value => ({ ok: true, value })));
  });
  it("distinguishes draft states, invalid bytes, length and nonfinite values", () => {
    for (const [value, issue] of [["", "missing"], ["-", "incomplete"], ["1E+", "incomplete"], ["2 m", "syntax"],
      ["1.0.1", "syntax"], ["0x10", "syntax"], ["1_000", "syntax"], ["1 000", "syntax"], ["NaN", "nonfinite"],
      ["−Infinity", "nonfinite"], ["0".repeat(97), "length"]] as const) {
      expect(parseNumber(value, ".")).toEqual({ ok: false, issue });
    }
  });
  it("detects overflowing or nonzero underflow without rejecting legal subnormals or zero", () => {
    expect(parseNumber("1e309", ".")).toEqual({ ok: false, issue: "overflow" });
    expect(parseNumber("-2e-324", ".")).toEqual({ ok: false, issue: "underflow" });
    expect(parseNumber("5e-324", ".")).toEqual({ ok: true, value: Number.MIN_VALUE });
    expect(parseNumber("-0e-1000", ".")).toEqual({ ok: true, value: 0 });
  });
  it("uses explicit locale decimal separators and rejects grouped input", () => {
    for (const locale of ["en", "ja", "ko", "zh-Hans", "zh-Hant"]) {
      expect(decimalFor(locale)).toBe(".");
      expect(parseNumber("1,000", decimalFor(locale))).toEqual({ ok: false, issue: "syntax" });
    }
    expect(parseNumber("−1,23e2", decimalFor("fr-FR"))).toEqual({ ok: true, value: -123 });
    expect(parseNumber("1.234,50", ",")).toEqual({ ok: false, issue: "syntax" });
  });
  it("preserves equivalent SI values for full-width numbers and scientific notation in the five product languages", () => {
    for (const locale of ["en", "ja", "ko", "zh-Hans", "zh-Hant"]) {
      const decimal = decimalFor(locale);
      expect(parseNumber("－３．５Ｅ－６", decimal)).toEqual(parseNumber("-3.5e-6", "."));
      expect(normalizeQuantity(field, { text: "１．２５Ｅ＋１", unit: "km" }, decimal))
        .toEqual(normalizeQuantity(field, { text: "12500", unit: "m" }, "."));
      expect(parseNumber("１ｅ３０９", decimal)).toEqual({ ok: false, issue: "overflow" });
    }
    expect(convertUnit(10, "degC", "K")).toEqual({ ok: true, value: 283.15 });
    expect(convertUnit(10, "degC_delta", "K_delta")).toEqual({ ok: true, value: 10 });
    const speed = convertUnit(180, "deg/s", "rad/s");
    expect(speed).toEqual({ ok: true, value: Math.PI });
  });
  it("normalizes to SI and preserves the binary64 value across repeated unit choices", () => {
    const text = "123.45678901234567";
    const initial = normalizeQuantity(field, { unit: "m", text }, ".");
    expect(initial).toEqual({ ok: true, value: { fieldId: "altitude", unit: "m", value: Number(text) } });
    if (!initial.ok) throw new Error("Expected a valid sample");
    for (const unit of ["cm", "km", "m", "cm", "m"]) {
      const display = displayQuantity(field, initial.value.value, unit, ".");
      expect(display).not.toBeNull();
      expect(normalizeQuantity(field, display!, ".")).toEqual(initial);
    }
    expect(defaultQuantity(field, ".")).toEqual({ unit: "m", text: "10", retainedSi: 10 });
  });
  it("rejects mismatched dimensions, kinds and open boundaries", () => {
    expect(normalizeQuantity(field, { text: "80", unit: "km" }, ".").ok).toBe(true);
    const open = { ...field, range: { ...field.range, maxInclusive: false } };
    expect(normalizeQuantity(open, { text: "80", unit: "km" }, ".")).toMatchObject({ issue: { fault: { code: "OUT_OF_RANGE" } } });
    expect(normalizeQuantity(field, { text: "8", unit: "s" }, ".")).toMatchObject({ issue: { fault: { code: "INVALID_UNIT" } } });
    for (const [from, to] of [["rad", "1"], ["Hz", "rad/s"], ["degC", "K_delta"]]) {
      expect(convertUnit(1, from!, to!)).toEqual({ ok: false, code: "INVALID_UNIT" });
    }
    expect(convertUnit(0, "degC", "K")).toEqual({ ok: true, value: 273.15 });
    expect(convertUnit(10, "degC_delta", "K_delta")).toEqual({ ok: true, value: 10 });
  });
  it("keeps nonfinite fields and foreign properties out of the Worker envelope", () => {
    const snapshot = { version: 1, profile: "wgs84", modelId: "environment.earth-shape", modelVersion: 1,
      fields: [{ fieldId: "height", value: 3, unit: "m" }] };
    expect(validInputSnapshot(snapshot)).toBe(true);
    expect(validInputSnapshot({ ...snapshot, virtualDetails: null })).toBe(false);
    expect(validInputSnapshot({ ...snapshot, fields: [{ fieldId: "height", value: Infinity, unit: "m" }] })).toBe(false);
  });
});
