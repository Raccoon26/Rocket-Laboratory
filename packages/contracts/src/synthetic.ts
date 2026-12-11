export const squaredNorm = "squared-norm-2";
export const maxRows = 65_536;
export const maxCpuMagnitude = 1e150;
const minGpuMagnitude = 2 ** -60;
const maxGpuMagnitude = 2 ** 60;
const nearZero = 2 ** -100;
const f32Spacing = 2 ** -23;
export const arithmeticLimit = 3 * f32Spacing;
export const totalLimit = 6 * f32Spacing;

export function inGpuDomain(value: number): boolean {
  const magnitude = Math.abs(value);
  return magnitude === 0 || (magnitude >= minGpuMagnitude && magnitude <= maxGpuMagnitude);
}

export type ErrorSummary = {
  maxAbs: number;
  maxRelative: number;
  maxNearZeroAbs: number;
  maxInputRoundingAbs: number;
  maxArithmeticAbs: number;
};

export function compareGpuSquaredNorm(original: Float64Array, result: Float32Array, uploaded?: Float32Array): ErrorSummary | null {
  const rows = original.length / 2;
  if ((uploaded && uploaded.length !== original.length) || result.length !== rows) return null;
  const error = { maxAbs: 0, maxRelative: 0, maxNearZeroAbs: 0, maxInputRoundingAbs: 0, maxArithmeticAbs: 0 };
  for (let i = 0; i < rows; i++) {
    const x = original[i]!;
    const y = original[i + rows]!;
    const fx = uploaded?.[i] ?? Math.fround(x);
    const fy = uploaded?.[i + rows] ?? Math.fround(y);
    const reference = x * x + y * y;
    const roundedInputReference = fx * fx + fy * fy;
    const actual = result[i]!;
    const absolute = Math.abs(actual - reference);
    const arithmetic = Math.abs(actual - roundedInputReference);
    if (!Number.isFinite(actual) || arithmetic > arithmeticLimit * roundedInputReference || absolute > totalLimit * reference) return null;
    error.maxAbs = Math.max(error.maxAbs, absolute);
    error.maxInputRoundingAbs = Math.max(error.maxInputRoundingAbs, Math.abs(reference - roundedInputReference));
    error.maxArithmeticAbs = Math.max(error.maxArithmeticAbs, arithmetic);
    if (reference <= nearZero) error.maxNearZeroAbs = Math.max(error.maxNearZeroAbs, absolute);
    else error.maxRelative = Math.max(error.maxRelative, absolute / reference);
  }
  return error;
}

export function matchesCpuSquaredNorm(original: Float64Array, result: Float64Array): boolean {
  const rows = original.length / 2;
  if (result.length !== rows) return false;
  return result.every((actual, i) => {
    const x = original[i]!;
    const y = original[i + rows]!;
    return actual === x * x + y * y;
  });
}
