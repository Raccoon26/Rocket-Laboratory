import { useId, useMemo, useRef, useState } from "react";
import { historyExterior, historyFacility, matchingRuns, missionTotals, serviceKinds, vehicleHistoryLimits }
  from "@rocket-laboratory/contracts/vehicle-history";
import type { MissionRecord, ServiceKind, ServiceRequest, VehicleHistory } from "@rocket-laboratory/contracts/vehicle-history";
import type { LinkedRun } from "@rocket-laboratory/contracts/science-link";
import type { VehicleDesign, VehicleIssue } from "@rocket-laboratory/contracts/vehicle";
import { assemblyText } from "@rocket-laboratory/i18n/assembly";
import { componentText } from "@rocket-laboratory/i18n/components";
import { launchScenarioText, launchText } from "@rocket-laboratory/i18n/launch";
import { spaceportText } from "@rocket-laboratory/i18n/spaceport";
import { vehicleHistoryText } from "@rocket-laboratory/i18n/vehicle-history";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { AnalysisDetails } from "./analysis-details";
import { ReplayDetails } from "./replay-details";
import type { AnalysisTheme } from "./analysis-panel";
import { useProductScreen, useWorkspaceHeader } from "./product-screen";
import { productText } from "@rocket-laboratory/i18n/product";
import { analysisText } from "@rocket-laboratory/i18n/analysis";
import { buildAssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";
import { PreviewCanvas } from "./project-preview";
import { ProductInspector } from "./product-inspector";
import "./vehicle-history.css";

export function historyIssue(locale: Locale, issue: VehicleIssue) {
  if (issue.path === "history.pending") return assemblyText(locale)("pending");
  return vehicleHistoryText(locale)(issue.code === "limit" ? "limit" : issue.path === "history.memo" ? "memoError" : "referenceError");
}

export function ExperimentSelector({ locale, runs, value, change }: {
  locale: Locale; runs: readonly LinkedRun[]; value: string; change: (id: string) => void;
}) {
  const text = vehicleHistoryText(locale);
  if (runs.length === 0) return <p className="help">{text("noExperiment")}</p>;
  return <label>{text("experiment")}<select value={value} onChange={event => change(event.currentTarget.value)}>
    <option value="">{text("noExperiment")}</option>
    {runs.map(run => <option key={run.id} value={run.id}>{run.record.input.modelId} · {run.id.slice(-8)}</option>)}
  </select></label>;
}

function RawSnapshot({ title, value }: { title: string; value: unknown }) {
  const [open, setOpen] = useState(false);
  return <details onToggle={event => setOpen(event.currentTarget.open)}><summary>{title}</summary>
    {open && <pre tabIndex={0} aria-label={title}>{JSON.stringify(value, null, 2)}</pre>}</details>;
}

function ExperimentDetails({ locale, journal, id, theme }: { locale: Locale; journal: VehicleHistory; id: string | null; theme: AnalysisTheme }) {
  const text = vehicleHistoryText(locale);
  const run = journal.experiments.find(item => item.id === id);
  return run ? <><p>{text("experiment")} · {run.record.input.modelId} v{run.record.input.modelVersion}</p>
    <RawSnapshot title={text("experimentData")} value={run.record} />
    <AnalysisDetails journal={journal} selectedRun={run.id} locale={locale} theme={theme} /></> : <p className="help">{text("noExperiment")}</p>;
}

function MissionDetails({ mission, journal, locale, theme }: { mission: MissionRecord; journal: VehicleHistory; locale: Locale; theme: AnalysisTheme }) {
  const text = vehicleHistoryText(locale);
  const port = spaceportText(locale);
  const launch = launchText(locale);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "medium" });
  const duration = new Intl.NumberFormat(locale, { style: "unit", unit: "second", maximumFractionDigits: 3 });
  const exterior = historyExterior(journal, mission.vehicle);
  const facility = historyFacility(journal, mission.facility);
  const savedScene = useMemo(() => exterior ? buildAssemblyScene(exterior) : null, [exterior]);
  const [showExterior, setShowExterior] = useState(false);
  const product = productText(locale);
  return <>
    <dl className="facts">
      <dt>{text("identity")}</dt><dd>{mission.vehicle.designId}</dd>
      <dt>{text("revision")}</dt><dd>{mission.vehicle.visualRevision}</dd>
      <dt>{text("preparedAt")}</dt><dd>{date.format(mission.preparedAt)}</dd>
      <dt>{text("recordedAt")}</dt><dd>{date.format(mission.createdAt)}</dd>
      <dt>{text("scenario")}</dt><dd>{launchScenarioText(locale, mission.scenario)}</dd>
      {mission.previousMissionId && <><dt>{text("previous")}</dt><dd>{mission.previousMissionId}</dd></>}
      {mission.reuseAfterId && <><dt>{text("reuseAfter")}</dt><dd>{mission.reuseAfterId}</dd></>}
      {exterior && <><dt>{text("parts")}</dt><dd>{exterior.visual.parts.filter(part => part.appearance).length}</dd></>}
      {facility && <><dt>{text("environment")}</dt><dd>{facility.name} · {port(facility.environment.terrain)} · {port(facility.environment.daylight)}
        {" · "}{port(facility.environment.sky)}</dd></>}
    </dl>
    <p className="help">{launch("fictionalSource")}</p>
    <ol className="vehicle-history-events" aria-label={launch("timeline")}>
      {mission.events.map(event => <li key={event.id}><span>{event.kind === "held" ? port("paused") : event.kind === "resumed" ? port("resumed")
        : event.kind === "event-limit" ? port("eventLimit") : launch(event.kind === "display-error" ? "displayError" : event.kind)}</span>
      {" · "}{duration.format(event.sceneMs / 1000)}{event.partId && <> · {event.partId}</>}{event.facilityId && <> · {event.facilityId}</>}</li>)}
    </ol>
    {savedScene && <details onToggle={event => setShowExterior(event.currentTarget.open)}><summary>{product("shapePreview")}</summary>
      {showExterior && <div className="project-preview"><PreviewCanvas value={{ scene: savedScene, view: "side" }} locale={locale} /></div>}
    </details>}
    {exterior && <RawSnapshot title={text("exterior")} value={exterior} />}
    {facility && <RawSnapshot title={text("environment")} value={facility} />}
    <ReplayDetails key={mission.id} mission={mission} journal={journal} locale={locale} theme={theme} />
    <ExperimentDetails locale={locale} journal={journal} id={mission.experimentId} theme={theme} />
  </>;
}

