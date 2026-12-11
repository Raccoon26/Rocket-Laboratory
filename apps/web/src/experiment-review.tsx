import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Layer, Quality, RenderSettings, View } from "@rocket-laboratory/contracts/render";
import type { Snapshot, Terminal } from "@rocket-laboratory/contracts/cpu";
import { isExperimentProfile } from "@rocket-laboratory/contracts/inputs";
import type { ScienceLink } from "@rocket-laboratory/contracts/science-link";
import type { VehicleReference } from "@rocket-laboratory/contracts/vehicle";
import type { CanvasFailure, CanvasRenderer } from "@rocket-laboratory/render-2d";
import { educationFrame, experimentError, experiments, renderSnapshot, runExperiment } from "./render-experiment";
import type { Experiment, ExperimentControls } from "./render-experiment";
import { experimentHints, experimentText } from "@rocket-laboratory/i18n/experiments";
import { translate } from "@rocket-laboratory/i18n/locale";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { productName, uiText } from "@rocket-laboratory/i18n/ui";
import type { UiText } from "@rocket-laboratory/i18n/ui";
import { scienceLinkText } from "@rocket-laboratory/i18n/science-link";
import { LanguageSelect } from "./site-language";
import { operateView } from "./view-keyboard";
import "./render-check.css";

const views = ["side", "front", "top"] as const;
const qualities = ["low", "standard", "high"] as const;
type RenderStatus = "loading" | "ready" | CanvasFailure | "load";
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

