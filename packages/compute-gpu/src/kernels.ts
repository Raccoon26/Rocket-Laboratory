import { compareGpuSquaredNorm, inGpuDomain, maxRows, squaredNorm } from "@rocket-laboratory/contracts/synthetic";
import type { ErrorSummary } from "@rocket-laboratory/contracts/synthetic";
export { maxRows, squaredNorm };
export type { ErrorSummary };
export type Kernel = typeof squaredNorm;
export const maxGpuBytes = maxRows * 16;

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
    if (!inGpuDomain(value)) outside = true;
  }
  if (outside) throw new ComputeError("GPU_RANGE");
  return new Float32Array(input);
}

export function compareReference(original: Float64Array, uploaded: Float32Array, result: Float32Array): ErrorSummary {
  const error = compareGpuSquaredNorm(original, result, uploaded);
  if (!error) throw new ComputeError("REFERENCE_MISMATCH");
  return error;
}
