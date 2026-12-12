import { buildAssemblyScene } from "./vehicle-scene";
import type { AssemblyScene } from "./vehicle-scene";
import { decodeVehicle, encodeVehicle, vehicleDataValidation } from "./vehicle";
import type { VehicleDesign, VehicleResult } from "./vehicle";
import type { Quality, RenderSettings } from "./render";
import type { SpaceportCapture } from "./spaceport";
import { isRecoveryScenario, recoveryDisplay, recoveryScenarios, recoveryScripts } from "./recovery";
import type { RecoveryCapture, RecoveryCue, RecoveryDisplay } from "./recovery";

export const launchVersion = 1;
export const launchSource = "fictional-scene";
export const launchBounds = { events: 16, eventBytes: 4096, archive: 2, effects: 36, visualMs: 7800 } as const;
export const launchScenarios = ["ascent", "spaceflight", "deployment-failed", "ignition-failed", "departure-failed", ...recoveryScenarios] as const;
export type LaunchScenario = typeof launchScenarios[number];
export const effectLevels = ["off", "reduced", "full"] as const;
export type EffectLevel = typeof effectLevels[number];

export function launchEffectBudget(quality: Quality, effects: EffectLevel) {
  if (effects === "off") return 0;
  const limit = { low: 8, standard: 18, high: launchBounds.effects }[quality];
  return effects === "reduced" ? Math.min(6, limit) : limit;
}

export type LaunchPhase = "preparing" | "ready" | "countdown" | "ignition" | "departure" | "ascending" | FlightCue | RecoveryCue |
  "completed" | "stopped" | "canceled" | "failed" | "display-error" | "event-limit";
export type LaunchEventKind = LaunchPhase | "held" | "resumed";
export type LaunchReason = "ignition-failed" | "departure-failed" | "deployment-failed" | "recovery-failed";

export interface LaunchCapture {
  readonly scene: AssemblyScene;
  readonly name: string;
  readonly design: VehicleDesign;
}

export interface LaunchEvent {
  readonly version: typeof launchVersion;
  readonly source: typeof launchSource;
  readonly id: string;
  readonly sessionId: string;
  readonly sequence: number;
  readonly kind: LaunchEventKind;
  readonly sceneMs: number;
  readonly reason?: LaunchReason;
  readonly partId?: string;
  readonly facilityId?: string;
}

export interface LaunchSession {
  readonly id: string;
  readonly preparedAt: number;
  readonly vehicle: LaunchCapture;
  readonly scenario: LaunchScenario;
  readonly phase: LaunchPhase;
  readonly elapsedMs: number;
  readonly held: boolean;
  readonly events: readonly LaunchEvent[];
  readonly setup?: LaunchSetup;
}

export interface LaunchSetup {
  readonly spaceport: SpaceportCapture;
  readonly initialView: RenderSettings;
  readonly recovery?: RecoveryCapture;
}

export type LaunchCommand = { readonly sessionId: string } & (
  { readonly type: "prepared" | "start" | "hold" | "resume" | "stop" | "cancel" | "display-error" } |
  { readonly type: "tick"; readonly elapsedMs: number }
);

export interface LaunchMoment {
  /** Fraction of the authored movement on screen. */
  readonly lift: number;
  readonly plume: number;
  readonly sceneMs: number;
  readonly concealPayload?: true;
  readonly flight?: FlightDisplay;
  readonly recovery?: RecoveryDisplay;
}

export interface FlightDisplay {
  readonly region: "atmosphere" | "space";
  readonly booster: number | null;
  readonly stage: number | null;
  readonly fairing: number | null;
  readonly payload: boolean;
  readonly panels: number | null;
}

export interface LaunchDisplay {
  readonly moment: LaunchMoment;
  readonly effects: EffectLevel;
  readonly facilities: boolean;
  readonly spaceport?: SpaceportCapture;
}

export const countdownMs = 3000;
const departureMs = 3900;
const groundCues = [[countdownMs, "ignition"], [departureMs, "departure"], [5150, "ascending"]] as const;
// These cues are placed for on-screen pacing. They do not represent measurements.
const flightTime = { atmosphere: 6200, "booster-separated": 7250, "stage-separated": 8400, space: 9650,
  "fairing-separated": 10650, "payload-visible": 11700, "panels-deployed": 12750 } as const;
