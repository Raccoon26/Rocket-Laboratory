import { productText } from "@rocket-laboratory/i18n/product";
import { useProductScreen, useWorkspaceHeader } from "./product-screen";
import { setProductTheme, useDisplayTheme } from "./product-theme";
import { ProductInspector } from "./product-inspector";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Layer, Quality, RenderSettings } from "@rocket-laboratory/contracts/render";
import type { CameraContext } from "@rocket-laboratory/contracts/camera";
import type { Snapshot, Terminal } from "@rocket-laboratory/contracts/cpu";
import { isExperimentProfile } from "@rocket-laboratory/contracts/inputs";
import type { ScienceLink } from "@rocket-laboratory/contracts/science-link";
import type { VehicleReference } from "@rocket-laboratory/contracts/vehicle";
import { analysisRun } from "@rocket-laboratory/contracts/telemetry";
import { SnapshotConsumer } from "@rocket-laboratory/render-2d/scene";
import { educationFrame, experimentError, experiments, renderSnapshot, runExperiment } from "./render-experiment";
import type { Experiment, ExperimentControls } from "./render-experiment";
import { experimentHints, experimentText } from "@rocket-laboratory/i18n/experiments";
import { translate } from "@rocket-laboratory/i18n/locale";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { productName, uiText } from "@rocket-laboratory/i18n/ui";
import type { UiText } from "@rocket-laboratory/i18n/ui";
import { scienceLinkText } from "@rocket-laboratory/i18n/science-link";
import { LanguageSelect } from "./site-language";
import { CameraWorkspace } from "./camera-workspace";
import { analysisText } from "@rocket-laboratory/i18n/analysis";
import { AnalysisDetails } from "./analysis-details";
import { closeAnalysisRun, observeAnalysisSample, openAnalysisRun } from "./analysis-session";
import { useProject, useProjectView } from "./project-context";
import { ProjectLibrary } from "./project-library";
import "./render-check.css";

const qualities = ["low", "standard", "high"] as const;
const initialSettings: RenderSettings = { view: "top", quality: "standard", theme: "dark", hiddenLayers: [] };
const verification = {
  VALIDATED: "validated", LIMITED: "limited", EXPERIMENTAL: "experimental", UNVERIFIED: "unverified",
} as const;

export interface ObservationRun {
  readonly association: ScienceLink;
  readonly revision: number;
  readonly vehicle: VehicleReference;
}

interface LinkedObservation {
  readonly context: ObservationRun | null;
  readonly theme: RenderSettings["theme"];
  readonly complete: (run: ObservationRun, terminal: Terminal) => void;
}

function bodyLabel(text: UiText, index: number, count: number) {
  return count === 1 ? text("object") : text("namedObject", { name: String.fromCharCode(65 + index) });
}

function ResultData({ result, locale, direction = false }: { result: Snapshot | null; locale: Locale; direction?: boolean }) {
  const text = uiText(locale);
  const readable = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
  const seconds = new Intl.NumberFormat(locale, { style: "unit", unit: "second", unitDisplay: "short", maximumFractionDigits: 3 });
  const number = (value: number) => readable.format(Math.abs(value) < 0.0005 ? 0 : value);
  if (!result) return <p className="help">{text("empty")}</p>;
  const { science, education } = result;
  const rows = renderSnapshot(result).states;
  return <>
    <p className="elapsed">{text("elapsed", { time: seconds.format(science.time.seconds) })}</p>
    {rows.map((body, index) => {
      const speed = Math.hypot(...body.velocity);
      const linkText = scienceLinkText(locale);
      return <section className="body-result" key={body.bodyId ?? body.stateId}>
      <h3><span aria-hidden="true">{index === 0 ? "●" : "■"}</span> {bodyLabel(text, index, rows.length)}</h3>
      <dl className="facts">
        <dt>{text("originPosition")}</dt>
        <dd>{body.position.map((value, axis) => ["X", "Y", "Z"][axis] + " " + number(value)).join(" · ")} m</dd>
        <dt>{text("speed")}</dt><dd>{number(speed)} m/s</dd>
        {direction && <><dt>{linkText("direction")}</dt><dd>{speed === 0 ? linkText("atRest")
          : body.velocity.map((value, axis) => ["X", "Y", "Z"][axis] + " " + number(value / speed)).join(" · ")}</dd></>}
        {body.rotation?.angularVelocity && <><dt>{text("angularSpeed")}</dt><dd>{number(Math.hypot(...body.rotation.angularVelocity))} rad/s</dd></>}
      </dl>
    </section>; })}
    <details className="result-details">
      <summary>{text("details")}</summary>
      <dl className="facts">
        <dt>{text("model")}</dt><dd>{education?.modelId} v{education?.modelVersion}</dd>
        <dt>{text("verification")}</dt><dd>{text(verification[science.verification])} ({science.verification})</dd>
        <dt>{text("frame")}</dt><dd>{science.frameId}</dd>
        <dt>{text("exactTime")}</dt><dd>{science.time.seconds} s</dd>
        <dt>{text("acceptedSteps")}</dt><dd>{result.accepted}</dd>
        <dt>{text("derivatives")}</dt><dd>{result.rhs}</dd>
      </dl>
      {rows.map(body => <dl className="facts object-data" key={body.bodyId ?? body.stateId}>
        <dt>{text("objectId")}</dt><dd>{body.bodyId ?? body.stateId}</dd>
        <dt>{text("positionAxes")}</dt><dd>{body.position.join(", ")} {body.units.position}</dd>
        <dt>{text("velocityAxes")}</dt><dd>{body.velocity.join(", ")} {body.units.velocity}</dd>
        {body.rotation && <><dt>{text("orientation")}</dt><dd>{body.rotation.orientation.join(", ")}</dd></>}
      </dl>)}
    </details>
  </>;
}

