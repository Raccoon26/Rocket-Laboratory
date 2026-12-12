import { editAssembly, recordAssembly } from "./assembly-editor";
import type { AssemblyHistory } from "./assembly-editor";
import { CPU_VERSION, cpuResponse } from "./cpu";
import { isExperimentProfile, validInputSnapshot } from "./inputs";
import { launchBounds, launchDuration, launchPlaying, launchScenarios, launchSource, launchVersion } from "./launch";
import type { LaunchEvent, LaunchPhase, LaunchScenario, LaunchSession } from "./launch";
import { isRecoveryScenario } from "./recovery";
import { approvedPhysicsProfile, retainLinkedRun } from "./science-link";
import type { LinkedRun } from "./science-link";
import { decodeSpaceport, encodeSpaceport } from "./spaceport";
import type { SpaceportDesign } from "./spaceport";
import { decodeVehicle, encodeVehicle, reviseVehicle, vehicleDataValidation } from "./vehicle";
import type { VehicleDesign, VehicleReference, VehicleResult } from "./vehicle";

export const vehicleHistoryVersion = 1;
export const vehicleHistoryLimits = { vehicles: 8, missions: 16, service: 32, memo: 256, bytes: 2 * 1024 * 1024,
  entryBytes: 2048, missionBytes: 256 * 1024 } as const;
export const missionOutcomes = ["completed", "stopped", "canceled", "failed", "display-error", "event-limit"] as const;
export const serviceKinds = ["inspection", "maintenance", "replacement"] as const;
export type MissionOutcome = typeof missionOutcomes[number];
export type ServiceKind = typeof serviceKinds[number];

interface Identity extends VehicleReference {
  readonly name: string;
  readonly identifier: string;
}
export interface MissionRecord {
  readonly id: string;
  readonly sessionId: string;
  readonly vehicle: VehicleReference;
  readonly facility: { readonly id: string; readonly revision: number };
  readonly scenario: LaunchScenario;
  readonly source: typeof launchSource;
  readonly outcome: MissionOutcome;
  readonly preparedAt: number;
  readonly createdAt: number;
  readonly events: readonly LaunchEvent[];
  readonly experimentId: string | null;
  readonly previousMissionId: string | null;
  readonly reuseAfterId: string | null;
}
export interface ServiceRecord {
  readonly id: string;
  readonly kind: ServiceKind;
  readonly createdAt: number;
  readonly memo: string;
  readonly missionId: string | null;
  readonly experimentId: string | null;
  readonly partId: string | null;
  readonly replacementId: string | null;
  readonly beforeRevision: number;
  readonly afterRevision: number;
}
export interface VehicleHistoryEntry extends Identity {
  readonly firstUsedAt: number | null;
  readonly missions: readonly MissionRecord[];
  readonly service: readonly ServiceRecord[];
}
export interface VehicleHistory {
  readonly version: typeof vehicleHistoryVersion;
  readonly vehicles: readonly VehicleHistoryEntry[];
  readonly exteriors: readonly VehicleDesign[];
  readonly facilities: readonly SpaceportDesign[];
  readonly experiments: readonly LinkedRun[];
  /** Charged bytes for retained immutable records, including the reserved identity space. */
  readonly bytes: number;
}

const { checked, fail, freeze, id, integer, label, record, oneOf } = vehicleDataValidation;
const encoder = new TextEncoder();
const jsonBytes = (item: unknown) => encoder.encode(JSON.stringify(item)).byteLength;
const charge = (item: unknown) => JSON.stringify(item).length * 2;
const validTime = (time: number) => integer(time, 0, 8_640_000_000_000_000, "history.time");
const reference = ({ designId, visualRevision }: VehicleReference): VehicleReference => ({ designId, visualRevision });
const identity = (design: VehicleDesign): Identity => ({ ...reference(design), name: design.name, identifier: design.identifier });
const sameRevision = (a: VehicleReference, b: VehicleReference) => a.designId === b.designId && a.visualRevision === b.visualRevision;

export function emptyVehicleHistory(): VehicleHistory {
  return freeze({ version: vehicleHistoryVersion, vehicles: [], exteriors: [], facilities: [], experiments: [], bytes: 0 });
}

