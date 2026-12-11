import { accuracyId, engineVersions, validId } from "./contracts";
import type { Capabilities, ComputeMode, CpuPath, DecisionReason, GPUDeviceBinding, Path, Precision, Scope, TaskMetadata } from "./contracts";
import { maxCpuMagnitude, maxRows, squaredNorm } from "@rocket-laboratory/contracts/synthetic";
import { endToEnd, validPerformance } from "./performance";
import type { PerformanceEvidence } from "./performance";
export type { PerformanceEvidence } from "./performance";

export type Eligibility = Readonly<{
  id: string;
  environmentKey: string;
  path: Exclude<Path, "scalar">;
  engineVersion: string;
  kernel: typeof squaredNorm;
  kernelVersion: 1;
  inputSchemaVersion: 1;
  precision: Precision;
  range: Readonly<{ minRows: number; maxRows: number; minNonzeroMagnitude: number; maxMagnitude: number; allowZero: boolean }>;
  accuracy: Readonly<{ id: typeof accuracyId; passed: boolean; evidence: string }>;
  approval: Scope;
  state: "approved" | "rejected";
  binding?: GPUDeviceBinding;
  performance?: PerformanceEvidence;
}>;

export type Decision = { path: Path; reason: DecisionReason; record?: Eligibility };

export function sameBinding(a: GPUDeviceBinding | null | undefined, b: GPUDeviceBinding | null | undefined): boolean {
  return Boolean(a && b && a.key === b.key && a.epoch === b.epoch && a.generation === b.generation);
}

function positiveInt(value: number): boolean { return Number.isSafeInteger(value) && value > 0; }

function valid(record: Eligibility): boolean {
  const { path, range, performance, binding, accuracy } = record;
  if ((path !== "simd" && path !== "pool" && path !== "gpu")
    || !validId(record.id) || typeof record.environmentKey !== "string" || record.environmentKey.length === 0
    || record.environmentKey.length > 512 || record.engineVersion !== engineVersions[path]
    || record.kernel !== squaredNorm || record.kernelVersion !== 1 || record.inputSchemaVersion !== 1
    || record.precision !== (path === "gpu" ? "f32" : "f64") || accuracy.id !== accuracyId
    || typeof accuracy.passed !== "boolean" || typeof accuracy.evidence !== "string"
    || accuracy.evidence.length === 0 || accuracy.evidence.length > 256 || !positiveInt(range.minRows)
    || !positiveInt(range.maxRows) || range.minRows > range.maxRows || range.maxRows > maxRows
    || !Number.isFinite(range.minNonzeroMagnitude) || !Number.isFinite(range.maxMagnitude)
    || range.minNonzeroMagnitude < 0 || range.maxMagnitude < range.minNonzeroMagnitude
    || range.maxMagnitude > maxCpuMagnitude || typeof range.allowZero !== "boolean"
    || (record.approval !== "product" && record.approval !== "diagnostic")
    || (record.state !== "approved" && record.state !== "rejected")) return false;
  if (path === "gpu" && (!binding || typeof binding.key !== "string" || binding.key.length === 0 || binding.key.length > 256
    || !positiveInt(binding.epoch) || !positiveInt(binding.generation))) return false;
  if (record.approval === "product" && performance?.basis !== "paired-end-to-end") return false;
  return performance === undefined || (Boolean(performance) && validPerformance(performance));
}

export class EligibilityRegistry {
  readonly #records: readonly Eligibility[];
  readonly #timings = new Map<string, { warm: number; cold: number }>();

  constructor(records: readonly Eligibility[] = []) {
    if (records.length > 32 || !records.every(valid) || new Set(records.map(record => record.id)).size !== records.length) {
      throw new TypeError("Invalid eligibility record");
    }
    this.#records = structuredClone(records);
    for (const { id, performance } of this.#records) {
      this.#timings.set(id, { warm: endToEnd(performance, true), cold: endToEnd(performance, false) });
    }
  }

  estimatedMs(record: Eligibility, warm: boolean): number {
    return this.#timings.get(record.id)?.[warm ? "warm" : "cold"] ?? Infinity;
  }

