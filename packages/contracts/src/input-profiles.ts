export const INPUT_BYTES = 8192;

export const EXPERIMENT_PROFILES = [
  "constant-force", "linear-damping", "free-rotor", "gravity-pair", "circular-orbit", "elliptic-orbit",
] as const;
export type ExperimentProfile = typeof EXPERIMENT_PROFILES[number];

export function isExperimentProfile(value: unknown): value is ExperimentProfile {
  return typeof value === "string" && (EXPERIMENT_PROFILES as readonly string[]).includes(value);
}
