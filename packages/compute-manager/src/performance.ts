import { maxRows } from "@rocket-laboratory/contracts/synthetic";
import { validId } from "./contracts";

export type LegacyPerformance = Readonly<{
  basis: "end-to-end";
  samples: number;
  scalarMs: number;
  candidateMs: number;
  coldExtraMs: number;
}>;

type Pair = Readonly<{ scalarMs: number; candidateMs: number }>;
export type PairedPerformance = Readonly<{
  basis: "paired-end-to-end";
  provenance: "local-measurement";
  session: string;
  lowSpec: boolean;
  rows: number;
  observedAtMs: number;
  expiresAtMs: number;
  timerUncertaintyMs: number;
  blocks: readonly (readonly Pair[])[];
  // Upper bound is taken over measured excess versus the warmed route.
  coldExtraSamplesMs: readonly number[] | null;
}>;

export type PerformanceEvidence = LegacyPerformance | PairedPerformance;
const minSavingMs = 0.25;
const minSavingFraction = 0.15;
const maxAgeMs = 3_600_000;
const duration = (value: number) => Number.isFinite(value) && value >= 0 && value <= 60_000;
const wall = (value: number) => duration(value) && value > 0;

function wins(scalarMs: number, candidateMs: number): boolean {
  const saving = scalarMs - candidateMs;
  return saving >= minSavingMs && saving >= scalarMs * minSavingFraction;
}

export function validPerformance(evidence: PerformanceEvidence): boolean {
  if (evidence.basis === "end-to-end") return Number.isSafeInteger(evidence.samples) && evidence.samples > 0
    && wall(evidence.scalarMs) && wall(evidence.candidateMs) && duration(evidence.coldExtraMs);
  if (evidence.basis !== "paired-end-to-end") return false;
  const { blocks, coldExtraSamplesMs: cold, observedAtMs, expiresAtMs } = evidence;
  return evidence.provenance === "local-measurement" && validId(evidence.session)
    && typeof evidence.lowSpec === "boolean"
    && Number.isSafeInteger(evidence.rows) && evidence.rows >= 1 && evidence.rows <= maxRows
    && Number.isFinite(observedAtMs) && observedAtMs >= 0
    && Number.isFinite(expiresAtMs) && expiresAtMs > observedAtMs && expiresAtMs - observedAtMs <= maxAgeMs
    && duration(evidence.timerUncertaintyMs) && evidence.timerUncertaintyMs > 0
    && Array.isArray(blocks) && blocks.length >= 2 && blocks.length <= 4
    && Array.from(blocks).every(block => Array.isArray(block) && block.length >= 6 && block.length <= 16
      && Array.from(block).every(pair => pair && wall(pair.scalarMs) && wall(pair.candidateMs)))
    && (cold === null || (Array.isArray(cold) && cold.length >= 2 && cold.length <= 8 && Array.from(cold).every(duration)));
}

function quartile(values: number[], fraction: 0.25 | 0.75): number {
  values.sort((a, b) => a - b);
  const position = (values.length - 1) * fraction;
  return values[fraction === 0.25 ? Math.floor(position) : Math.ceil(position)]!;
}

// Registration bounds and validates all arrays before evaluation.
export function endToEnd(evidence: PerformanceEvidence | undefined, warm: boolean): number {
  if (!evidence) return Infinity;
  if (evidence.basis === "end-to-end") {
    const total = evidence.candidateMs + (warm ? 0 : evidence.coldExtraMs);
    return evidence.samples >= 3 && wins(evidence.scalarMs, total) ? total : Infinity;
  }

  if (!warm && evidence.coldExtraSamplesMs === null) return Infinity;
  const cold = warm ? 0 : Math.max(...evidence.coldExtraSamplesMs!);
  const uncertainty = evidence.timerUncertaintyMs;
  let worst = 0;
  for (const block of evidence.blocks) {
    const scalar = quartile(block.map(pair => pair.scalarMs), 0.25) - uncertainty;
    const candidate = quartile(block.map(pair => pair.candidateMs), 0.75) + uncertainty + cold;
    const passed = block.filter(pair => wins(pair.scalarMs - uncertainty, pair.candidateMs + uncertainty + cold)).length;
    if (passed < Math.ceil(block.length * 5 / 6) || !wins(scalar, candidate)) return Infinity;
    worst = Math.max(worst, candidate);
  }
  return worst;
}