export function missionOutcome(phase: LaunchPhase): MissionOutcome | null {
  return (missionOutcomes as readonly LaunchPhase[]).includes(phase) ? phase as MissionOutcome : null;
}

const hasEvent = (events: readonly LaunchEvent[], kind: LaunchEvent["kind"]) => events.some(event => event.kind === kind);
const launched = (mission: Pick<MissionRecord, "scenario" | "events">) => !isRecoveryScenario(mission.scenario) && hasEvent(mission.events, "departure");
const recovered = (mission: Pick<MissionRecord, "events">) => hasEvent(mission.events, "recovery-contact") && hasEvent(mission.events, "recovery-secured");

export function missionTotals(missions: readonly MissionRecord[]) {
  return { missions: missions.length, launches: missions.filter(launched).length, recoveries: missions.filter(recovered).length,
    reuses: missions.filter(mission => mission.reuseAfterId !== null).length };
}

export function historyExterior(history: VehicleHistory, vehicle: VehicleReference) {
  return history.exteriors.find(exterior => sameRevision(exterior, vehicle));
}

export function historyFacility(history: VehicleHistory, facility: MissionRecord["facility"]) {
  return history.facilities.find(item => item.id === facility.id && item.revision === facility.revision);
}

export function restoreMissionExterior(history: VehicleHistory, assembly: AssemblyHistory, missionId: string): VehicleResult<AssemblyHistory> {
  const design = assembly.present;
  const mission = history.vehicles.find(item => item.designId === design.designId)?.missions.find(item => item.id === missionId);
  const captured = mission && historyExterior(history, mission.vehicle);
  if (!captured) return { ok: false, issue: { code: "identifier", path: "history.exterior" } };
  if (JSON.stringify(captured.visual) === JSON.stringify(design.visual)) return { ok: true, value: assembly };
  const version = design.version === 2 || captured.version === 2 ? 2 : 1;
  const revised = reviseVehicle({ ...design, version }, { visual: captured.visual });
  return revised.ok ? recordAssembly(assembly, revised.value) : revised;
}

export function matchingRuns(runs: readonly LinkedRun[], vehicle: VehicleReference) {
  return runs.filter(run => sameRevision(run.record.vehicle, vehicle));
}

function existing(history: VehicleHistory, design: VehicleDesign): VehicleHistoryEntry {
  const found = history.vehicles.find(vehicle => vehicle.designId === design.designId);
  if (found) return design.visualRevision >= found.visualRevision ? { ...found, ...identity(design) } : found;
  if (history.vehicles.length >= vehicleHistoryLimits.vehicles) return fail("limit", "history.vehicles");
  return { ...identity(design), firstUsedAt: null, missions: [], service: [] };
}

export function refreshVehicleHistory(history: VehicleHistory, design: VehicleDesign): VehicleHistory {
  const current = history.vehicles.find(item => item.designId === design.designId);
  if (!current || design.visualRevision <= current.visualRevision) return history;
  const valid = encodeVehicle(design);
  if (!valid.ok) return history;
  return Object.freeze({ ...history, vehicles: Object.freeze(history.vehicles.map(item =>
    item === current ? Object.freeze({ ...item, ...identity(design) }) : item)) });
}

function savedExterior(history: VehicleHistory, design: VehicleDesign) {
  const wire = encodeVehicle(design);
  if (!wire.ok) return fail(wire.issue.code, wire.issue.path);
  const previous = historyExterior(history, design);
  if (previous && JSON.stringify(previous) !== wire.value) return fail("duplicate", "history.exterior");
  return previous ? undefined : freeze(JSON.parse(wire.value) as VehicleDesign);
}

function savedFacility(history: VehicleHistory, design: SpaceportDesign) {
  const wire = encodeSpaceport(design);
  if (!wire.ok) return fail(wire.issue.code, wire.issue.path);
  const previous = historyFacility(history, design);
  if (previous && JSON.stringify(previous) !== wire.value) return fail("duplicate", "history.facility");
  return previous ? undefined : freeze(JSON.parse(wire.value) as SpaceportDesign);
}

