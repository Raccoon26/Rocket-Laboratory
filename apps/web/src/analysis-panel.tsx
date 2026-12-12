import { lazy, Suspense, useId, useMemo, useState } from "react";
import { alignedDifferences, comparisonLimit, displayQuantity, historicalAnalysis, matchesAnalysis, metrics, points, quantity,
  runSamples, telemetryLimits } from "@rocket-laboratory/contracts/telemetry";
import type { Alignment, AnalysisRun, Metric, PlotPoint } from "@rocket-laboratory/contracts/telemetry";
import type { LinkedRun } from "@rocket-laboratory/contracts/science-link";
import type { VehicleHistory } from "@rocket-laboratory/contracts/vehicle-history";
import { analysisText } from "@rocket-laboratory/i18n/analysis";
import { experimentText, modelScopes } from "@rocket-laboratory/i18n/experiments";
import { inputText } from "@rocket-laboratory/i18n/inputs";
import { launchText } from "@rocket-laboratory/i18n/launch";
import { spaceportText } from "@rocket-laboratory/i18n/spaceport";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { vehicleHistoryText } from "@rocket-laboratory/i18n/vehicle-history";
import { translate } from "@rocket-laboratory/i18n/locale";
import { replayText } from "@rocket-laboratory/i18n/replay";
import { offlineText } from "@rocket-laboratory/i18n/offline";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { AnalysisPlot } from "./analysis-plot";
import { useAnalysisRecords } from "./analysis-session";
import { ReplayDetails } from "./replay-details";
import { productHref, useProductScreen, useWorkspaceHeader } from "./product-screen";
import { productText } from "@rocket-laboratory/i18n/product";
import { ProductInspector } from "./product-inspector";
import { fragmentParams } from "./local-address";
import "./analysis.css";

const RecordPlayer = lazy(() => import("./replay-panel"));

export type AnalysisTheme = "dark" | "light";
type Body = "primary" | "companion";
const metricKeys = Object.keys(metrics) as Metric[];
const noHistory: readonly LinkedRun[] = [];
const verification = { VALIDATED: "validated", LIMITED: "limited", EXPERIMENTAL: "experimental", UNVERIFIED: "unverified" } as const;
function runStatus(run: AnalysisRun) {
  if (run.interrupted) return "interrupted";
  if (!run.terminal) return "running";
  return run.terminal.state === "COMPLETED" ? "completed" : run.terminal.state === "CANCELLED" ? "cancelled" : "failed";
}
const sampleSize = (metric: Metric) => metric === "orientation" ? 4 :
  ["position", "velocity", "angularVelocity", "acceleration", "momentum", "angularMomentum"].includes(metric) ? 3 : 1;
const numberOf = (locale: Locale) => new Intl.NumberFormat(locale, { maximumSignificantDigits: 10 });

