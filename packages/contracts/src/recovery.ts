import type { FacilityKind, SpaceportCapture, SpaceportDesign } from "./spaceport";
import type { PartKind, VehicleResult, VisualVector } from "./vehicle";
import type { AssemblyScene } from "./vehicle-scene";

export const recoveryScenarios = ["reentry", "land", "deck", "splash", "runway", "tower-capture", "parachute-return",
  "transport", "recovery-failed"] as const;
export type RecoveryScenario = typeof recoveryScenarios[number];

export function isRecoveryScenario(scenario: string): scenario is RecoveryScenario {
  return recoveryScenarios.some(key => key === scenario);
}

export type RecoveryCue = "reentry" | "recovery-approach" | "recovery-equipment" | "recovery-contact" |
  "recovery-secured" | "recovery-transport";

type RecoveryBeat = readonly [sceneMs: number, cue: RecoveryCue | "completed" | "failed"];
const recoveryStart = [[3000, "reentry"], [4250, "recovery-approach"], [5050, "recovery-equipment"]] as const;
const landingScript = [...recoveryStart, [6650, "recovery-contact"], [7700, "recovery-secured"], [8650, "completed"]] as const;
export const recoveryScripts: Readonly<Record<RecoveryScenario, readonly RecoveryBeat[]>> = {
  reentry: [[3000, "reentry"], [4250, "recovery-equipment"], [5850, "completed"]],
  land: landingScript, deck: landingScript, splash: landingScript, runway: landingScript, "tower-capture": landingScript,
  "parachute-return": landingScript,
  transport: [[3000, "recovery-secured"], [4000, "recovery-transport"], [8100, "completed"]],
  "recovery-failed": [...recoveryStart, [6650, "failed"]],
};

export const recoveryFacilities = {
  reentry: [], land: ["landing"], deck: ["seaPlatform", "landingShip"], splash: [], runway: ["runway"],
  "tower-capture": ["catchTower"], "parachute-return": [], transport: ["recoveryShip"], "recovery-failed": ["landing"],
} as const satisfies Record<RecoveryScenario, readonly FacilityKind[]>;

const equipment = {
  reentry: ["heat-shield"], land: ["landing-leg", "grid-fin"], deck: ["landing-leg", "grid-fin"],
  splash: ["float", "drag-device"], runway: ["landing-gear", "wing"], "tower-capture": ["recovery-hook", "grid-fin"],
  "parachute-return": ["parachute", "drag-device"], transport: ["recovery-hook"], "recovery-failed": ["landing-leg", "grid-fin"],
} as const satisfies Record<RecoveryScenario, readonly PartKind[]>;

export function recoveryFacility(scenario: RecoveryScenario, port: SpaceportDesign) {
  const kinds: readonly FacilityKind[] = recoveryFacilities[scenario];
  return port.facilities.find(item => item.visible && kinds.includes(item.kind));
}

export interface RecoveryCapture {
  readonly facility?: { readonly id: string; readonly kind: FacilityKind; readonly anchor: VisualVector };
  readonly equipmentId?: string;
  readonly shieldId?: string;
  readonly hookId?: string;
}

export function captureRecovery(scenario: RecoveryScenario, scene: AssemblyScene, port: SpaceportCapture): VehicleResult<RecoveryCapture> {
  const target = recoveryFacility(scenario, port.design);
  if (!target && recoveryFacilities[scenario].length > 0) return { ok: false, issue: { code: "shape", path: "recovery.facility" } };
  const partId = (kinds: readonly PartKind[]) => scene.parts.find(part => part.visible && part.appearance && kinds.includes(part.kind))?.id;
  const equipmentId = partId(equipment[scenario]);
  const shieldId = partId(["heat-shield"]);
  const hookId = partId(["recovery-hook"]);
  const facility = target && Object.freeze({ id: target.id, kind: target.kind, anchor: Object.freeze(
    [target.position[0], target.position[1], target.position[2] + target.size[2] / 2] as const) });
  return { ok: true, value: Object.freeze({ ...(facility && { facility }), ...(equipmentId && { equipmentId }),
    ...(shieldId && { shieldId }), ...(hookId && { hookId }) }) };
}

export interface RecoveryDisplay {
  readonly scenario: RecoveryScenario;
  readonly reentry: boolean;
  readonly descent: number;
  readonly gear: number;
  readonly contact: boolean;
  readonly transport: number;
  readonly capture?: RecoveryCapture;
}

export function recoveryDisplay(scenario: RecoveryScenario, sceneMs: number, reached: (cue: RecoveryCue) => boolean,
  capture?: RecoveryCapture): RecoveryDisplay {
  const transport = scenario === "transport";
  const contact = reached("recovery-contact") || transport;
  const descent = contact ? 1 : scenario === "reentry" ? 0 : Math.min(0.97, Math.max(0, (sceneMs - 3000) / 3650));
  return { scenario, reentry: reached("reentry") && !reached("recovery-approach") && sceneMs < 5850,
    descent, gear: reached("recovery-equipment") ? Math.min(1, (sceneMs - (scenario === "reentry" ? 4250 : 5050)) / 700) : 0,
    contact, transport: reached("recovery-transport") ? Math.min(1, (sceneMs - 4000) / 4100) : 0,
    ...(capture && { capture }) };
}