function savedExperiment(history: VehicleHistory, experiment: LinkedRun | null, vehicle: VehicleReference) {
  if (!experiment) return undefined;
  const { record: source, id: runId } = experiment;
  id(runId, "history.experiment.id");
  id(experiment.linkId, "history.experiment.linkId");
  integer(experiment.linkRevision, 1, 0xffff_ffff, "history.experiment.revision");
  integer(experiment.linkedVisualRevision, 1, vehicle.visualRevision, "history.experiment.linkedRevision");
  if (!sameRevision(source.vehicle, vehicle) || !validInputSnapshot(source.input) || !isExperimentProfile(source.input.profile)) {
    return fail("identifier", "history.experiment");
  }
  const approved = approvedPhysicsProfile({ snapshot: source.input, verification: "LIMITED", warnings: ["LIMITED_SCOPE"] });
  if (!approved.ok) return fail(approved.issue.code, approved.issue.path);
  const result = source.outcome;
  if (typeof result.forced !== "boolean" || (result.forced && result.state === "COMPLETED") ||
    !cpuResponse({ protocolVersion: CPU_VERSION, runId: result.last?.science.runId ?? runId,
      commandId: "c1", seq: 1, body: { kind: "report", result: { ...result, forced: false } } })) {
    return fail("shape", "history.experiment.outcome");
  }
  if (result.last && (result.last.education?.modelId !== source.input.modelId ||
    result.last.education.modelVersion !== source.input.modelVersion)) return fail("identifier", "history.experiment.model");
  const allowed = retainLinkedRun([], experiment);
  if (!allowed.ok) return fail(allowed.issue.code, allowed.issue.path);
  const previous = history.experiments.find(run => run.id === runId);
  if (previous && JSON.stringify(previous) !== JSON.stringify(experiment)) return fail("duplicate", "history.experiment.id");
  return previous ? undefined : freeze(structuredClone(experiment));
}

function append(history: VehicleHistory, entry: VehicleHistoryEntry, item: MissionRecord | ServiceRecord,
  exteriors: readonly VehicleDesign[], facility: SpaceportDesign | undefined, experiment: LinkedRun | undefined) {
  const row = Object.freeze(entry);
  const reserve = history.vehicles.some(vehicle => vehicle.designId === row.designId) ? 0 : vehicleHistoryLimits.entryBytes;
  const payloads = [item, ...exteriors, facility, experiment].filter(value => value !== undefined);
  const bytes = history.bytes + reserve + payloads.reduce((total, value) => total + charge(value) + 16, 0);
  if (bytes > vehicleHistoryLimits.bytes) return fail("limit", "history.bytes");
  return Object.freeze({ ...history, bytes, vehicles: Object.freeze([...history.vehicles.filter(vehicle => vehicle.designId !== row.designId), row]),
    exteriors: exteriors.length ? Object.freeze([...history.exteriors, ...exteriors]) : history.exteriors,
    facilities: facility ? Object.freeze([...history.facilities, facility]) : history.facilities,
    experiments: experiment ? Object.freeze([...history.experiments, experiment]) : history.experiments });
}

function validateEvents(session: Pick<LaunchSession, "id" | "phase" | "scenario" | "events" | "elapsedMs">, design: VehicleDesign, facility: SpaceportDesign) {
  const { events } = session;
  if (events.length > launchBounds.events || jsonBytes(events) > launchBounds.eventBytes) return fail("limit", "history.events");
  if (events[0]?.kind !== "preparing" || events.at(-1)?.kind !== session.phase ||
    events.at(-1)?.sceneMs !== session.elapsedMs) return fail("shape", "history.events");
  let previous = 0;
  for (const [index, event] of events.entries()) {
    record(event, "history.event", ["id", "sessionId", "version", "source", "sequence", "kind", "sceneMs"], ["reason", "partId", "facilityId"]);
    const phase = event.kind;
    if (phase !== "preparing" && phase !== "ready" && phase !== "held" && phase !== "resumed" && !launchPlaying(phase) && !missionOutcome(phase)) {
      return fail("shape", "history.event.kind");
    }
    if (event.id !== session.id + "/" + (index + 1) || event.sequence !== index + 1 || event.sessionId !== session.id ||
      event.version !== launchVersion || event.source !== launchSource) return fail("identifier", "history.event");
    integer(event.sceneMs, previous, launchDuration(session.scenario), "history.event.time");
    previous = event.sceneMs;
    if (event.partId !== undefined && !design.visual.parts.some(part => part.id === event.partId)) return fail("parent", "history.event.part");
    if (event.facilityId !== undefined && !facility.facilities.some(item => item.id === event.facilityId)) return fail("parent", "history.event.facility");
    if (event.reason !== undefined && (phase !== "failed" || event.reason !== session.scenario ||
      !["ignition-failed", "departure-failed", "deployment-failed", "recovery-failed"].includes(event.reason))) return fail("shape", "history.event.reason");
  }
}