function ServiceForm({ locale, design, labelPart, runs, missions, submit }: {
  locale: Locale; design: VehicleDesign; labelPart?: ((id: string, name: string) => string) | undefined;
  runs: readonly LinkedRun[]; missions: readonly MissionRecord[]; submit: (request: ServiceRequest) => VehicleIssue | null;
}) {
  const text = vehicleHistoryText(locale);
  const [kind, setKind] = useState<ServiceKind>("inspection");
  const [memo, setMemo] = useState("");
  const [part, setPart] = useState("");
  const [mission, setMission] = useState("");
  const [experiment, setExperiment] = useState("");
  const [error, setError] = useState<VehicleIssue | null>(null);
  const [saved, setSaved] = useState(false);
  const memoError = error?.path === "history.memo";
  const errorId = useId();
  const parts = design.visual.parts.filter(item => item.appearance);
  const selectedPart = parts.some(item => item.id === part) ? part : "";
  const selectedExperiment = runs.some(run => run.id === experiment) ? experiment : "";
  return <form className="vehicle-history-form" onSubmit={event => {
    event.preventDefault();
    const issue = submit({ kind, memo: memo.trim(), partId: selectedPart || null, missionId: mission || null,
      experiment: runs.find(run => run.id === selectedExperiment) ?? null });
    setError(issue);
    setSaved(!issue);
    if (!issue) { setMemo(""); if (kind === "replacement") { setPart(""); setExperiment(""); } }
  }}>
    <label>{text("serviceMethod")}<select value={kind} onChange={event => { setKind(event.currentTarget.value as ServiceKind); setSaved(false); }}>
      {serviceKinds.map(item => <option value={item} key={item}>{text(item)}</option>)}
    </select></label>
    <label>{text("relatedPart")}<select required={kind === "replacement"} value={selectedPart} onChange={event => setPart(event.currentTarget.value)}>
      <option value="">{text("none")}</option>
      {parts.map(item => <option key={item.id} value={item.id}>{labelPart?.(item.id, item.name) ??
        (item.id === item.name ? componentText(locale)(`part.${item.kind}`) : item.name)}</option>)}
    </select></label>
    <label>{text("relatedMission")}<select value={mission} onChange={event => setMission(event.currentTarget.value)}>
      <option value="">{text("none")}</option>
      {missions.map(item => <option key={item.id} value={item.id}>{launchScenarioText(locale, item.scenario)} · {item.id.slice(-8)}</option>)}
    </select></label>
    <ExperimentSelector locale={locale} runs={runs} value={selectedExperiment} change={setExperiment} />
    <label>{text("memo")}<textarea value={memo} maxLength={vehicleHistoryLimits.memo} rows={2}
      aria-invalid={memoError || undefined} aria-describedby={memoError ? errorId : undefined} onChange={event => setMemo(event.currentTarget.value)} /></label>
    {kind === "replacement" && <p className="help">{text("replaceHelp")}</p>}
    <button type="submit">{text("save")}</button>
    {error && <p role="alert" id={errorId}>{historyIssue(locale, error)}</p>}
    {saved && <p role="status">{text("saved")}</p>}
  </form>;
}

