import { cameraAt, fictionAt, fictionReplay, scienceAt, scienceReplay } from "@rocket-laboratory/contracts/replay";
import type { CameraTrack, FictionReplay, ScienceReplay } from "@rocket-laboratory/contracts/replay";
import type { CameraContext, CameraIntent } from "@rocket-laboratory/contracts/camera";
import type { Snapshot } from "@rocket-laboratory/contracts/cpu";
import { resolveCamera } from "@rocket-laboratory/contracts/camera";
import { captureLaunchVehicle, launchMoment } from "@rocket-laboratory/contracts/launch";
import type { LaunchDisplay, LaunchPhase, LaunchSession } from "@rocket-laboratory/contracts/launch";
import { captureRecovery, isRecoveryScenario } from "@rocket-laboratory/contracts/recovery";
import type { RenderSettings } from "@rocket-laboratory/contracts/render";
import { captureSpaceport } from "@rocket-laboratory/contracts/spaceport";
import { quantity } from "@rocket-laboratory/contracts/telemetry";
import type { AnalysisRun } from "@rocket-laboratory/contracts/telemetry";
import { historyExterior, historyFacility } from "@rocket-laboratory/contracts/vehicle-history";
import type { MissionRecord, VehicleHistory } from "@rocket-laboratory/contracts/vehicle-history";
import { analysisText } from "@rocket-laboratory/i18n/analysis";
import { experimentText } from "@rocket-laboratory/i18n/experiments";
import { launchText } from "@rocket-laboratory/i18n/launch";
import { replayText } from "@rocket-laboratory/i18n/replay";
import { spaceportText } from "@rocket-laboratory/i18n/spaceport";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { vehicleHistoryText } from "@rocket-laboratory/i18n/vehicle-history";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import type { CanvasRenderer } from "@rocket-laboratory/render-2d";
import { launchCameraContext, sceneFrame } from "./camera-targets";
import { educationFrame, renderSnapshot } from "./render-experiment";

export type ReplaySource =
  { readonly kind: "science"; readonly run: AnalysisRun; readonly record: ScienceReplay; readonly frame: string } |
  { readonly kind: "fiction"; readonly record: FictionReplay; readonly session: LaunchSession | null; readonly frame: string };

export function fromAnalysis(run: AnalysisRun): ReplaySource {
  return { kind: "science", run, record: scienceReplay(run), frame: run.last?.science.frameId ?? educationFrame.frameId };
}

export function fromMission(mission: MissionRecord, journal: VehicleHistory, settings: RenderSettings): ReplaySource {
  const record = fictionReplay(mission);
  const base = { kind: "fiction", record, frame: sceneFrame } as const;
  const exterior = historyExterior(journal, mission.vehicle);
  const facility = historyFacility(journal, mission.facility);
  if (!exterior || !facility) return { ...base, session: null };
  const vehicle = captureLaunchVehicle(exterior);
  const spaceport = captureSpaceport(facility, !isRecoveryScenario(mission.scenario));
  if (!vehicle.ok || !spaceport.ok) return { ...base, session: null };
  const recovery = isRecoveryScenario(mission.scenario) ? captureRecovery(mission.scenario, vehicle.value.scene, spaceport.value) : null;
  if (recovery && !recovery.ok) return { ...base, session: null };
  return { ...base, session: { id: mission.sessionId, preparedAt: mission.preparedAt, vehicle: vehicle.value, scenario: mission.scenario,
    phase: mission.outcome, elapsedMs: 0, held: false, events: mission.events,
    setup: { spaceport: spaceport.value, initialView: settings, ...(recovery && { recovery: recovery.value }) } } };
}

export function replayEvent(locale: Locale, kind: FictionReplay["events"][number]["value"]["kind"]) {
  const port = spaceportText(locale);
  return kind === "held" ? port("paused") : kind === "resumed" ? port("resumed") :
    kind === "event-limit" ? port("eventLimit") : launchText(locale)(kind === "display-error" ? "displayError" : kind);
}

export function replayPicture(source: ReplaySource, at: number) {
  if (source.kind === "science") return { kind: "science" as const, ...scienceAt(source.record, at) };
  const events = fictionAt(source.record, at);
  const event = events.at(-1)?.value ?? null;
  const phase = events.findLast(marker => marker.value.kind !== "held" && marker.value.kind !== "resumed")?.value.kind as LaunchPhase | undefined;
  const session = source.session;
  if (!session || !event || !phase) return { kind: "fiction" as const, display: null, event, phase: null };
  const actor = { ...session, elapsedMs: at * 1000, phase, events: events.map(marker => marker.value) };
  const display: LaunchDisplay = { moment: launchMoment(actor, true), effects: "off", facilities: true,
    ...(session.setup && { spaceport: session.setup.spaceport }) };
  return { kind: "fiction" as const, display, event, phase };
}
type Picture = ReturnType<typeof replayPicture>;

