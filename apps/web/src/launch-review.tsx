import { productText } from "@rocket-laboratory/i18n/product";
import type { ProductScreen } from "./product-screen";
import { useWorkspaceHeader } from "./product-screen";
import { setProductTheme, useDisplayTheme } from "./product-theme";
import { ProductInspector, useProductCompact } from "./product-inspector";
import { fragmentParams } from "./local-address";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { captureLaunchVehicle, countdownMs, effectLevels, launchDuration, launchMoment, launchPlaying, launchScenarios, prepareLaunch,
  updateLaunch } from "@rocket-laboratory/contracts/launch";
import type { EffectLevel, LaunchEventKind, LaunchScenario } from "@rocket-laboratory/contracts/launch";
import { captureRecovery, isRecoveryScenario, recoveryFacilities, recoveryFacility } from "@rocket-laboratory/contracts/recovery";
import { buildSpaceportScene, captureSpaceport, createSpaceport, spaceportLimits } from "@rocket-laboratory/contracts/spaceport";
import { startSpaceportHistory, trimSpaceportHistory } from "@rocket-laboratory/contracts/spaceport-editor";
import type { Quality, RenderSettings, View } from "@rocket-laboratory/contracts/render";
import type { VehicleDesign, VehicleIssue } from "@rocket-laboratory/contracts/vehicle";
import { matchingRuns, missionOutcome } from "@rocket-laboratory/contracts/vehicle-history";
import type { LinkedRun } from "@rocket-laboratory/contracts/science-link";
import { vehicleExamples, vehicleFixture } from "@rocket-laboratory/contracts/vehicle-fixtures";
import type { VehicleExample } from "@rocket-laboratory/contracts/vehicle-fixtures";
import { componentText } from "@rocket-laboratory/i18n/components";
import { launchScenarioText, launchText } from "@rocket-laboratory/i18n/launch";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { productName, uiText } from "@rocket-laboratory/i18n/ui";
import { vehicleText } from "@rocket-laboratory/i18n/vehicle";
import { spaceportText } from "@rocket-laboratory/i18n/spaceport";
import { vehicleHistoryText } from "@rocket-laboratory/i18n/vehicle-history";
import { LanguageSelect } from "./site-language";
import { useLaunchPlayback } from "./use-launch-playback";
import { CameraWorkspace, modeLabel } from "./camera-workspace";
import type { CameraMode } from "@rocket-laboratory/contracts/camera";
import { cameraText } from "@rocket-laboratory/i18n/camera";
import { useProject, useProjectChange, useProjectView } from "./project-context";
import { ProjectLibrary } from "./project-library";
import { emptyEngineEducation } from "@rocket-laboratory/contracts/engine-education";
import { emptyScienceLinks } from "@rocket-laboratory/contracts/science-link";
import { launchCameraContext } from "./camera-targets";
import { SpaceportEditor } from "./spaceport-editor";
import { ExperimentSelector, historyIssue, VehicleHistoryPanel } from "./vehicle-history-panel";
import type { VehicleHistoryStore } from "./use-vehicle-history";
import type { LaunchSession } from "@rocket-laboratory/contracts/launch";
import "./render-check.css";
import "./launch-review.css";

const initial: RenderSettings = { view: "side", quality: "standard", theme: "dark", hiddenLayers: [] };
const qualities = ["low", "standard", "high"] as const;
const effectKey = { full: "effectFull", reduced: "effectReduced", off: "effectOff" } as const;
const reasonKey = { "ignition-failed": "ignitionReason", "departure-failed": "departureReason",
  "deployment-failed": "deploymentReason", "recovery-failed": "recoveryFailureReason" } as const;

function focusNextAction(target: { current: HTMLElement | null }) {
  const previousFocus = document.activeElement;
  requestAnimationFrame(() => {
    if (document.activeElement === previousFocus || document.activeElement === document.body) target.current?.focus();
  });
}