  matching(path: Eligibility["path"], scope: Scope, capabilities: Capabilities, task: TaskMetadata,
    nowMs = performance.now()): readonly Eligibility[] {
    const r = task.resources;
    return this.#records.filter(record => {
      const range = record.range;
      const evidence = record.performance;
      if (evidence?.basis === "paired-end-to-end"
        && (evidence.rows !== r.rows || evidence.session !== capabilities.qualificationSession
          || evidence.lowSpec !== (capabilities.lowSpec === true)
          || nowMs < evidence.observedAtMs || nowMs >= evidence.expiresAtMs)) return false;
      if (scope === "product" && !Number.isFinite(this.estimatedMs(record, true))) return false;
      return record.path === path && record.approval === scope && record.state === "approved" && record.accuracy.passed
        && record.environmentKey === capabilities.environmentKey && r.rows >= range.minRows && r.rows <= range.maxRows
        && r.maxMagnitude <= range.maxMagnitude && (!r.containsZero || range.allowZero)
        && (!r.minNonzeroMagnitude || r.minNonzeroMagnitude >= range.minNonzeroMagnitude)
        && (path !== "gpu" || !capabilities.gpuDevice || sameBinding(record.binding, capabilities.gpuDevice));
    });
  }
}

export function decide(
  mode: ComputeMode, scope: Scope, task: TaskMetadata, capabilities: Capabilities, registry: EligibilityRegistry,
  gpuBusy: boolean, gpuFits: boolean, cpuWarm: CpuPath | null,
): Decision {
  const cpu = (reason: DecisionReason): Decision => {
    let selected: Eligibility | undefined;
    let best = Infinity;
    for (const path of ["simd", "pool"] as const) {
      if (path === "simd" ? !capabilities.simdCandidate || task.resources.rows < 32_768
        : !capabilities.poolCandidate || task.resources.rows < 32_768) continue;
      for (const entry of registry.matching(path, scope, capabilities, task)) {
        const ms = registry.estimatedMs(entry, path === cpuWarm);
        if (ms < best) { best = ms; selected = entry; }
      }
    }
    return selected ? { path: selected.path, record: selected, reason } : { path: "scalar", reason };
  };
  if (mode === "cpu") return cpu("CPU_MODE");
  if (task.precision === "f64") return cpu("F64_REQUIRED");
  if (!task.resources.gpuDomain) return cpu("GPU_RANGE");
  if (capabilities.gpuStatus === "lost" || capabilities.gpuStatus === "rejected") return cpu("GPU_GENERATION");
  if (!capabilities.gpuApi || capabilities.gpuStatus === "unavailable") return cpu("GPU_UNAVAILABLE");
  const eligible = registry.matching("gpu", scope, capabilities, task);
  if (!eligible.length) return cpu("NO_GPU_QUALIFICATION");
  if (!gpuFits) return cpu("GPU_BUDGET");
  if (mode === "hybrid" && gpuBusy) return cpu("GPU_BUSY");
  const warm = Boolean(capabilities.gpuDevice);
  const record = mode === "auto" ? eligible
    .filter(entry => Number.isFinite(registry.estimatedMs(entry, warm)))
    .sort((a, b) => registry.estimatedMs(a, warm) - registry.estimatedMs(b, warm))[0] : eligible[0];
  return record ? { path: "gpu", reason: "QUALIFIED_GPU", record } : cpu("NO_GPU_ADVANTAGE");
}

export const MiB = 1_048_576;
export function resources(lowSpec: boolean) {
  return { maxJobs: lowSpec ? 4 : 8, maxOwned: (lowSpec ? 2 : 4) * MiB,
    maxReserved: (lowSpec ? 6 : 12) * MiB, cpuWasmCeiling: (lowSpec ? 16 : 32) * MiB };
}

// Allocated input history is budgeted separately. Include executor-side copies,
// pool partitions, result stitching, and GPU JS/readback buffers conservatively.
export function reservedFor(path: Path, rows: number): number {
  return rows * (path === "gpu" ? 48 : path === "pool" ? 120 : 56);
}