export function recordMission(history: VehicleHistory, session: LaunchSession, experiment: LinkedRun | null = null,
  now = Date.now()): VehicleResult<VehicleHistory> {
  return checked(() => {
    if (history.version !== vehicleHistoryVersion) return fail("version", "history");
    id(session.id, "history.session");
    if (history.vehicles.some(vehicle => vehicle.missions.some(mission => mission.sessionId === session.id))) return history;
    const design = session.vehicle.design;
    const facility = session.setup?.spaceport.design;
    const outcome = missionOutcome(session.phase);
    if (!outcome || !facility || !sameRevision(design, session.vehicle.scene) || !launchScenarios.includes(session.scenario)) {
      return fail("shape", "history.mission");
    }
    const exterior = savedExterior(history, design);
    const site = savedFacility(history, facility);
    validateEvents(session, design, facility);
    validTime(now);
    validTime(session.preparedAt);
    const entry = existing(history, design);
    if (entry.missions.length >= vehicleHistoryLimits.missions) return fail("limit", "history.missions");
    const science = savedExperiment(history, experiment, design);
    const previousRecovery = entry.missions.findLast(recovered);
    const mission = freeze<MissionRecord>({
      id: session.id, sessionId: session.id, vehicle: reference(design), facility: { id: facility.id, revision: facility.revision },
      source: launchSource, scenario: session.scenario, outcome, preparedAt: session.preparedAt, createdAt: now,
      events: structuredClone(session.events), experimentId: experiment?.id ?? null, previousMissionId: entry.missions.at(-1)?.id ?? null,
      reuseAfterId: launched(session) && previousRecovery && !entry.missions.some(item => item.reuseAfterId === previousRecovery.id)
        ? previousRecovery.id : null,
    });
    if (charge(mission) + charge(design) + charge(facility) + (experiment ? charge(experiment) : 0) > vehicleHistoryLimits.missionBytes) {
      return fail("limit", "history.missionBytes");
    }
    const firstUsedAt = hasEvent(mission.events, "countdown")
      ? Math.min(entry.firstUsedAt ?? mission.preparedAt, mission.preparedAt) : entry.firstUsedAt;
    return append(history, { ...entry, firstUsedAt, missions: Object.freeze([...entry.missions, mission]) }, mission,
      exterior ? [exterior] : [], site, science);
  });
}

export interface ServiceRequest {
  readonly kind: ServiceKind;
  readonly memo: string;
  readonly missionId: string | null;
  readonly partId: string | null;
  readonly experiment: LinkedRun | null;
}