function MissionRecorder({ session, journal, design, locale, records }: {
  session: LaunchSession; journal: VehicleHistoryStore; design: VehicleDesign; locale: Locale; records: readonly LinkedRun[];
}) {
  const text = vehicleHistoryText(locale);
  const runs = matchingRuns(records, session.vehicle.scene);
  const [experiment, chooseExperiment] = useState("");
  const [issue, setIssue] = useState<VehicleIssue | null>(null);
  const recorded = journal.value.vehicles.some(vehicle => vehicle.missions.some(mission => mission.sessionId === session.id));
  return recorded ? <p role="status" data-mission-recorded={session.id}>{text("recorded")}</p>
    : <form className="mission-record-form" onSubmit={event => {
      event.preventDefault();
      setIssue(journal.mission(session, runs.find(run => run.id === experiment) ?? null, design));
    }}>
      <p className="help">{text("recordHelp")}</p>
      <ExperimentSelector locale={locale} runs={runs} value={experiment} change={chooseExperiment} />
      <button type="submit">{text("record")}</button>
      {issue && <p role="alert">{historyIssue(locale, issue)}</p>}
    </form>;
}

export function LaunchReview({ locale, choose, vehicle, active = true, returnToAssembly, startInDesigner = false, productScreen,
  historyAvailable = spaceportLimits.historyBytes, science, journal, scienceRecords = [] }: {
  locale: Locale; choose: (locale: Locale) => void; vehicle?: VehicleDesign; active?: boolean; returnToAssembly?: () => void;
  startInDesigner?: boolean; productScreen?: ProductScreen | null; historyAvailable?: number;
  science?: { readonly modelId: string; readonly version: number; readonly verification: "LIMITED" };
  journal: VehicleHistoryStore; scienceRecords?: readonly LinkedRun[];
}) {
  const ui = uiText(locale);
  const text = launchText(locale);
  const portText = spaceportText(locale);
  const journalText = vehicleHistoryText(locale);
  const words = productText(locale);
  const workspaceHeader = useWorkspaceHeader();
  const product = workspaceHeader && !!productScreen && productScreen !== "spaceport";
  const compact = useProductCompact();
  const [cameraMode, setCameraMode] = useState<CameraMode>("free");
  const [cameraSettingsTarget, setCameraSettingsTarget] = useState<HTMLDivElement | null>(null);
  const project = useProject();
  const restored = project?.initial?.rockets.find(item => item.design.designId === project.initial?.activeVehicle);
  const [showJournal, setShowJournal] = useState(false);
  const [example, setExample] = useState<VehicleExample>("single");
  const preferredScenario = productScreen === "space" ? "spaceflight" : productScreen === "recovery" ? "parachute-return" : "ascent";
  const [scenario, setScenario] = useState<LaunchScenario>(preferredScenario);
  const [storedSettings, setSettings] = useState(() => project?.initial?.views.launch ?? initial);
  const settings = useDisplayTheme(storedSettings);
  const [effects, setEffects] = useState<EffectLevel>(() => matchMedia("(prefers-reduced-motion: reduce)").matches ? "reduced" : "full");
  const [facilities, setFacilities] = useState(true);
  const [problem, setProblem] = useState<"empty" | "invalid" | "noPad" | "missingRecoveryFacility" | null>(null);
  const [editing, setEditing] = useState(startInDesigner);
  const [history, setHistory] = useState(() => startSpaceportHistory(project?.initial?.port ?? createSpaceport(portText("sample"), "plain")));
  useProjectView("launch", storedSettings);
  useProjectChange(useMemo(() => ({ port: history.current }), [history.current]));
  const missionActive = active && !editing;
  const heading = useRef<HTMLHeadingElement>(null);
  const prepareButton = useRef<HTMLButtonElement>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const stopButton = useRef<HTMLButtonElement>(null);
  const canvasWasReady = useRef(false);
  const initialView = useRef<View>("side");
  const reportView = useCallback((view: View) => { initialView.current = view; }, []);
  const exampleId = useId();
  const scenarioId = useId();
  const eventId = useId();
  const { session, previous, draw, replace, command, reset } = useLaunchPlayback(missionActive);
  const design = useMemo(() => vehicle ?? restored?.design ?? vehicleFixture(example), [vehicle, restored, example]);
  useProjectChange(useMemo(() => vehicle || restored ? {} : {
    rockets: [{ design, education: emptyEngineEducation(design), science: emptyScienceLinks(design) }], activeVehicle: design.designId,
  }, [vehicle, restored, design]));
  const candidate = useMemo(() => active ? captureLaunchVehicle(design) : null, [active, design]);
  const blank = useMemo(() => ({ designId: design.designId, visualRevision: design.visualRevision, parts: [] }), [design]);
  const scene = session?.vehicle.scene ?? (candidate?.ok ? candidate.value.scene : blank);
  const port = useMemo(() => buildSpaceportScene(history.current), [history.current]);
  const captured = session?.setup?.spaceport ?? port;
  const recoveryMode = isRecoveryScenario(scenario);
  const required = recoveryMode ? recoveryFacilities[scenario] : [];
  const target = recoveryMode ? recoveryFacility(scenario, history.current) : undefined;
  const boundTarget = session?.setup?.recovery?.facility;
  const playing = session !== null && launchPlaying(session.phase);
  useEffect(() => { if (!session) setScenario(preferredScenario); }, [preferredScenario, session]);
  const moment = useMemo(() => launchMoment(session), [session]);
  const launchDisplay = useMemo(() => ({ moment, effects, facilities, spaceport: captured }), [moment, effects, facilities, captured]);
  const context = useMemo(() => launchCameraContext(scene, launchDisplay, session?.phase), [scene, launchDisplay, session?.phase]);
  const input = useMemo(() => ({ launch: { scene, display: launchDisplay, sink: draw } }), [scene, launchDisplay, draw]);
  const [canvasReady, setCanvasReady] = useState(false);
  const [allUnavailable, setAllUnavailable] = useState(false);
  const reportCameras = useCallback((ready: boolean, unavailable: boolean) => {
    setCanvasReady(ready);
    setAllUnavailable(unavailable);
  }, []);
  useEffect(() => {
    if (allUnavailable && playing && canvasWasReady.current) command("display-error");
    if (canvasReady) canvasWasReady.current = true;
    if (!missionActive || allUnavailable) canvasWasReady.current = false;
  }, [missionActive, playing, canvasReady, allUnavailable, command]);
  useEffect(() => { if (missionActive && returnToAssembly) heading.current?.focus(); }, [missionActive, returnToAssembly]);
  useEffect(() => { if (active) setEditing(startInDesigner); }, [active, startInDesigner]);
  useEffect(() => setHistory(value => trimSpaceportHistory(value, historyAvailable)), [historyAvailable]);

  function prepare(restart = false) {
    if (!candidate) return;
    if (!candidate.ok) { setProblem(candidate.issue.path === "launch.visible" ? "empty" : "invalid"); return; }
    const confirmed = captureSpaceport(history.current, !recoveryMode);
    if (!confirmed.ok) { setProblem(confirmed.issue.path === "spaceport.pad" ? "noPad" : "invalid"); return; }
    const recovery = recoveryMode ? captureRecovery(scenario, candidate.value.scene, confirmed.value) : null;
    if (recovery && !recovery.ok) { setProblem("missingRecoveryFacility"); return; }
    setProblem(null);
    const next = prepareLaunch(candidate.value, scenario, { spaceport: confirmed.value, initialView: { ...settings, view: initialView.current },
      ...(recovery?.ok && { recovery: recovery.value }) });
    const ready = updateLaunch(next, { type: "prepared", sessionId: next.id });
    replace(restart ? updateLaunch(ready, { type: "start", sessionId: ready.id }) : ready);
    focusNextAction(restart ? stopButton : startButton);
  }

  function playAction(action: "start" | "stop" | "cancel") {
    command(action);
    focusNextAction(action === "start" ? stopButton : prepareButton);
  }

  function leave() {
    command("stop");
    returnToAssembly?.();
  }

  function partName(name: string, id: string) {
    if (id === "sample-catalog" && name === "catalog") return componentText(locale)("catalog");
    if (name === "single" && id === "sample-single") return vehicleText(locale)("single");
    if (name === "stack" && id === "sample-stack") return vehicleText(locale)("stack");
    return name;
  }

  const seconds = useMemo(() => new Intl.NumberFormat(locale, { style: "unit", unit: "second", unitDisplay: "short", maximumFractionDigits: 1 }), [locale]);
  const state = (key: LaunchEventKind) => {
    if (key === "held") return portText("paused");
    if (key === "resumed") return portText("resumed");
    if (key === "event-limit") return portText("eventLimit");
    return text(key === "display-error" ? "displayError" : key);
  };
  const reason = session?.events.at(-1)?.reason;
  const ready = session?.phase === "ready";
  const mayCancel = ready || session?.phase === "countdown";
  const terminal = session !== null && !playing && !ready;
  const vehicleName = session ? partName(session.vehicle.name, scene.designId) : partName(design.name, design.designId);

  const readiness = (checked: boolean) => portText(checked ? "checked" : "needsWork");
  const status = <p role="status" data-launch-phase={session?.phase ?? "idle"} data-held={session?.held ?? false}>
    {session ? state(session.held ? "held" : session.phase) : product ? words("standby") : text("noEvents")}</p>;
  const progress = <progress className="launch-progress" aria-label={portText("progress")} value={session?.elapsedMs ?? 0}
    max={launchDuration(session?.scenario ?? scenario)} />;
  const time = seconds.format((session?.elapsedMs ?? 0) / 1000);
  const prepareControl = <button ref={prepareButton} className="primary" type="button" disabled={ready || playing}
    onClick={() => prepare()}>{text("prepare")}</button>;
  const workspaceLinks = <div className="spaceport-actions">
    {returnToAssembly ? <button type="button" onClick={leave}>{text("back")}</button>
      : <a className="launch-back" href="./vehicle-check.html">{text("back")}</a>}
    <button type="button" onClick={() => { command("hold"); setEditing(true); }}>{portText("designer")}</button>
  </div>;
  const displaySettings = <details>
    <summary>{ui("display")}</summary>
    <div className="launch-settings">
      <label>{ui("quality")}<select value={settings.quality}
        onChange={event => setSettings({ ...settings, quality: event.currentTarget.value as Quality })}>
        {qualities.map(quality => <option key={quality} value={quality}>{ui(quality)}</option>)}
      </select></label>
      <label>{text("effects")}<select value={effects} onChange={event => setEffects(event.currentTarget.value as EffectLevel)}>
        {effectLevels.map(level => <option key={level} value={level}>{text(effectKey[level])}</option>)}
      </select></label>
      <label className="check"><input type="checkbox" checked={facilities} onChange={event => setFacilities(event.currentTarget.checked)} />
        {text("facilities")}</label>
    </div>
  </details>;
  const cameraDetails = <section>{displaySettings}<div ref={setCameraSettingsTarget} /></section>;
  const designer = useMemo(() => <SpaceportEditor history={history} update={setHistory} available={historyAvailable} active={active && editing}
    locale={locale} choose={choose} control={() => {
      setProblem(null);
      setEditing(false);
      focusNextAction(heading);
    }}
    theme={settings.theme} setTheme={setProductTheme} quality={settings.quality} />,
  [history, historyAvailable, active, editing, locale, choose, settings.theme, settings.quality]);
  return <><main className="review launch-review" data-product-mission={product || undefined} data-theme={settings.theme} hidden={!missionActive}>
    <header className="page-header">
      <div>{!product && <a href="./">{productName}</a>}<h1 ref={heading} tabIndex={-1}>{product && productScreen ? words(productScreen) : ui("launchTitle")}</h1>
        <p className="intro">{text("here")}</p>
        {!product && workspaceLinks}
      </div>
      {!product && <div className="page-preferences">
        <LanguageSelect locale={locale} choose={choose} />
        <label>{ui("theme")}<select value={settings.theme}
          onChange={event => setProductTheme(event.currentTarget.value as RenderSettings["theme"])}>
          <option value="dark">{ui("dark")}</option><option value="light">{ui("light")}</option>
        </select></label>
      </div>}
    </header>
    <div className="workspace launch-workspace">
      {product && <div className="mission-cards">
        <div><span>{words("sceneState")}</span>{status}</div>
        <div><span>{text("time")}</span><strong data-mission-time>{time}</strong></div>
        <div><span>{cameraText(locale)("presetMode")}</span><strong>{modeLabel(locale, cameraMode)}</strong></div>
      </div>}
      <section className="viewport-panel" aria-label={text("pad")}>
        <CameraWorkspace locale={locale} context={context} input={input} settings={settings} enabled={missionActive}
          onStatus={reportCameras} onView={reportView}
          {...(product && { onMode: setCameraMode, product: { title: ui("observation"), caption: words("fictionalScene"),
            settingsTarget: cameraSettingsTarget, showCounts: productScreen === "cameras" } })}
          unavailable={text("unavailable")} help={text("note")}
          overlay={session?.phase === "countdown" && <span className="launch-countdown" data-countdown>
            {text("countdownNumber", { number: seconds.format(Math.ceil((countdownMs - session.elapsedMs) / 1000)) })}
          </span>} />
        {!product && displaySettings}
      </section>
      {product && <section className="mission-transport" aria-label={portText("progress")}>
        <div className="launch-actions">
          <button ref={startButton} className="primary" type="button" disabled={!ready} onClick={() => playAction("start")}>
            {text(recoveryMode ? "recoveryStart" : "start")}</button>
          <button type="button" disabled={!playing} onClick={() => command(session?.held ? "resume" : "hold")}>
            {portText(session?.held ? "resume" : "hold")}</button>
          <button ref={stopButton} type="button" disabled={!playing} onClick={() => playAction("stop")}>{text("stop")}</button>
        </div>
        {progress}
      </section>}
      <ProductInspector locale={locale}
        name={product ? words(productScreen === "cameras" ? "cameraSheet" : productScreen === "recovery" ? "recoverySheet"
          : productScreen === "space" ? "spaceSheet" : "missionSheet") : text("controls")}
        sheet={fragmentParams().has("screen")} actions={product ? prepareControl : undefined}>
        {product && productScreen === "cameras" && cameraDetails}
        <section>
          <h2>{portText("controlRoom")}</h2>
          <div className="launch-settings">
            {!vehicle && <div>
              <label htmlFor={exampleId}>{text("example")}</label>
              <select id={exampleId} value={example} disabled={playing || ready} onChange={event => setExample(event.currentTarget.value as VehicleExample)}>
                {vehicleExamples.map(key => <option key={key} value={key}>{partName(key, "sample-" + key)}</option>)}
              </select>
            </div>}
            <div>
              <label htmlFor={scenarioId}>{text("scenario")}</label>
              <select id={scenarioId} value={scenario} disabled={playing || ready} onChange={event => {
                setScenario(event.currentTarget.value as LaunchScenario);
                setProblem(null);
              }}>
                {launchScenarios.map(key => <option key={key} value={key}>{launchScenarioText(locale, key)}</option>)}
              </select>
            </div>
          </div>
          <p className="help">{text(recoveryMode ? "recoveryHelp" : "flightHelp")}</p>
          <div className="launch-actions">
            {(!product || !compact) && !ready && !playing && prepareControl}
            {!product && ready && <button ref={startButton} className="primary" type="button" onClick={() => playAction("start")}>
              {text(recoveryMode ? "recoveryStart" : "start")}</button>}
            {!product && playing && <button ref={stopButton} type="button" onClick={() => playAction("stop")}>{text("stop")}</button>}
            {!product && playing && <button type="button" onClick={() => command(session.held ? "resume" : "hold")}>
              {portText(session.held ? "resume" : "hold")}</button>}
            {mayCancel && <button type="button" onClick={() => playAction("cancel")}>{text("cancel")}</button>}
            {terminal && <button type="button" onClick={() => prepare(true)}>{text("restart")}</button>}
            {session && !playing && <button type="button" onClick={() => { reset(); setProblem(null); }}>{portText("reset")}</button>}
          </div>
          {!product && status}
          {problem && <p role="alert">{problem === "noPad" ? portText("noPad") : text(problem, {
            facility: new Intl.ListFormat(locale, { type: "disjunction" }).format(required.map(kind => portText(kind))),
          })}</p>}
          {reason && <p>{text(reasonKey[reason])}</p>}
          {session?.phase === "display-error" && <p>{text("displayReason")}</p>}
          <dl className="facts launch-facts">
            {!product && <><dt>{text("time")}</dt><dd>{time}</dd></>}
            <dt>{text("captured")}</dt><dd data-launch-design={scene.designId} data-launch-revision={scene.visualRevision}>{vehicleName}</dd>
            <dt>{portText("savedLayout")}</dt><dd data-launch-site={captured.design.id} data-launch-site-revision={captured.design.revision}>
              {captured.design.name}</dd>
            <dt>{portText("environment")}</dt><dd>{portText(captured.design.environment.terrain)} · {portText(captured.design.environment.daylight)}
              {" · "}{portText(captured.design.environment.sky)}</dd>
            {moment.flight && <><dt>{text("region")}</dt><dd data-flight-region={moment.flight.region}>{text(moment.flight.region)}</dd></>}
            {boundTarget && <><dt>{text("recoveryTarget")}</dt>
              <dd data-recovery-target={boundTarget.id}>{portText(boundTarget.kind)}</dd></>}
          </dl>
          {!product && progress}
          {session && <p className="help">{text("locked")}</p>}
          <details>
            <summary>{portText("check")}</summary>
            <dl className="facts mission-checks">
              <dt>{text("captured")}</dt><dd>{readiness(session !== null || candidate?.ok === true)}</dd>
              <dt>{portText("facilities")}</dt><dd>{readiness(recoveryMode ? required.length === 0 || Boolean(target) : captured.pad !== null)}</dd>
              <dt>{portText("environment")}</dt><dd>{readiness(true)}</dd>
              <dt>{text("scenario")}</dt><dd>{readiness(launchScenarios.includes(scenario))}</dd>
              <dt>{text("pad")}</dt><dd>{canvasReady ? readiness(true) : portText("textView")}</dd>
              <dt>{portText("science")}</dt><dd>{science
                ? <>{portText("linked")} · {science.modelId} v{science.version} ({science.verification})</>
                : portText("optional")}</dd>
              <dt>{text("timeline")}</dt><dd>{portText("records")}</dd>
              <dt>{portText("saving")}</dt><dd>{portText("later")}</dd>
              <dt>{portText("camera")}</dt><dd>{portText("cameraSupport")}</dd>
            </dl>
          </details>
        </section>
        {product && <section>{workspaceLinks}</section>}
        <section aria-labelledby={eventId}>
          <h2 id={eventId}>{text("timeline")}</h2>
          {session?.setup?.recovery && <p className="help">{text("fictionalSource")}</p>}
          {session && <ol className="launch-events">
            {session.events.map(event => <li key={event.id} data-launch-event={event.kind}
              data-event-source={event.source} data-event-id={event.id} data-part-ref={event.partId} data-facility-ref={event.facilityId}>
              <span>{state(event.kind)}</span><time dateTime={`PT${event.sceneMs / 1000}S`}>{seconds.format(event.sceneMs / 1000)}</time>
            </li>)}
          </ol>}
          {previous.length > 0 && <details>
            <summary>{portText("archive")}</summary>
            {[...previous].reverse().map(record => <details key={record.id} data-archived-scene={record.id}>
              <summary>{record.setup?.spaceport.design.name ?? partName(record.vehicle.name, record.vehicle.scene.designId)}
                {" · "}{state(record.phase)}</summary>
              <p className="help">{partName(record.vehicle.name, record.vehicle.scene.designId)} · r{record.vehicle.scene.visualRevision}
                {record.setup && <> · {portText("savedLayout")} r{record.setup.spaceport.design.revision}</>}</p>
              {record.setup?.recovery && <p className="help">{launchScenarioText(locale, record.scenario)} · {text("fictionalSource")}</p>}
              <ol className="launch-events">
                {record.events.map(event => <li key={event.id}>{state(event.kind)} · {seconds.format(event.sceneMs / 1000)}</li>)}
              </ol>
            </details>)}
          </details>}
          {session?.setup && missionOutcome(session.phase) && <MissionRecorder key={session.id} session={session}
            journal={journal} design={design} locale={locale} records={scienceRecords} />}
        </section>
        {product && productScreen !== "cameras" && cameraDetails}
        <details onToggle={event => { if (event.currentTarget.open) setShowJournal(true); }}>
          <summary>{journalText("history")}</summary>
          {showJournal && <VehicleHistoryPanel locale={locale} design={design} name={partName(design.name, design.designId)}
            journal={journal.value} theme={settings.theme} />}
        </details>
      </ProductInspector>
    </div>
    <ProjectLibrary locale={locale} />
  </main>{designer}</>;
}