import { fragmentParams } from "./local-address";

export function ExperimentReview({ locale, choose, linked }: { locale: Locale; choose?: (locale: Locale) => void; linked?: LinkedObservation }) {
  const text = useMemo(() => uiText(locale), [locale]);
  const shared = scienceLinkText(locale);
  const analysis = analysisText(locale);
  const [collect, setCollect] = useState(true);
  const labels = useMemo(() => {
    const number = new Intl.NumberFormat(locale, { maximumSignificantDigits: 6 });
    return { body: (index: number, count: number) => bodyLabel(text, index, count),
      time: (seconds: number) => text("physicsTime") + " · " + number.format(seconds) + " s" };
  }, [locale, text]);
  const [source] = useState(() => new SnapshotConsumer());
  const experiment = useRef<AbortController | null>(null);
  const scene = useRef<{ id: string | null; latest: Snapshot | null; done: boolean } | null>(null);
  const [standalone, select] = useState<Experiment>(() => {
    const preset = fragmentParams().get("experiment");
    return isExperimentProfile(preset) ? preset : "constant-force";
  });
  const linkedProfile = linked?.context?.association.profile.approved.snapshot.profile;
  const selected = isExperimentProfile(linkedProfile) ? linkedProfile : standalone;
  const project = useProject();
  const [localSettings, setSettings] = useState(() => project?.initial?.views.science ?? initialSettings);
  const settings = useDisplayTheme(localSettings);
  useProjectView("science", localSettings);
  const screen = useProductScreen();
  const focusedAnalysis = !linked && (screen === "analysis" || screen === "compare" || screen === "replay" || screen === "export");
  const [ready, setReady] = useState(false);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<{ key: "running" | "completed" | "ended" | "interrupted" | "paused" | "cancelled"; example?: Experiment } | null>(null);
  const [controls, setControls] = useState<ExperimentControls | null>(null);
  const [command, setCommand] = useState(false);
  const [error, setError] = useState<ReturnType<typeof experimentError> | null>(null);
  const [result, setResult] = useState<Snapshot | null>(null);
  const [firstSample, setFirstSample] = useState<Snapshot | null>(null);
  const observed = result ?? firstSample;
  const cameraContext = useMemo<CameraContext>(() => ({
    frame: educationFrame.frameId,
    orbitalRecord: observed?.education?.modelId === "education.kepler-orbit",
    targets: observed ? renderSnapshot(observed).states.map(state =>
      ({ kind: "body", id: state.bodyId ?? state.stateId, position: state.position })) : [],
  }), [observed]);
  const cameraInput = useMemo(() => ({ science: { source, labels } }), [source, labels]);

  useEffect(() => {
    function release() {
      experiment.current?.abort();
      experiment.current = null;
    }
    function hide() {
      release();
      if (scene.current && !scene.current.done) {
        scene.current.done = true;
        setResult(scene.current.latest);
        setStatus({ key: "interrupted" });
      }
      setRunning(false);
      setControls(null);
      setCommand(false);
    }
    window.addEventListener("pagehide", hide);
    return () => {
      window.removeEventListener("pagehide", hide);
      release();
    };
  }, []);

  async function execute() {
    if (experiment.current || (linked && !linked.context)) return;
    const captured = linked?.context;
    const lifecycle = new AbortController();
    const active = { id: null as string | null, latest: null as Snapshot | null, done: false };
    experiment.current = lifecycle;
    scene.current = active;
    source.reset();
    setRunning(true);
    setResult(null);
    setFirstSample(null);
    setError(null);
    setStatus({ key: "running", example: selected });
    let analysisId: string | null = null;
    try {
      const { terminal } = await runExperiment(selected, lifecycle.signal, (id, engine, input, config) => {
        active.id = id;
        source.begin(id, educationFrame);
        analysisId = openAnalysisRun(analysisRun(id, engine, input, config, captured?.vehicle ?? null, Date.now()));
      }, value => {
        if (active.id !== value.science.runId || lifecycle.signal.aborted) return;
        observeAnalysisSample(analysisId, value, collect);
        if (!active.latest) setFirstSample(value);
        active.latest = value;
        source.receive(renderSnapshot(value));
        if (captured) setResult(value);
      }, {
        collect,
        ...(captured && { input: captured.association.profile.approved.snapshot,
          controls: value => { if (!lifecycle.signal.aborted && experiment.current === lifecycle) setControls(value); } }),
      });
      closeAnalysisRun(analysisId, terminal);
      setResult(terminal.last);
      setStatus({ key: terminal.state === "COMPLETED" ? "completed" : terminal.state === "CANCELLED" ? "cancelled" : "ended", example: selected });
      if (captured) linked?.complete(captured, terminal);
      if (terminal.error) setError({ key: "experimentError", code: terminal.error.fault.code });
    } catch (failure) {
      if (!lifecycle.signal.aborted) {
        setResult(active.latest);
        setStatus({ key: "ended", example: selected });
        setError(experimentError(failure));
      }
    } finally {
      closeAnalysisRun(analysisId, null);
      if (experiment.current === lifecycle) {
        experiment.current = null;
        active.done = true;
        source.finish();
        setRunning(false);
        setControls(null);
        setCommand(false);
      }
    }
  }

  async function control(action: keyof ExperimentControls) {
    const active = experiment.current;
    if (!active || command) return;
    if (!controls) {
      if (action === "cancel") { active.abort(); setStatus({ key: "cancelled" }); }
      return;
    }
    setCommand(true);
    try {
      await controls[action]();
      if (experiment.current === active && action !== "cancel") setStatus({ key: action === "pause" ? "paused" : "running", example: selected });
    } catch (error) {
      if (experiment.current === active) setError(experimentError(error));
    } finally {
      if (experiment.current === active) setCommand(false);
    }
  }

  function toggleLayer(layer: Layer, show: boolean) {
    setSettings(value => ({ ...value, hiddenLayers: show ? value.hiddenLayers.filter(item => item !== layer)
      : [...value.hiddenLayers, layer] }));
  }


  const Root = linked ? "section" : "main";
  const productHeader = useWorkspaceHeader();
  const workspace = !linked && productHeader;
  const product = productText(locale);
  const [cameraSettings, setCameraSettings] = useState<HTMLElement | null>(null);
  const [recordExperimentOpen, setRecordExperimentOpen] = useState(false);
  const observation = workspace && screen === "experiment";
  const replayWorkspace = workspace && (screen === "replay" || screen === "export");
  useEffect(() => {
    if (replayWorkspace) window.scrollTo(0, 0);
    else setRecordExperimentOpen(false);
  }, [screen, replayWorkspace]);
  const collection = <label key="collect" className="check"><input type="checkbox" checked={collect} disabled={running}
    onChange={event => setCollect(event.currentTarget.checked)} />{analysis("collect")}</label>;
  const header = !linked && <header className="page-header">
      <div>{!workspace && <a href="./">{productName}</a>}<h1>{focusedAnalysis ? product(screen) : workspace ? product("experiment") : text("renderTitle")}</h1>
        <p className="intro">{replayWorkspace ? product(screen === "replay" ? "replayIntro" : "exportIntro") : screen === "compare" && workspace ? product("compareIntro") : screen === "analysis" && workspace ? analysis("intro") : text("renderIntro")}</p>
      </div>
      {!workspace && <div className="page-preferences">
      {choose && <LanguageSelect locale={locale} choose={choose} />}
      <label>{text("theme")}<select value={settings.theme}
        onChange={event => setProductTheme(event.target.value as RenderSettings["theme"])}>
        <option value="dark">{text("dark")}</option><option value="light">{text("light")}</option>
      </select></label>
      </div>}
    </header>;
  const experimentPanel = <>
    {linked && <h3>{shared("results")}</h3>}
    <section className="experiment-panel" aria-label={text("experiment")}>
      <div className="experiment-controls">
        {!linked && <label>{text("examples")}<select value={selected} disabled={running} onChange={event => select(event.target.value as Experiment)}>
          {experiments.map(id => <option key={id} value={id}>{experimentText(locale, id)}</option>)}
        </select></label>}
        <button className="primary" onClick={() => void execute()} disabled={running || Boolean(linked && !linked.context)}>{text("run")}</button>
        {linked && running && <>
          {status?.key === "paused" ? <button disabled={command || !controls} onClick={() => void control("resume")}>{shared("resume")}</button>
            : <button disabled={command || !controls} onClick={() => void control("pause")}>{shared("pause")}</button>}
          <button disabled={command} onClick={() => void control("cancel")}>{shared("stop")}</button>
        </>}
      </div>
      <p className="help">{linked ? shared("interpret") : translate(locale, experimentHints[selected])}</p>
      <div role="status">{status && (status.key === "paused" || status.key === "cancelled" ? shared(status.key)
        : text(status.key, status.example ? { name: experimentText(locale, status.example) } : undefined))}</div>
      {error && <p role="alert">{text(error.key)} {error.code && <small>{text("errorCode")} {error.code}</small>}</p>}
    </section>
    {observation && <div className="mission-cards experiment-summary">
      <div><span>{text("model")}</span><strong>{experimentText(locale, selected)}</strong></div>
      <div><span>{text("physicsTime")}</span><strong>{result ? new Intl.NumberFormat(locale, { style: "unit", unit: "second",
        unitDisplay: "short", maximumFractionDigits: 3 }).format(result.science.time.seconds) : "—"}</strong></div>
      <div><span>{text("quality")}</span><strong>{text(settings.quality)}</strong></div>
    </div>}
    <div className="workspace">
      <section className="viewport-panel" aria-label={text("observation")}>
        <CameraWorkspace locale={locale} settings={settings} context={cameraContext} input={cameraInput}
          enabled={!replayWorkspace || recordExperimentOpen}
          {...(observation && { product: { title: text("observation"), caption: product("experiment"), settingsTarget: cameraSettings, showCounts: false } })}
          onStatus={setReady} unavailable={text} help="" />
      </section>
      <ProductInspector locale={locale} name={text("resultsSettings")} sheet={!linked && fragmentParams().has("screen")}>
        <section aria-label={text("result")}>
          <h2>{text("result")}</h2>
          <ResultData result={result} locale={locale} direction={Boolean(linked)} />
        </section>
        <details>
          <summary>{text("display")}</summary>
          <p className="help">{text(ready ? "displayReady" : "displayUnavailable")}</p>
          <label>{text("quality")}<select value={settings.quality} disabled={!ready}
            onChange={event => setSettings({ ...settings, quality: event.target.value as Quality })}>
            {qualities.map(id => <option key={id} value={id}>{text(id)}</option>)}
          </select></label>
          <label className="check"><input type="checkbox" checked={!settings.hiddenLayers.includes("grid")} disabled={!ready}
            onChange={event => toggleLayer("grid", event.target.checked)} />{text("grid")}</label>
          <label className="check"><input type="checkbox" checked={!settings.hiddenLayers.includes("axes")} disabled={!ready}
            onChange={event => toggleLayer("axes", event.target.checked)} />{text("axes")}</label>
        </details>
        {observation && <section ref={setCameraSettings} />}
      </ProductInspector>
    </div>
  </>;
  return <Root className={linked ? "linked-observation" : "review experiment-review"} data-theme={settings.theme}
    data-analysis-workspace={focusedAnalysis && !replayWorkspace} data-product-experiment={observation || undefined}>
    {header}
    {replayWorkspace ? <>
      <AnalysisDetails locale={locale} theme={settings.theme} standalone {...(project && { journal: project.read().history })} />
      <details className="record-experiment" onToggle={event => setRecordExperimentOpen(event.currentTarget.open)}>
        <summary>{product("experiment")}</summary>{experimentPanel}{collection}
      </details>
    </> : <>
      {experimentPanel}
      <div className="analysis-entry">{collection}<AnalysisDetails locale={locale} theme={settings.theme} opened={focusedAnalysis} /></div>
    </>}
    {!linked && <ProjectLibrary locale={locale} />}
  </Root>;
}