export function recordService(history: VehicleHistory, assembly: AssemblyHistory, request: ServiceRequest,
  now = Date.now()): VehicleResult<{ readonly history: VehicleHistory; readonly assembly: AssemblyHistory; readonly entry: ServiceRecord }> {
  return checked(() => {
    if (history.version !== vehicleHistoryVersion) return fail("version", "history");
    const design = assembly.present;
    const exterior = savedExterior(history, design);
    const owner = existing(history, design);
    if (owner.visualRevision > design.visualRevision) return fail("identifier", "history.service.revision");
    if (owner.service.length >= vehicleHistoryLimits.service) return fail("limit", "history.service");
    oneOf(request.kind, serviceKinds, "history.service.kind");
    label(request.memo, vehicleHistoryLimits.memo, "history.memo", request.kind === "replacement");
    validTime(now);
    if (request.missionId !== null && !owner.missions.some(item => item.id === request.missionId)) return fail("identifier", "history.service.mission");
    if (request.partId !== null && !design.visual.parts.some(part => part.id === request.partId && part.appearance)) {
      return fail("identifier", "history.service.part");
    }
    const experiment = savedExperiment(history, request.experiment, design);
    let next = assembly;
    let replacementId: string | null = null;
    let replacement: VehicleDesign | undefined;
    if (request.kind === "replacement") {
      if (request.partId === null) return fail("identifier", "history.service.part");
      const edited = editAssembly(design, { type: "replace", id: request.partId });
      if (!edited.ok) return fail(edited.issue.code, edited.issue.path);
      const accepted = recordAssembly(assembly, edited.value.design);
      if (!accepted.ok) return fail(accepted.issue.code, accepted.issue.path);
      next = accepted.value;
      replacementId = edited.value.selection![0]!;
      replacement = savedExterior(history, next.present);
    }
    const entry = Object.freeze({ id: crypto.randomUUID(), createdAt: now, kind: request.kind, memo: request.memo,
      missionId: request.missionId, partId: request.partId, experimentId: request.experiment?.id ?? null,
      beforeRevision: design.visualRevision, afterRevision: next.present.visualRevision, replacementId });
    const saved = append(history, { ...owner, ...identity(next.present), service: Object.freeze([...owner.service, entry]) },
      entry, [exterior, replacement].filter(value => value !== undefined), undefined, experiment);
    return { history: saved, assembly: next, entry };
  });
}

function unwrap<T>(value: VehicleResult<T>): T {
  return value.ok ? value.value : fail(value.issue.code, value.issue.path);
}

export function validateLinkedRun(raw: unknown): VehicleResult<LinkedRun> {
  return checked(() => {
    const source = record(raw, "record", ["id", "linkId", "linkRevision", "linkedVisualRevision", "record"]);
    const captured = record(source.record, "record.data", ["vehicle", "input", "outcome"]);
    const ref = record(captured.vehicle, "record.vehicle", ["designId", "visualRevision"]);
    id(ref.designId, "record.vehicle.id");
    integer(ref.visualRevision, 1, 0xffff_ffff, "record.vehicle.revision");
    record(captured.outcome, "record.outcome", ["state", "last", "error", "forced"]);
    const run = raw as LinkedRun;
    return savedExperiment(emptyVehicleHistory(), run, run.record.vehicle)!;
  });
}