function RecordDetails({ run, peer, locale, report = false }: { run: AnalysisRun; peer?: AnalysisRun | undefined; locale: Locale; report?: boolean }) {
  const text = analysisText(locale), ui = uiText(locale), input = inputText(locale), history = vehicleHistoryText(locale);
  const last = run.last, state = last?.science, config = run.config;
  const first = run.samples[0];
  const diagnostics = ["energy", "rotationEnergy", "momentum", "angularMomentum"] as const;
  const drift = diagnostics.flatMap(metric => {
    const initial = first && quantity(first, metric, "primary");
    const final = last && quantity(last, metric, "primary");
    return initial && final && last !== first ? [{ metric, values: final.values.map((x, index) => x - initial.values[index]!) }] : [];
  });
  const events = runSamples(run).filter(sample => sample.eventId !== null);
  const date = run.createdAt === null ? text("missing") :
    new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "medium" }).format(run.createdAt);
  const scope = modelScopes[run.input.profile as keyof typeof modelScopes];
  return <div data-analysis-record={run.id}>
    <h4>{experimentText(locale, run.input.profile)}</h4>
    {!report && <p><a href={"./science-library.html#model=" + encodeURIComponent(run.input.modelId)}>{offlineText(locale)("library")}</a></p>}
    <dl>
      <dt>{text("run")}</dt><dd>{run.id}</dd>
      <dt>{text("runId")}</dt><dd>{run.runId ?? text("missing")}</dd>
      <dt>{ui("model")}</dt><dd>{run.input.modelId} v{run.input.modelVersion}</dd>
      <dt>{ui("verification")}</dt><dd>{state ? ui(verification[state.verification]) : text("missing")}</dd>
      <dt>{text("engine")}</dt><dd>{run.engine ?? text("missing")}</dd>
      <dt>{text("dataVersion")}</dt><dd>{run.input.version} / {state?.version ?? text("missing")}</dd>
      <dt>{text("date")}</dt><dd>{date}</dd>
      <dt>{text("status")}</dt><dd>{text(runStatus(run))} {run.terminal?.error?.fault.code}</dd>
      <dt>{text("basis")}</dt><dd>{state ? [state.frameId, state.time.epochId, state.time.scale].join(" · ") : text("missing")}</dd>
      <dt>{history("identity")}</dt><dd>{run.vehicle ? run.vehicle.designId + " · " + history("revision") + " " + run.vehicle.visualRevision : text("missing")}</dd>
    </dl>
    {scope && <p>{translate(locale, scope)}</p>}
    {report && <p>{replayText(locale)("evidence")} · SCIENTIFIC_VALIDATION.md · {run.input.modelId} v{run.input.modelVersion}</p>}
    <details open={report || undefined}><summary>{report ? replayText(locale)("input") : text("conditions")}</summary>
      <dl>
        <dt>{text("method")}</dt><dd>{config ? text(config.method) : text("missing")}</dd>
        <dt>{text("step")}</dt><dd>{config?.step ?? text("missing")}</dd>
        <dt>{text("tolerance")}</dt><dd>{config?.method === "adaptive" ? config.absolute + " / " + config.relative : text("missing")}</dd>
        {run.input.fields.map(field => {
          const other = peer?.input.fields.find(item => item.fieldId === field.fieldId);
          const difference = other?.unit === field.unit ? other.value - field.value : null;
          return <div key={field.fieldId}><dt>{input.name(field.fieldId)}</dt>
            <dd>{field.value} {field.unit}{difference !== null && <> · {text("delta")} {difference} {field.unit}</>}</dd></div>;
        })}
      </dl>
    </details>
    <details open={report || undefined}><summary>{text("diagnostics")}</summary>
      {last && <dl>
        <dt>{ui("acceptedSteps")}</dt><dd>{last.accepted}</dd>
        <dt>{text("steps")}</dt><dd>{last.attempts} / {last.rejected}</dd>
        <dt>{ui("derivatives")}</dt><dd>{last.rhs}</dd>
        <dt>{text("errors")}</dt><dd>{last.education?.componentErrors?.join(", ") ?? text("missing")}</dd>
        <dt>{text("scaledError")}</dt><dd>{last.maxAcceptedError ?? text("missing")}</dd>
        {drift.map(item => <div key={item.metric}><dt>{text(item.metric)} · {text("drift")}</dt>
          <dd>{item.values.map(v => numberOf(locale).format(v)).join(", ")} {metrics[item.metric][0]}</dd></div>)}
      </dl>}
      <p>{text("uncertainty")}</p>
    </details>
    <details open={report || undefined}><summary>{text("events")}</summary>
      {events.length ? <ul>{events.map(item => <li key={item.science.seq}>{item.eventId} · {item.science.time.seconds} s</li>)}</ul>
        : <p>{text("noEvents")}</p>}
    </details>
  </div>;
}