export function ExperimentReview({ locale, choose, linked }: { locale: Locale; choose?: (locale: Locale) => void; linked?: LinkedObservation }) {
  const text = useMemo(() => uiText(locale), [locale]);
  const shared = scienceLinkText(locale);
  const helpId = useId();
  const labels = useMemo(() => {
    const number = new Intl.NumberFormat(locale, { maximumSignificantDigits: 6 });
    return { body: (index: number, count: number) => bodyLabel(text, index, count),
      time: (seconds: number) => text("physicsTime") + " · " + number.format(seconds) + " s" };
  }, [locale, text]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<CanvasRenderer | null>(null);
  const experiment = useRef<AbortController | null>(null);
  const scene = useRef<{ id: string | null; latest: Snapshot | null; done: boolean } | null>(null);
  const [standalone, select] = useState<Experiment>("constant-force");
  const linkedProfile = linked?.context?.association.profile.approved.snapshot.profile;
  const selected = isExperimentProfile(linkedProfile) ? linkedProfile : standalone;
  const [localSettings, setSettings] = useState(initialSettings);
  const linkedTheme = linked?.theme;
  const settings = useMemo(() => linkedTheme ? { ...localSettings, theme: linkedTheme } : localSettings, [localSettings, linkedTheme]);
  const [renderStatus, setRenderStatus] = useState<RenderStatus>("loading");
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<{ key: "running" | "completed" | "ended" | "interrupted" | "paused" | "cancelled"; example?: Experiment } | null>(null);
  const [controls, setControls] = useState<ExperimentControls | null>(null);
  const [command, setCommand] = useState(false);
  const [error, setError] = useState<ReturnType<typeof experimentError> | null>(null);
  const [result, setResult] = useState<Snapshot | null>(null);
  const [revision, renew] = useState(0);
  const currentSettings = useRef(settings);
  const currentLabels = useRef(labels);

  useEffect(() => {
    currentLabels.current = labels;
    renderer.current?.setLabels(labels);
  }, [labels]);

  useEffect(() => {
    currentSettings.current = settings;
    renderer.current?.setSettings(settings);
  }, [settings]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let alive = true;
    function release() {
      alive = false;
      renderer.current?.dispose();
      renderer.current = null;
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
    function show(event: PageTransitionEvent) {
      if (event.persisted) {
        setRenderStatus("loading");
        renew(value => value + 1);
      }
    }
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", show);
    void import("@rocket-laboratory/render-2d").then(({ CanvasRenderer }) => {
      if (!alive) return;
      const instance = new CanvasRenderer(element, failure => {
        renderer.current = null;
        setRenderStatus(failure);
      });
      instance.setSettings(currentSettings.current);
      instance.setLabels(currentLabels.current);
      if (!instance.initialize()) return;
      renderer.current = instance;
      const active = scene.current;
      if (active?.id) {
        instance.begin(active.id, educationFrame);
        if (active.latest) instance.receive(renderSnapshot(active.latest));
        if (active.done) instance.finish();
      }
      setRenderStatus("ready");
    }).catch(() => { if (alive) setRenderStatus("load"); });
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
      release();
    };
  }, [revision]);

  async function execute() {
    if (experiment.current || (linked && !linked.context)) return;
    const captured = linked?.context;
    const lifecycle = new AbortController();
    const active = { id: null as string | null, latest: null as Snapshot | null, done: false };
    experiment.current = lifecycle;
    scene.current = active;
    renderer.current?.reset();
    setRunning(true);
    setResult(null);
    setError(null);
    setStatus({ key: "running", example: selected });
    try {
      const { terminal } = await runExperiment(selected, lifecycle.signal, id => {
        active.id = id;
        renderer.current?.begin(id, educationFrame);
      }, value => {
        if (active.id !== value.science.runId || lifecycle.signal.aborted) return;
        active.latest = value;
        renderer.current?.receive(renderSnapshot(value));
        if (captured) setResult(value);
      }, captured ? {
        input: captured.association.profile.approved.snapshot,
        controls: value => { if (!lifecycle.signal.aborted && experiment.current === lifecycle) setControls(value); },
      } : undefined);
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
      if (experiment.current === lifecycle) {
        experiment.current = null;
        active.done = true;
        renderer.current?.finish();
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


  const ready = renderStatus === "ready";
  const Root = linked ? "section" : "main";
  return <Root className={linked ? "linked-observation" : "review"} data-theme={settings.theme}>
    {!linked && <header className="page-header">
      <div><a href="./">{productName}</a><h1>{text("renderTitle")}</h1>
        <p className="intro">{text("renderIntro")}</p>
      </div>
      <div className="page-preferences">
      {choose && <LanguageSelect locale={locale} choose={choose} />}
      <label>{text("theme")}<select value={settings.theme}
        onChange={event => setSettings({ ...settings, theme: event.target.value as RenderSettings["theme"] })}>
        <option value="dark">{text("dark")}</option><option value="light">{text("light")}</option>
      </select></label>
      </div>
    </header>}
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
    <div className="workspace">
      <section className="viewport-panel" aria-label={text("observation")}>
        <div className="view-toolbar">
          <label>{text("direction")}<select value={settings.view} disabled={!ready}
            onChange={event => setSettings({ ...settings, view: event.target.value as View })}>
            {views.map(id => <option key={id} value={id}>{text(id)}</option>)}
          </select></label>
          <div className="zoom-controls" role="group" aria-label={text("viewTools")}>
            <button disabled={!ready} onClick={() => renderer.current?.zoom(1.25)}>{text("zoomIn")}</button>
            <button disabled={!ready} onClick={() => renderer.current?.zoom(0.8)}>{text("zoomOut")}</button>
            <button disabled={!ready} onClick={() => renderer.current?.restoreView()}>{text("resetView")}</button>
            <button disabled={!ready || !result} onClick={() => renderer.current?.center()}>{text("center")}</button>
          </div>
        </div>
        <div className="viewport" role="region" aria-label={text("viewport")} aria-describedby={helpId}
          tabIndex={ready ? 0 : undefined} onKeyDown={event => operateView(event, renderer.current)}>
          <canvas ref={canvas} aria-hidden="true" hidden={!ready && renderStatus !== "loading"} />
          {!ready && <p className="viewport-message" role="status">{text(renderStatus)}</p>}
        </div>
        <p id={helpId} className="help">{text("viewHelp")}</p>
      </section>
      <aside className="inspector" aria-label={text("resultsSettings")}>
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
      </aside>
    </div>
  </Root>;
}