export function readVehicleHistory(raw: unknown): VehicleResult<VehicleHistory> {
  return checked(() => {
    const path = "history";
    const row = record(raw, path, ["version", "vehicles", "exteriors", "facilities", "experiments", "bytes"]);
    if (row.version !== vehicleHistoryVersion) return fail("version", path);
    const { list } = vehicleDataValidation;
    const history = raw as VehicleHistory;
    const exteriors = list(row.exteriors, 768, path).map(item => unwrap(decodeVehicle(JSON.stringify(item))));
    const facilities = list(row.facilities, 128, path).map(item => unwrap(decodeSpaceport(JSON.stringify(item))));
    const experiments = list(row.experiments, 384, path).map(item => unwrap(validateLinkedRun(item)));
    const distinct = (keys: readonly string[]) => { if (new Set(keys).size !== keys.length) fail("duplicate", path); };
    distinct(exteriors.map(item => item.designId + "/" + item.visualRevision));
    distinct(facilities.map(item => item.id + "/" + item.revision));
    distinct(experiments.map(item => item.id));
    const payloads: unknown[] = [...exteriors, ...facilities, ...experiments];
    const allMissionIds: string[] = [], allServiceIds: string[] = [];
    list(row.vehicles, vehicleHistoryLimits.vehicles, path);
    for (const vehicle of history.vehicles) {
      record(vehicle, path, ["designId", "visualRevision", "name", "identifier", "firstUsedAt", "missions", "service"]);
      id(vehicle.designId, path);
      integer(vehicle.visualRevision, 1, 0xffff_ffff, path);
      label(vehicle.name, 80, path);
      label(vehicle.identifier, 80, path, true);
      list(vehicle.missions, vehicleHistoryLimits.missions, path);
      list(vehicle.service, vehicleHistoryLimits.service, path);
      const prior = new Map<string, MissionRecord>();
      let first: number | null = null;
      for (const mission of vehicle.missions) {
        record(mission, path, ["id", "sessionId", "vehicle", "facility", "scenario", "source", "outcome", "preparedAt",
          "createdAt", "events", "experimentId", "previousMissionId", "reuseAfterId"]);
        record(mission.vehicle, path, ["designId", "visualRevision"]);
        record(mission.facility, path, ["id", "revision"]);
        id(mission.id, path);
        validTime(mission.preparedAt);
        validTime(mission.createdAt);
        oneOf(mission.scenario, launchScenarios, path);
        oneOf(mission.outcome, missionOutcomes, path);
        list(mission.events, launchBounds.events, path);
        const design = historyExterior(history, mission.vehicle);
        const facility = historyFacility(history, mission.facility);
        if (!design || !facility || mission.id !== mission.sessionId || mission.source !== launchSource ||
          design.designId !== vehicle.designId || design.visualRevision > vehicle.visualRevision ||
          mission.previousMissionId !== ([...prior.keys()].at(-1) ?? null)) return fail("identifier", path + ".mission");
        const reuse = mission.reuseAfterId && prior.get(mission.reuseAfterId);
        if (mission.reuseAfterId !== null && (!reuse || !launched(mission) || !recovered(reuse) ||
          [...prior.values()].some(item => item.reuseAfterId === mission.reuseAfterId))) return fail("identifier", path + ".reuse");
        validateEvents({ id: mission.sessionId, phase: mission.outcome, scenario: mission.scenario, events: mission.events,
          elapsedMs: mission.events.at(-1)?.sceneMs ?? -1 }, design, facility);
        const experiment = experiments.find(item => item.id === mission.experimentId);
        if (mission.experimentId !== null && (!experiment || !sameRevision(experiment.record.vehicle, design))) return fail("identifier", path + ".experiment");
        if (hasEvent(mission.events, "countdown")) first = Math.min(first ?? mission.preparedAt, mission.preparedAt);
        allMissionIds.push(mission.id);
        payloads.push(mission);
        prior.set(mission.id, mission);
      }
      if (vehicle.firstUsedAt !== first) return fail("shape", path + ".firstUsedAt");
      for (const service of vehicle.service) {
        record(service, path, ["id", "kind", "createdAt", "memo", "missionId", "experimentId", "partId", "beforeRevision",
          "afterRevision", "replacementId"]);
        id(service.id, path);
        oneOf(service.kind, serviceKinds, path);
        label(service.memo, vehicleHistoryLimits.memo, path, service.kind === "replacement");
        validTime(service.createdAt);
        const design = historyExterior(history, { designId: vehicle.designId, visualRevision: service.beforeRevision });
        const replacement = historyExterior(history, { designId: vehicle.designId, visualRevision: service.afterRevision });
        const experiment = experiments.find(item => item.id === service.experimentId);
        if (!design || !replacement || service.afterRevision > vehicle.visualRevision ||
          (service.missionId !== null && !prior.has(service.missionId)) ||
          (service.experimentId !== null && (!experiment || !sameRevision(experiment.record.vehicle, design))) ||
          (service.partId !== null && !design.visual.parts.some(part => part.id === service.partId && part.appearance))) {
          return fail("identifier", path + ".service");
        }
        if (service.kind === "replacement" ? (!service.partId || service.afterRevision !== service.beforeRevision + 1 ||
          !replacement.visual.parts.some(part => part.id === service.replacementId)) :
          (service.replacementId !== null || service.afterRevision !== service.beforeRevision)) return fail("shape", path + ".service.revision");
        allServiceIds.push(service.id);
        payloads.push(service);
      }
    }
    distinct(history.vehicles.map(item => item.designId));
    distinct(allMissionIds);
    distinct(allServiceIds);
    const bytes = history.vehicles.length * vehicleHistoryLimits.entryBytes + payloads.reduce<number>((total, item) => total + charge(item) + 16, 0);
    if (bytes > vehicleHistoryLimits.bytes || row.bytes !== bytes) return fail("limit", path + ".bytes");
    return history;
  });
}
