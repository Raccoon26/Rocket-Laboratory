export const squaredNorm = "squared-norm-2";
export type Kernel = typeof squaredNorm;

// Same x[rows], y[rows] layout and row limit as the DEV-04 CPU WASM batch.
export const maxRows = 65_536;
export const maxGpuBytes = maxRows * 16;
const minMagnitude = 2 ** -60;
const maxMagnitude = 2 ** 60;
const nearZero = 2 ** -100;
const f32Spacing = 2 ** -23;
export const arithmeticLimit = 3 * f32Spacing;
export const totalLimit = 6 * f32Spacing;

const groupSize = 64;
export const kernels = {
  [squaredNorm]: {
    groupSize,
    wgsl: `
@group(0) @binding(0) var<storage, read> coordinates: array<f32>;
@group(0) @binding(1) var<storage, read_write> norm: array<f32>;

@compute @workgroup_size(${groupSize})
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  let i = id.x;
  let rows = arrayLength(&norm);
  if (i >= rows) { return; }
  let x = coordinates[i];
  let y = coordinates[i + rows];
  norm[i] = x * x + y * y;
}
`,
  },
} as const;

export type ErrorCode = "INVALID_INPUT" | "UNREGISTERED_KERNEL" | "GPU_RANGE" | "DEVICE_LIMIT" | "GPU_UNAVAILABLE" | "GPU_INITIALIZATION"
  | "PIPELINE" | "ALLOCATION" | "SUBMISSION" | "READBACK" | "VALIDATION" | "REFERENCE_MISMATCH"
  | "CANCELLED" | "TIMEOUT" | "DEVICE_LOST" | "BUSY" | "DISPOSED" | "WORKER_FAILURE";

export class ComputeError extends Error {
  constructor(readonly code: ErrorCode) { super(code); }
}

export function rowsFor(input: ArrayBuffer): number {
  const rows = input.byteLength / 16;
  if (!Number.isInteger(rows) || rows < 1 || rows > maxRows) throw new ComputeError("INVALID_INPUT");
  return rows;
}

export function toGpuInput(input: Float64Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
  // Scan first to distinguish a malformed number from a finite CPU-only value.
  let outside = false;
  for (const value of input) {
    if (!Number.isFinite(value)) throw new ComputeError("INVALID_INPUT");
    const magnitude = Math.abs(value);
    if (magnitude > maxMagnitude || (magnitude !== 0 && magnitude < minMagnitude)) outside = true;
  }
  if (outside) throw new ComputeError("GPU_RANGE");
  return new Float32Array(input);
}

export type ErrorSummary = {
  maxAbs: number;
  maxRelative: number;
  maxNearZeroAbs: number;
  maxInputRoundingAbs: number;
  maxArithmeticAbs: number;
};

export function compareReference(original: Float64Array, uploaded: Float32Array, result: Float32Array): ErrorSummary {
  const rows = original.length / 2;
  if (uploaded.length !== original.length || result.length !== rows) throw new ComputeError("REFERENCE_MISMATCH");
  const error = { maxAbs: 0, maxRelative: 0, maxNearZeroAbs: 0, maxInputRoundingAbs: 0, maxArithmeticAbs: 0 };
  for (let i = 0; i < rows; i++) {
    const x = original[i]!;
    const y = original[i + rows]!;
    const fx = uploaded[i]!;
    const fy = uploaded[i + rows]!;
    // JavaScript Number arithmetic is independent of the device and runs in f64.
    const reference = x * x + y * y;
    const roundedInputReference = fx * fx + fy * fy;
    const actual = result[i]!;
    const absolute = Math.abs(actual - reference);
    const arithmetic = Math.abs(actual - roundedInputReference);
    if (!Number.isFinite(actual) || arithmetic > arithmeticLimit * roundedInputReference || absolute > totalLimit * reference) {
      throw new ComputeError("REFERENCE_MISMATCH");
    }
    error.maxAbs = Math.max(error.maxAbs, absolute);
    error.maxInputRoundingAbs = Math.max(error.maxInputRoundingAbs, Math.abs(reference - roundedInputReference));
    error.maxArithmeticAbs = Math.max(error.maxArithmeticAbs, arithmetic);
    if (reference <= nearZero) error.maxNearZeroAbs = Math.max(error.maxNearZeroAbs, absolute);
    else error.maxRelative = Math.max(error.maxRelative, absolute / reference);
  }
  return error;
}