type FlightCue = keyof typeof flightTime;
const flightCues = Object.entries(flightTime).map(([cue, time]) => [time, cue as FlightCue] as const);
const playingPhases = new Set<LaunchPhase>(["countdown", ...groundCues.map(([, cue]) => cue), ...flightCues.map(([, cue]) => cue),
  ...Object.values(recoveryScripts).flatMap(script => script.map(([, cue]) => cue).filter(cue => cue !== "completed" && cue !== "failed"))]);
const flightDuration = 14750;
const includesFlight = (scenario: LaunchScenario) => scenario === "spaceflight" || scenario === "deployment-failed";

export function launchDuration(scenario: LaunchScenario) {
  if (isRecoveryScenario(scenario)) return recoveryScripts[scenario].at(-1)![0];
  if (scenario === "deployment-failed") return flightTime["panels-deployed"];
  return includesFlight(scenario) ? flightDuration : launchBounds.visualMs;
}

const groundScript = [...groundCues, [launchBounds.visualMs, "completed"] as const];
const flightScript = [...groundCues, ...flightCues, [flightDuration, "completed"] as const];
const emptyEvents: readonly LaunchEvent[] = Object.freeze([]);

export function captureLaunchVehicle(design: VehicleDesign): VehicleResult<LaunchCapture> {
  const wire = encodeVehicle(design);
  if (!wire.ok) return wire;
  const read = decodeVehicle(wire.value);
  if (!read.ok) return read;
  const scene = buildAssemblyScene(read.value);
  if (!scene.parts.some(part => part.visible && part.appearance)) {
    return { ok: false, issue: { code: "shape", path: "launch.visible" } };
  }
  return { ok: true, value: vehicleDataValidation.freeze({ scene, name: read.value.name, design: read.value }) };
}

export function launchPlaying(phase: LaunchPhase) {
  return playingPhases.has(phase);
}

export function launchAdvancing(session: LaunchSession) {
  return launchPlaying(session.phase) && !session.held;
}

function append(session: LaunchSession, requested: LaunchEventKind, sceneMs: number, reason?: LaunchReason): LaunchSession {
  const sequence = session.events.length + 1;
  if (sequence > launchBounds.events) return session;
  const terminal = requested === "completed" || requested === "stopped" || requested === "canceled"
    || requested === "failed" || requested === "display-error";
  const kind = sequence === launchBounds.events && !terminal ? "event-limit" : requested;
  const recovery = session.setup?.recovery;
  const partId = kind === "reentry" ? recovery?.shieldId : kind === "recovery-equipment" ? recovery?.equipmentId
    : kind === "recovery-secured" || kind === "recovery-transport" ? recovery?.hookId : undefined;
  const facilityId = kind === "recovery-contact" || kind === "recovery-secured" || kind === "recovery-transport" ? recovery?.facility?.id : undefined;
  const event = Object.freeze({ version: launchVersion, source: launchSource, id: session.id + "/" + sequence,
    sessionId: session.id, sequence, kind, sceneMs, ...(reason && { reason }), ...(partId && { partId }), ...(facilityId && { facilityId }) });
  const phase = kind === "held" || kind === "resumed" ? session.phase : kind;
  return Object.freeze({ ...session, phase, held: kind === "held", elapsedMs: sceneMs, events: Object.freeze([...session.events, event]) });
}

export function prepareLaunch(vehicle: LaunchCapture, scenario: LaunchScenario, setup?: LaunchSetup): LaunchSession {
  return append({ id: crypto.randomUUID(), preparedAt: Date.now(), vehicle, scenario, phase: "preparing", elapsedMs: 0, held: false, events: emptyEvents,
    ...(setup && { setup: Object.freeze({ spaceport: setup.spaceport,
      initialView: vehicleDataValidation.freeze(structuredClone(setup.initialView)),
      ...(setup.recovery && { recovery: setup.recovery }) }) }) }, "preparing", 0);
}