function SampleTable({ run, rows, secondary, metric, body, component, unit, locale, range }: {
  run: AnalysisRun; rows: readonly PlotPoint[]; secondary: readonly PlotPoint[] | null; metric: Metric; body: Body;
  component: number; unit: string; locale: Locale; range: readonly [number, number];
}) {
  const text = analysisText(locale), ui = uiText(locale), number = numberOf(locale);
  const [page, setPage] = useState(0);
  const [inspected, inspect] = useState<number | null>(null);
  const available = rows.filter(point => point.t >= range[0] && point.t <= range[1]);
  const differences = useMemo(() => secondary ? new Map(alignedDifferences(rows, secondary).map(row => [row.t, row.difference])) : null, [rows, secondary]);
  const length = Math.max(1, Math.ceil(available.length / telemetryLimits.pageRows));
  const window = Math.min(page, length - 1);
  const sample = inspected !== null ? runSamples(run).find(item => item.science.time.outputSeq === inspected) : undefined;
  const measurement = sample && quantity(sample, metric, body);
  const axes = sampleSize(metric) === 4 ? ["W", "X", "Y", "Z"] : ["X", "Y", "Z"];
  const name = text(metric) + (sampleSize(metric) === 1 ? "" : " " + axes[component]) + " (" + unit + ")";
  return <>
    <div className="analysis-table-wrap"><table className="analysis-table">
      <caption>{text("table")} · {run.id === run.runId ? run.id.slice(-8) : run.id}</caption>
      <thead><tr><th scope="col">{ui("physicsTime")} (s)</th><th scope="col">{text("sequence")}</th>
        <th scope="col">{name}</th>{differences && <th scope="col">{text("delta")}</th>}<th scope="col">{text("sample")}</th></tr></thead>
      <tbody>{available.slice(window * telemetryLimits.pageRows, (window + 1) * telemetryLimits.pageRows).map(point => {
        const delta = differences?.get(point.t);
        return <tr key={point.seq} data-analysis-sample={point.seq}>
          <td title={String(point.t)}>{number.format(point.t)}</td>
          <td>{point.seq}{point.gap && <small> · {text("gap")}</small>}</td>
          <td title={String(point.value)}>{number.format(point.value)}</td>
          {differences && <td>{delta === undefined ? text("missing") : number.format(delta)}</td>}
          <td><button type="button" aria-pressed={inspected === point.seq}
            aria-label={text("sample") + " " + point.seq} onClick={() => inspect(point.seq)}>{point.seq}</button></td>
        </tr>;
      })}</tbody>
    </table></div>
    {available.length === 0 && <p>{text("missing")}</p>}
    {differences?.size === 0 && <p>{text("noCommon")}</p>}
    {length > 1 && <div className="analysis-navigation">
      <button type="button" disabled={window <= 0} onClick={() => setPage(window - 1)}>{text("previous")}</button>
      <span>{window + 1} / {length}</span>
      <button type="button" disabled={window >= length - 1} onClick={() => setPage(window + 1)}>{text("next")}</button>
    </div>}
    {sample && measurement && <section aria-label={text("sample")} data-inspected-sample={sample.science.time.outputSeq}>
      <p>{ui("exactTime")} {sample.science.time.seconds} s · {text("source")} {text(measurement.source)}</p>
      <p>{measurement.values.map((value, i) => (measurement.values.length > 1 ? axes[i] + " " : "")
        + (displayQuantity(value, metric, unit) ?? text("missing"))).join(" · ")} {unit}</p>
      {metric === "velocity" && <p>{quantity(sample, "speed", body)?.values[0] === 0
        ? text("missing") : measurement.values.map((value, i) => axes[i] + " " + number.format(value / Math.hypot(...measurement.values))).join(" · ")}
        {" · "}{ui("velocityAxes")} (1)</p>}
    </section>}
  </>;
}