export function replayLabels(source: ReplaySource, at: number, locale: Locale, picture = replayPicture(source, at)): string[] {
  const text = replayText(locale), history = vehicleHistoryText(locale), analysis = analysisText(locale), ui = uiText(locale);
  const number = new Intl.NumberFormat(locale, { maximumSignificantDigits: 10 });
  const sec = (seconds: number) => number.format(seconds) + " s";
  const vector = (values: readonly number[]) => values.map(value => number.format(value)).join(" / ");
  const revision = source.record.vehicle;
  const name = source.kind === "science" ? experimentText(locale, source.run.input.profile) : source.session?.vehicle.design.name;
  const identifier = source.kind === "fiction" ? source.session?.vehicle.design.identifier : undefined;
  const label = [text(source.kind), name, identifier].filter(Boolean).join(" · ");
  const lines = [label, source.record.id + (revision ? " · " + history("revision") + " " + revision.visualRevision + " · " + revision.designId : "")];
  if (picture.kind === "fiction") {
    lines.push(text("sceneTime") + " · " + number.format(at * 1000) + " ms");
    if (picture.event) lines.push(replayEvent(locale, picture.event.kind) + " · " + text("ordinal") + " " + picture.event.sequence);
  } else if (source.kind === "science") {
    const { run } = source, sample = picture.sample;
    const status = sample?.science.verification;
    const verification = status ? ui(({ VALIDATED: "validated", LIMITED: "limited", EXPERIMENTAL: "experimental",
      UNVERIFIED: "unverified" } as const)[status]) : analysis("missing");
    lines.push(run.input.modelId + " v" + run.input.modelVersion + " · " + verification);
    lines.push(text("scienceTime") + " · " + sec(at) + " · " + text(picture.status));
    if (sample) {
      lines.push(text("sampleTime") + " · " + sec(sample.science.time.seconds) + " · " + text("ordinal") + " " + sample.science.time.outputSeq);
      lines.push(analysis("position") + " · " + vector(sample.science.position) + " m", analysis("velocity") + " · " + vector(sample.science.velocity) + " m/s");
      const energy = quantity(sample, "energy", "primary");
      if (energy) lines.push(analysis("energy") + " · " + vector(energy.values) + " J");
      if (sample.eventId !== null) lines.push(analysis("events") + " · " + sample.eventId);
      if (sample.interpolated) lines.push(text("interpolated"));
    }
  }
  return lines;
}

export function replayContext(source: ReplaySource, picture: Picture, reducedMotion: boolean): CameraContext {
  if (picture.kind === "fiction" && source.kind === "fiction" && picture.display && source.session)
    return { ...launchCameraContext(source.session.vehicle.scene, picture.display, picture.phase ?? undefined), reducedMotion };
  const sample = picture.kind === "science" ? picture.sample : null;
  return { frame: source.frame, reducedMotion, orbitalRecord: sample?.education?.modelId === "education.kepler-orbit",
    targets: sample ? renderSnapshot(sample).states.map(state =>
      ({ kind: "body", id: state.bodyId ?? state.stateId, position: state.position })) : [] };
}

export function replayRenderer(Renderer: typeof CanvasRenderer, canvas: HTMLCanvasElement, source: ReplaySource,
  logos: ReadonlyMap<string, CanvasImageSource>, failure: () => void) {
  const renderer = new Renderer(canvas, failure, { manual: true });
  if (!renderer.initialize()) return null;
  if (source.kind === "fiction") {
    renderer.setAssembly(source.session?.vehicle.scene ?? null);
    renderer.setAssemblyLogos(logos);
  }
  let last: Snapshot | null | undefined;
  let ready = true;
  return {
    draw(at: number, base: CameraIntent, track: CameraTrack, settings: RenderSettings, locale: Locale, reduced: boolean) {
      const picture = replayPicture(source, at);
      const plan = resolveCamera(cameraAt(track, at, base), replayContext(source, picture, reduced));
      renderer.setSettings({ ...settings, view: plan.view });
      renderer.setCameraPlan(plan);
      if (picture.kind === "fiction") renderer.setLaunchDisplay(picture.display);
      else {
        const sample = picture.sample;
        if (last !== sample) {
          last = sample;
          renderer.reset();
          if (sample) ready = renderer.begin(sample.science.runId, { ...educationFrame, frameId: sample.science.frameId }) &&
            renderer.receive(renderSnapshot(sample));
        }
        const text = uiText(locale);
        const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
        renderer.setLabels({ body: index => text("namedObject", { name: format.format(index + 1) }),
          time: value => replayText(locale)("sampleTime") + " · " + format.format(value) + " s" });
      }
      renderer.resize(canvas.width, canvas.height, 1);
      renderer.draw();
      if (!ready) { renderer.dispose(); failure(); }
      return picture;
    },
    dispose: () => renderer.dispose(),
  };
}