export function VehicleHistoryPanel({ locale, design, name, journal, records = [], submit, labelPart, restore, theme }: {
  theme: AnalysisTheme;
  locale: Locale; design: VehicleDesign; name: string; journal: VehicleHistory; records?: readonly LinkedRun[];
  submit?: (request: ServiceRequest) => VehicleIssue | null; labelPart?: (id: string, name: string) => string;
  restore?: (missionId: string) => VehicleIssue | null;
}) {
  const text = vehicleHistoryText(locale);
  const launch = launchText(locale);
  const [selection, setSelection] = useState<string | null>(null);
  const id = selection ?? design.designId;
  const active = id === design.designId;
  const stored = journal.vehicles.find(item => item.designId === id);
  const selected = active || stored === undefined ? design : stored;
  const missions = stored?.missions ?? [];
  const counts = missionTotals(missions);
  const number = new Intl.NumberFormat(locale);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const runs = useMemo(() => matchingRuns(records, design), [records, design]);
  const [openMission, setOpenMission] = useState<string | null>(null);
  const detailSheet = useRef<HTMLDialogElement>(null);
  const [restoration, setRestoration] = useState<{ id: string; issue: VehicleIssue | null } | null>(null);
  const screen = useProductScreen();
  const workspace = useWorkspaceHeader() && screen === "history";
  function result(item: MissionRecord) {
    return item.outcome === "event-limit" ? spaceportText(locale)("eventLimit")
      : launch(item.outcome === "display-error" ? "displayError" : item.outcome);
  }
  const serviceEntries = stored?.service.length ? <ul className="vehicle-history-list">{stored.service.toReversed().map(item =>
      <li key={item.id} data-service-kind={item.kind} data-service-before={item.beforeRevision} data-service-after={item.afterRevision}>
        <details><summary>{text(item.kind)} · {date.format(item.createdAt)}</summary>
          {item.memo && <p>{item.memo}</p>}
          <dl className="facts">
            <dt>{text("before")}</dt><dd>{number.format(item.beforeRevision)} {item.partId ?? ""}</dd>
            <dt>{text("after")}</dt><dd>{number.format(item.afterRevision)} {item.replacementId ?? ""}</dd>
            {item.missionId && <><dt>{text("relatedMission")}</dt><dd>{item.missionId}</dd></>}
          </dl>
          {item.experimentId && <ExperimentDetails locale={locale} journal={journal} id={item.experimentId} theme={theme} />}
        </details>
      </li>)}</ul> : <p className="help">{text("none")}</p>;
  const product = productText(locale);
  const serviceEditor = active && submit && <ServiceForm key={selected.designId} locale={locale} design={design} labelPart={labelPart}
    runs={runs} missions={missions} submit={submit} />;
  const missionDetail = (item: MissionRecord) => <>
    <MissionDetails mission={item} journal={journal} locale={locale} theme={theme} />
    {active && restore && <button type="button" onClick={() => setRestoration({ id: item.id, issue: restore(item.id) })}>{text("restore")}</button>}
    {restoration?.id === item.id && (restoration.issue
      ? <p role="alert">{historyIssue(locale, restoration.issue)}</p> : <p role="status">{text("restored")}</p>)}
  </>;
  const mission = missions.find(item => item.id === openMission) ?? (workspace ? missions.at(-1) : undefined);
  const vehicleChoice = journal.vehicles.some(item => item.designId !== design.designId) && <label>{text("chooseVehicle")}
    <select value={active ? "" : id} onChange={event => { setSelection(event.currentTarget.value || null); setOpenMission(null); }}>
      <option value="">{text("current")} · {name}</option>
      {journal.vehicles.filter(item => item.designId !== design.designId).map(item =>
        <option key={item.designId} value={item.designId}>{item.name} · {item.identifier || item.designId.slice(-8)}</option>)}
    </select></label>;
  if (workspace) return <section className="vehicle-history product-history" aria-label={text("history")}>
    <div className="mission-cards history-summary">
      <div><span>{text("current")}</span><strong>{active ? name : selected.name}</strong><small>{selected.designId}</small></div>
      <div><span>{text("missions")}</span><strong data-history-total="missions">{number.format(counts.missions)}</strong></div>
      <div><span>{text("recoveries")}</span><strong data-history-total="recoveries">{number.format(counts.recoveries)}</strong></div>
    </div>
    {vehicleChoice}
    <div className="history-workspace">
      <div className="history-main">
        <section className="panel history-missions" aria-label={text("missions")}>
          <h2>{text("missions")}</h2>
          <p data-history-vehicle={selected.designId} data-history-revision={selected.visualRevision}>
            {text("revision")} · {number.format(selected.visualRevision)}{selected.identifier && " · " + selected.identifier}</p>
          {missions.length > 0 ? <div className="history-table" tabIndex={0} role="region" aria-label={text("missions")}>
            <table>
              <thead><tr>{(["scenario", "recordedAt", "revision"] as const).map(key =>
                <th key={key} scope="col">{text(key)}</th>)}<th scope="col">{analysisText(locale)("status")}</th></tr></thead>
              <tbody>{missions.toReversed().map(item => <tr key={item.id} data-mission-id={item.id} data-mission-revision={item.vehicle.visualRevision}
                data-selected={item.id === mission?.id || undefined}>
                <th scope="row"><button type="button" aria-pressed={item.id === mission?.id} onClick={() => {
                  setOpenMission(item.id);
                  if (detailSheet.current && !detailSheet.current.open) detailSheet.current.showModal();
                }}>{launchScenarioText(locale, item.scenario)}</button></th>
                <td><time dateTime={new Date(item.createdAt).toISOString()}>{date.format(item.createdAt)}</time></td>
                <td>{number.format(item.vehicle.visualRevision)}</td><td>{result(item)}</td>
              </tr>)}</tbody>
            </table>
          </div> : <p>{product("noMissions")}</p>}
        </section>
        <section className="panel history-service" aria-label={text("service")}>
          <h2>{text("service")}</h2>{serviceEntries}
          {serviceEditor && <details><summary>{product("recordService")}</summary>{serviceEditor}</details>}
        </section>
        <AnalysisDetails locale={locale} theme={theme} journal={journal} records={records}
          selectMission={item => {
            const owner = journal.vehicles.find(vehicle => vehicle.missions.some(value => value.id === item));
            if (owner) { setSelection(owner.designId === design.designId ? null : owner.designId); setOpenMission(item); }
          }} />
      </div>
      {mission && <ProductInspector locale={locale} name={product("missionDetail")} sheet dialogRef={detailSheet}>
        <div className="history-detail" key={mission.id}><h2>{launchScenarioText(locale, mission.scenario)}</h2>
          {missionDetail(mission)}
        </div>
      </ProductInspector>}
    </div>
  </section>;
  return <section className="vehicle-history" aria-label={text("history")}>
    <p className="help">{text("session")}</p>
    {vehicleChoice}
    <h3>{text(active ? "current" : "past")} · {active ? name : selected.name}</h3>
    <dl className="facts history-facts" data-history-vehicle={selected.designId} data-history-revision={selected.visualRevision}>
      <dt>{text("identity")}</dt><dd>{selected.designId}</dd>
      <dt>{assemblyText(locale)("identifier")}</dt><dd>{selected.identifier || text("none")}</dd>
      <dt>{text("revision")}</dt><dd>{number.format(selected.visualRevision)}</dd>
      <dt>{text("first")}</dt><dd>{stored?.firstUsedAt == null ? text("none") : date.format(stored.firstUsedAt)}</dd>
      <dt>{text("missions")}</dt><dd data-history-total="missions">{number.format(counts.missions)}</dd>
      <dt>{text("launches")}</dt><dd data-history-total="launches">{number.format(counts.launches)}</dd>
      <dt>{text("recoveries")}</dt><dd data-history-total="recoveries">{number.format(counts.recoveries)}</dd>
      <dt>{text("reuses")}</dt><dd data-history-total="reuses">{number.format(counts.reuses)}</dd>
    </dl>
    <AnalysisDetails locale={locale} theme={theme} journal={journal} records={records}
      selectMission={item => { const owner = journal.vehicles.find(vehicle => vehicle.missions.some(mission => mission.id === item));
        if (owner) { setSelection(owner.designId === design.designId ? null : owner.designId); setOpenMission(item); } }} />
    {missions.length > 0 && <ul className="vehicle-history-list">{missions.toReversed().map(item => <li key={item.id}
      data-mission-id={item.id} data-mission-revision={item.vehicle.visualRevision}>
      <button className="history-details-button" type="button" aria-expanded={openMission === item.id}
        onClick={() => setOpenMission(before => before === item.id ? null : item.id)}>
        {launchScenarioText(locale, item.scenario)} · {result(item)} · {date.format(item.createdAt)}
      </button>
      {openMission === item.id && missionDetail(item)}
    </li>)}</ul>}
    <h3>{text("service")}</h3>
    {serviceEditor}
    {serviceEntries}
  </section>;
}