function ObservationAnalysis({ run, other, locale, theme, withReplay = true }: { run: AnalysisRun; other?: AnalysisRun | undefined; locale: Locale; theme: AnalysisTheme; withReplay?: boolean }) {
  const screen = useProductScreen();
  const workspace = useWorkspaceHeader();
  const text = analysisText(locale), ui = uiText(locale);
  const [metric, setMetric] = useState<Metric>("speed");
  const [body, setBody] = useState<Body>("primary");
  const [component, setComponent] = useState(0);
  const [unit, setUnit] = useState<string>("m/s");
  const [alignment, setAlignment] = useState<Alignment>("science");
  const [bounds, setBounds] = useState<readonly [number, number] | null>(null);
  const limits = other ? comparisonLimit(run, other, alignment, body) : null;
  const main = useMemo(() => points(run, metric, component, unit, alignment, body), [run, metric, component, unit, alignment, body]);
  const peer = useMemo(() => other ? points(other, metric, component, unit, alignment, body) : [],
    [other, metric, component, unit, alignment, body]);
  const shared = other && !limits && main.length > 0 && peer.length > 0;
  const all = shared ? [...main, ...peer] : main;
  const full: readonly [number, number] = all.length ? [Math.min(...all.map(point => point.t)), Math.max(...all.map(point => point.t))] : [0, 0];
  const low = Math.max(full[0], Math.min(bounds?.[0] ?? full[0], full[1]));
  const high = Math.max(low, Math.min(bounds?.[1] ?? full[1], full[1]));
  const range = [low, high] as const;
  const span = high - low;
  const axes = sampleSize(metric) === 4 ? ["W", "X", "Y", "Z"] : ["X", "Y", "Z"].slice(0, sampleSize(metric));
  const number = useMemo(() => new Intl.NumberFormat(locale, { maximumSignificantDigits: 4 }), [locale]);
  const available = run.last && quantity(run.last, metric, body);
  const move = (direction: number) => {
    const start = Math.max(full[0], Math.min(low + span * direction, full[1] - span));
    setBounds([start, start + span]);
  };
  const propertiesSheet = workspace && (screen === "analysis" || screen === "compare");
  const replay = <ReplayDetails key="record-replay" run={run} other={other} locale={locale} theme={theme} units={{ [metric]: unit }}
    reportDetails={(saved, comparison, language) => <RecordDetails run={saved} peer={comparison} locale={language} report />} />;
  return <>
    {run.limited && <p>{text("partial")}</p>}
    {run.last && run.samples.length <= 1 && run.terminal && runSamples(run).length <= 1 && <p>{text("lastOnly")}</p>}
    {limits && <p role="status">{text(limits)}</p>}
    <div className="analysis-observation">
    <ProductInspector locale={locale} name={productText(locale)("inspector")} sheet={propertiesSheet}>
    <div className="analysis-properties">
        <div className="analysis-controls">
          <label>{ui("object")}<select value={body} onChange={event => setBody(event.currentTarget.value as Body)}>
            <option value="primary">{text("primary")}</option><option value="companion">{text("companion")}</option>
          </select></label>
          <label>{text("metric")}<select value={metric} onChange={event => {
            const name = event.currentTarget.value as Metric;
            setMetric(name); setComponent(0); setUnit(metrics[name][0]);
          }}>{metricKeys.map(key => <option key={key} value={key}>{text(key)}</option>)}</select></label>
          {axes.length > 1 && <label>{text("component")}<select value={component} onChange={event => setComponent(Number(event.currentTarget.value))}>
            {axes.map((axis, i) => <option key={axis} value={i}>{axis}</option>)}
          </select></label>}
          <label>{text("unit")}<select value={unit} onChange={event => setUnit(event.currentTarget.value)}>
            {metrics[metric].map(symbol => <option key={symbol}>{symbol}</option>)}
          </select></label>
          <label>{text("alignment")}<select value={alignment} onChange={event => { setBounds(null); setAlignment(event.currentTarget.value as Alignment); }}>
            {(["science", "relative", "event"] as const).map(value => <option key={value} value={value}>{text(value)}</option>)}
          </select></label>
        </div>
        <div className="analysis-records">
          <RecordDetails run={run} peer={!limits ? other : undefined} locale={locale} />
          {other && <RecordDetails run={other} locale={locale} />}
        </div>
    </div>
    </ProductInspector>
    <div className="analysis-visuals">
        <p>{text(alignment)} (s) · {text(metric)} ({unit}){available && <> · {text("source")} {text(available.source)}</>}</p>
        {!available && <p>{text("missing")}</p>}
        {(main.length > 0 || shared) && <>
          <p><span aria-hidden="true">●</span> A · {experimentText(locale, run.input.profile)}
            {shared && <> · <span aria-hidden="true">■</span> B · {experimentText(locale, other.input.profile)}</>}</p>
          <AnalysisPlot data={{ lines: shared ? [main, peer] : [main], range, theme, number }}
            label={text("plot") + " · " + text(metric) + " (" + unit + ")"} fallback={text("fallback")} />
          <p>{text("graphHelp")}</p>
          {full[0] < full[1] && <div className="analysis-controls">
            <label>{text("from")} (s)<input type="range" min={full[0]} max={full[1]} step="any" value={low}
              onChange={event => setBounds([Math.min(event.currentTarget.valueAsNumber, high), high])} /></label>
            <label>{text("to")} (s)<input type="range" min={full[0]} max={full[1]} step="any" value={high}
              onChange={event => setBounds([low, Math.max(event.currentTarget.valueAsNumber, low)])} /></label>
            <button type="button" disabled={span <= 0} onClick={() => setBounds([low + span / 4, high - span / 4])}>{ui("zoomIn")}</button>
            <button type="button" disabled={span <= 0} onClick={() => setBounds([low - span / 2, high + span / 2])}>{ui("zoomOut")}</button>
            <button type="button" disabled={low <= full[0] || span <= 0} onClick={() => move(-0.5)}>{text("earlier")}</button>
            <button type="button" disabled={high >= full[1] || span <= 0} onClick={() => move(0.5)}>{text("later")}</button>
            <button type="button" onClick={() => setBounds(null)}>{ui("resetView")}</button>
          </div>}
        </>}
        {other && <h4>{text("separate")}</h4>}
        <div className="analysis-records">
          <SampleTable key={run.id} run={run} rows={main} secondary={shared ? peer : null}
            metric={metric} body={body} component={component} unit={unit} range={range} locale={locale} />
          {other && <SampleTable key={"peer-" + other.id} run={other} rows={peer} secondary={null}
            metric={metric} body={body} component={component} unit={unit} range={shared ? range : [-Infinity, Infinity]} locale={locale} />}
        </div>
    </div>
    </div>
    {withReplay && replay}
  </>;
}

