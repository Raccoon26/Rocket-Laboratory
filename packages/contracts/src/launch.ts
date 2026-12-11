import { buildAssemblyScene } from "./vehicle-scene";
import type { AssemblyScene } from "./vehicle-scene";
import { decodeVehicle, encodeVehicle, vehicleDataValidation } from "./vehicle";
import type { VehicleDesign, VehicleResult } from "./vehicle";
import type { Quality, RenderSettings } from "./render";
import type { SpaceportCapture } from "./spaceport";

export const launchVersion = 1;
export const launchSource = "fictional-scene";
export const launchBounds = { events: 16, eventBytes: 4096, archive: 2, effects: 36, visualMs: 7800 } as const;
export const launchScenarios = ["ascent", "ignition-failed", "departure-failed"] as const;
export type LaunchScenario = typeof launchScenarios[number];
export const effectLevels = ["off", "reduced", "full"] as const;
export type EffectLevel = typeof effectLevels[number];

export function launchEffectBudget(quality: Quality, effects: EffectLevel) {
  if (effects === "off") return 0;
  const limit = { low: 8, standard: 18, high: launchBounds.effects }[quality];
  return effects === "reduced" ? Math.min(6, limit) : limit;
}

export type LaunchPhase = "preparing" | "ready" | "countdown" | "ignition" | "departure" | "ascending" |
  "completed" | "stopped" | "canceled" | "failed" | "display-error" | "event-limit";
export type LaunchEventKind = LaunchPhase | "held" | "resumed";
export type LaunchReason = "ignition-failed" | "departure-failed";

export interface LaunchCapture {
  readonly scene: AssemblyScene;
  readonly name: string;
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
}

export interface LaunchSession {
  readonly id: string;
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
}

export interface LaunchDisplay {
  readonly moment: LaunchMoment;
  readonly effects: EffectLevel;
  readonly facilities: boolean;
  readonly spaceport?: SpaceportCapture;
}

export const countdownMs = 3000;
const departureMs = 3900;
const ascentMs = 5150;
const frames = [countdownMs, departureMs, ascentMs, launchBounds.visualMs] as const;
const stages = ["ignition", "departure", "ascending", "completed"] as const;
const transitions = { preparing: 0, ready: 0, countdown: 0, ignition: 1, departure: 2, ascending: 3,
  completed: 4, stopped: 4, canceled: 4, failed: 4, "display-error": 4, "event-limit": 4 } as const;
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
  return { ok: true, value: vehicleDataValidation.freeze({ scene, name: read.value.name }) };
}

export function launchPlaying(phase: LaunchPhase) {
  return phase === "countdown" || phase === "ignition" || phase === "departure" || phase === "ascending";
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
  const event = Object.freeze({ version: launchVersion, source: launchSource, id: session.id + "/" + sequence,
    sessionId: session.id, sequence, kind, sceneMs, ...(reason && { reason }) });
  const phase = kind === "held" || kind === "resumed" ? session.phase : kind;
  return Object.freeze({ ...session, phase, held: kind === "held", elapsedMs: sceneMs, events: Object.freeze([...session.events, event]) });
}

export function prepareLaunch(vehicle: LaunchCapture, scenario: LaunchScenario, setup?: LaunchSetup): LaunchSession {
  return append({ id: crypto.randomUUID(), vehicle, scenario, phase: "preparing", elapsedMs: 0, held: false, events: emptyEvents,
    ...(setup && { setup: Object.freeze({ spaceport: setup.spaceport,
      initialView: vehicleDataValidation.freeze(structuredClone(setup.initialView)) }) }) }, "preparing", 0);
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
      const elapsedMs = Math.min(launchBounds.visualMs, Math.floor(command.elapsedMs));
      if (elapsedMs <= session.elapsedMs) return session;
      let next = session;
      for (let i: number = transitions[phase]; i < frames.length && frames[i]! <= elapsedMs; i++) {
        const eventMs = frames[i]!;
        if (i === 1 && session.scenario === "ignition-failed") return append(next, "failed", eventMs, session.scenario);
        if (i === 2 && session.scenario === "departure-failed") return append(next, "failed", eventMs, session.scenario);
        next = append(next, stages[i]!, eventMs);
        if (next.phase === "event-limit") return next;
      }
      return next.elapsedMs === elapsedMs ? next : Object.freeze({ ...next, elapsedMs });
    }
  }
}

export function launchMoment(session: LaunchSession | null): LaunchMoment {
  if (!session) return { lift: 0, plume: 0, sceneMs: 0 };
  const sceneMs = session.elapsedMs;
  const afterDeparture = Math.max(0, (sceneMs - departureMs) / (launchBounds.visualMs - departureMs));
  // A fixed easing curve places the drawing between two screen marks.
  const lift = afterDeparture * afterDeparture * (3 - 2 * afterDeparture);
  const plume = session.phase === "ignition" || session.phase === "departure" || session.phase === "ascending"
    ? Math.min(1, (sceneMs - countdownMs + 240) / 480) : 0;
  return { lift, plume, sceneMs };
}