export function updateLaunch(session: LaunchSession, command: LaunchCommand): LaunchSession {
  if (command.sessionId !== session.id) return session;
  const phase = session.phase;
  switch (command.type) {
    case "prepared": return phase === "preparing" ? append(session, "ready", 0) : session;
    case "start": return phase === "ready" ? append(session, "countdown", 0) : session;
    case "hold": return launchAdvancing(session) ? append(session, "held", session.elapsedMs) : session;
    case "resume": return launchPlaying(phase) && session.held ? append(session, "resumed", session.elapsedMs) : session;
    case "cancel": return phase === "preparing" || phase === "ready" || phase === "countdown"
      ? append(session, "canceled", session.elapsedMs) : session;
    case "stop": return launchPlaying(phase) ? append(session, "stopped", session.elapsedMs) : session;
    case "display-error": return launchPlaying(phase) ? append(session, "display-error", session.elapsedMs) : session;
    case "tick": {
      if (!launchAdvancing(session) || !Number.isFinite(command.elapsedMs)) return session;
      const elapsedMs = Math.min(launchDuration(session.scenario), Math.floor(command.elapsedMs));
      if (elapsedMs <= session.elapsedMs) return session;
      let next = session;
      const script = isRecoveryScenario(session.scenario) ? recoveryScripts[session.scenario]
        : includesFlight(session.scenario) ? flightScript : groundScript;
      for (const [eventMs, cue] of script) {
        if (eventMs <= session.elapsedMs) continue;
        if (eventMs > elapsedMs) break;
        if (cue === "failed") return append(next, "failed", eventMs, "recovery-failed");
        if ((cue === "departure" && session.scenario === "ignition-failed") ||
          (cue === "ascending" && session.scenario === "departure-failed") ||
          (cue === "panels-deployed" && session.scenario === "deployment-failed")) {
          return append(next, "failed", eventMs, session.scenario);
        }
        next = append(next, cue, eventMs);
        if (next.phase === "event-limit") return next;
      }
      return next.elapsedMs === elapsedMs ? next : Object.freeze({ ...next, elapsedMs });
    }
  }
}

export function launchMoment(session: LaunchSession | null, recordedOnly = false): LaunchMoment {
  if (!session) return { lift: 0, plume: 0, sceneMs: 0 };
  const sceneMs = session.elapsedMs;
  if (isRecoveryScenario(session.scenario)) return { lift: 0, plume: 0, sceneMs,
    recovery: recoveryDisplay(session.scenario, sceneMs,
      cue => session.events.some(event => event.kind === cue), session.setup?.recovery) };
  const hasCue = (kind: LaunchPhase) => session.events.some(event => event.kind === kind);
  const afterDeparture = recordedOnly && !hasCue("departure") ? 0
    : Math.min(1, Math.max(0, (sceneMs - departureMs) / (launchBounds.visualMs - departureMs)));
  // A fixed easing curve places the drawing between two screen marks.
  const lift = afterDeparture * afterDeparture * (3 - 2 * afterDeparture);
  const plume = session.phase === "ignition" || session.phase === "departure" || session.phase === "ascending"
    ? Math.min(1, (sceneMs - countdownMs + 240) / 480) : 0;
  const reached = (kind: FlightCue) => sceneMs >= flightTime[kind] &&
    ((!recordedOnly && session.phase !== "event-limit") || hasCue(kind));
  const progress = (kind: FlightCue) => reached(kind) ? Math.min(1, (sceneMs - flightTime[kind]) / 850) : null;
  const flight = includesFlight(session.scenario) && reached("atmosphere") ? {
    region: reached("space") ? "space" as const : "atmosphere" as const,
    booster: progress("booster-separated"), stage: progress("stage-separated"), fairing: progress("fairing-separated"),
    payload: reached("payload-visible"), panels: session.scenario === "deployment-failed" ? null : progress("panels-deployed"),
  } : undefined;
  return { lift, plume, sceneMs, ...(flight ? { flight } : includesFlight(session.scenario) ? { concealPayload: true as const } : {}) };
}