export default function AnalysisPanel({ locale, theme, journal, records = noHistory, selectedRun, selectMission, standalone = false }: {
  locale: Locale; theme: AnalysisTheme; journal?: VehicleHistory; records?: readonly LinkedRun[];
  selectedRun?: string; selectMission?: (id: string) => void; standalone?: boolean;
}) {
  const screen = useProductScreen();
  const workspace = useWorkspaceHeader();
  const text = analysisText(locale), ui = uiText(locale), launch = launchText(locale), port = spaceportText(locale);
  const data = useAnalysisRecords();
  const id = useId();
  const [query, search] = useState("");
  const [chosen, choose] = useState("");
  const [inspect, setInspect] = useState(false);
  const [record, selectRecord] = useState(() => standalone ? fragmentParams().get("record") ?? "" : "");
  const [secondary, compare] = useState("");
  const [model, setModel] = useState("");
  const [status, setStatus] = useState("");
  const [verificationFilter, setVerification] = useState("");
  const [date, setDate] = useState("");
  const [missionPage, setMissionPage] = useState(0);
  const missions = useMemo(() => journal?.vehicles.flatMap(vehicle => vehicle.missions.map(mission => ({ vehicle, mission }))) ?? [], [journal]);
  const runs = useMemo(() => {
    const older = new Map([...records, ...(journal?.experiments ?? [])].map(item => [item.id, item]));
    return [...data.runs, ...[...older.values()].filter(item => !item.record.outcome.last ||
      !data.runs.some(run => run.runId === item.record.outcome.last?.science.runId)).map(item =>
      historicalAnalysis(item.id, item.record, missions.find(entry => entry.mission.experimentId === item.id)?.mission.createdAt ?? null))];
  }, [data.runs, journal, records, missions]);
  const byId = (key: string) => runs.find(run => run.id === key || run.runId === key);
  const day = (value: number) => new Date(value).toISOString().slice(0, 10);
  const matchingMissions = missions.filter(({ vehicle, mission }) => (!date || day(mission.createdAt) === date)
    && matchesAnalysis(query, [vehicle.name, vehicle.identifier, vehicle.designId, mission.id, mission.experimentId,
      mission.vehicle.visualRevision, mission.outcome, new Date(mission.createdAt).toISOString()]))
    .sort((a, b) => b.mission.createdAt - a.mission.createdAt);
  const missionPages = Math.max(1, Math.ceil(matchingMissions.length / telemetryLimits.pageRows));
  const page = Math.min(missionPages - 1, missionPage);
  const options = runs.filter(run => {
    const archived = [...records, ...(journal?.experiments ?? [])].find(item => item.id === run.id || item.record.outcome.last?.science.runId === run.runId);
    const related = missions.find(item => item.mission.experimentId === archived?.id);
    const vehicle = related?.vehicle ?? journal?.vehicles.find(item => item.designId === run.vehicle?.designId);
    const state = run.last?.science;
    return (!model || model === run.input.modelId) && (!status || status === runStatus(run))
      && (!verificationFilter || verificationFilter === state?.verification)
      && (!date || (run.createdAt !== null && day(run.createdAt) === date))
      && matchesAnalysis(query, [run.id, run.runId, archived?.id, run.input.modelId, run.input.modelVersion,
      run.vehicle?.designId, run.vehicle?.visualRevision, vehicle?.name, vehicle?.identifier,
      related?.mission.id, state?.verification, state && ui(verification[state.verification]), run.terminal?.state,
      text(runStatus(run)), run.createdAt === null ? null : new Date(run.createdAt).toISOString()]);
  });
  const selectedArchive = [...records, ...(journal?.experiments ?? [])].find(item => item.id === selectedRun);
  const active = byId(chosen || selectedArchive?.record.outcome.last?.science.runId || selectedRun || "");
  const run = active && options.includes(active) ? active : options.at(-1);
  const other = secondary ? options.find(item => item.id === secondary && item !== run) : undefined;
  const name = (item: AnalysisRun) => experimentText(locale, item.input.profile) + " · " + item.id.slice(-8);
  const filters = <details className="analysis-filters" open={!workspace}>
      <summary>{text("search")}</summary>
      <p>{text("intro")}</p>
      <label className="analysis-search">{text("search")}<input aria-describedby={id} type="search" value={query}
        onChange={event => search(event.currentTarget.value)} /></label>
      <p id={id}>{text("searchHint")}</p>
      <div className="analysis-controls analysis-record-selectors" data-compare={workspace && screen === "compare" || undefined}>
        <label>{ui("model")}<select value={model} onChange={event => setModel(event.currentTarget.value)}>
          <option value="">{text("none")}</option>
          {[...new Set(runs.map(run => run.input.modelId))].map(value => <option key={value}>{value}</option>)}
        </select></label>
        <label>{text("status")}<select value={status} onChange={event => setStatus(event.currentTarget.value)}>
          <option value="">{text("none")}</option>
          {(["completed", "cancelled", "failed", "interrupted", "running"] as const).map(value =>
            <option value={value} key={value}>{text(value)}</option>)}
        </select></label>
        <label>{ui("verification")}<select value={verificationFilter} onChange={event => setVerification(event.currentTarget.value)}>
          <option value="">{text("none")}</option>
          {Object.entries(verification).map(([code, label]) => <option value={code} key={code}>{ui(label)}</option>)}
        </select></label>
        <label>{text("date")} (UTC)<input type="date" value={date} onChange={event => setDate(event.currentTarget.value)} /></label>
      </div>
    </details>;
  const choosePeer = <label>{text("other")}<select value={other?.id ?? ""} onChange={event => compare(event.currentTarget.value)}>
    <option value="">{text("none")}</option>
    {options.filter(item => item !== run).map(item => <option key={item.id} value={item.id}>{name(item)}</option>)}
  </select></label>;
  if (standalone && (screen === "replay" || screen === "export")) {
    const product = productText(locale), replay = replayText(locale);
    const missionId = record.startsWith("mission:") ? record.slice(8) : null;
    const mission = matchingMissions.find(entry => entry.mission.id === missionId)?.mission ?? (!record && !run ? matchingMissions[0]?.mission : undefined);
    const selected = options.find(item => "science:" + item.id === record) ?? run;
    const key = mission ? "mission:" + mission.id : selected ? "science:" + selected.id : "";
    const selector = <div className="record-selector">
        <label htmlFor={id + "-record"}>{product(screen === "export" ? "exportTarget" : "recordSelect")}</label>
        <select id={id + "-record"} value={key} disabled={!selected && !matchingMissions.length}
          onChange={event => selectRecord(event.currentTarget.value)}>
          {!key && <option value="">{text("none")}</option>}
          {options.length > 0 && <optgroup label={replay("science")}>
            {options.map(item => <option key={item.id} value={"science:" + item.id}>{name(item)}</option>)}
          </optgroup>}
          {matchingMissions.length > 0 && <optgroup label={replay("fiction")}>
            {matchingMissions.map(({ vehicle, mission }) => <option key={mission.id} value={"mission:" + mission.id}>
              {vehicle.name} · {new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }).format(mission.createdAt)} · {mission.id.slice(-8)}
            </option>)}
          </optgroup>}
        </select>
      </div>;
    const player = <Suspense fallback={<p role="status">{ui("loading")}</p>}>
      {mission && journal ? <RecordPlayer key={key} mission={mission} journal={journal} locale={locale} theme={theme} mode={screen} selector={selector} /> :
        selected ? <RecordPlayer key={key} run={selected} other={other === selected ? undefined : other} locale={locale} theme={theme} mode={screen} selector={selector}
          reportDetails={(saved, comparison, language) => <RecordDetails run={saved} peer={comparison} locale={language} report />} /> : null}
    </Suspense>;
    return <section className="record-workspace" aria-label={product(screen)} data-record-workspace={screen}>
      {key ? player : <>{selector}<p className="panel">{product("emptyRecords")} <a href={productHref("projects")}>{product("projects")}</a></p></>}
      {data.refused && <p role="status">{text("capacity")}</p>}
      <details className="record-analysis" onToggle={event => setInspect(event.currentTarget.open)}><summary>{product("analysis")} · {text("search")}</summary>
        {filters}
        {inspect && selected && !mission && <>{choosePeer}<ObservationAnalysis key={selected.id} run={selected} other={other === selected ? undefined : other}
          locale={locale} theme={theme} withReplay={false} /></>}
      </details>
    </section>;
  }
  return <section className="analysis-content" aria-label={text("title")}>
    {filters}
    {data.refused && <p role="status">{text("capacity")}</p>}
    {matchingMissions.length > 0 && <details><summary>{text("fiction")}</summary><ul>
      {matchingMissions.slice(page * telemetryLimits.pageRows, (page + 1) * telemetryLimits.pageRows).map(({ mission }) => <li key={mission.id}>
        {selectMission ? <button type="button" onClick={() => selectMission(mission.id)}>{mission.id}</button> : <p>{mission.id}</p>}
        <ul>{mission.events.map(event => <li key={event.id} data-analysis-fictional={event.source}>
          {event.kind === "held" ? port("paused") : event.kind === "resumed" ? port("resumed") :
            event.kind === "event-limit" ? port("eventLimit") : launch(event.kind === "display-error" ? "displayError" : event.kind)}
          {" · "}{event.sceneMs} ms
        </li>)}</ul>
      </li>)}
    </ul>{missionPages > 1 && <div className="analysis-navigation">
      <button type="button" disabled={page === 0} onClick={() => setMissionPage(page - 1)}>{text("previous")}</button>
      <span>{page + 1} / {missionPages}</span>
      <button type="button" disabled={page + 1 === missionPages} onClick={() => setMissionPage(page + 1)}>{text("next")}</button>
    </div>}</details>}
    {!run ? <p>{text(query ? "noMatches" : "empty")}</p> : <>
      <div className="analysis-controls">
        <label>{text("run")}<select value={run.id} onChange={event => choose(event.currentTarget.value)}>
          {options.map(item => <option key={item.id} value={item.id}>{name(item)}</option>)}
        </select></label>
        <label>{text("other")}<select value={other?.id ?? ""} onChange={event => compare(event.currentTarget.value)}>
          <option value="">{text("none")}</option>
          {options.map(item => <option key={item.id} value={item.id}>{name(item)}</option>)}
        </select></label>
      </div>
      <ObservationAnalysis key={run.id} run={run} other={other} locale={locale} theme={theme} />
    </>}
  </section>;
}
