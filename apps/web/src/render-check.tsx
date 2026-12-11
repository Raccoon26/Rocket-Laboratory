import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { createRoot } from "react-dom/client";
import type { Layer, Quality, RenderSettings, View } from "@rocket-laboratory/contracts/render";
import type { Snapshot } from "@rocket-laboratory/contracts/cpu";
import type { CanvasFailure, CanvasRenderer } from "@rocket-laboratory/render-2d";
import { educationFrame, experimentError, experiments, renderSnapshot, runExperiment } from "./render-experiment";
import type { Experiment } from "./render-experiment";
import { experimentHints, experimentText } from "@rocket-laboratory/i18n/experiments";
import { translate } from "@rocket-laboratory/i18n/locale";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { productName, uiText } from "@rocket-laboratory/i18n/ui";
import type { UiText } from "@rocket-laboratory/i18n/ui";
import { LanguageSelect, useSiteLocale } from "./site-language";
import "./render-check.css";

const views = ["side", "front", "top"] as const;
const qualities = ["low", "standard", "high"] as const;
type RenderStatus = "loading" | "ready" | CanvasFailure | "load";
const initialSettings: RenderSettings = { view: "top", quality: "standard", theme: "dark", hiddenLayers: [] };
const nudge = 40;
const verification = {
  VALIDATED: "validated", LIMITED: "limited", EXPERIMENTAL: "experimental", UNVERIFIED: "unverified",
} as const;

function bodyLabel(text: UiText, index: number, count: number) {
  return count === 1 ? text("object") : text("namedObject", { name: String.fromCharCode(65 + index) });
}

function ResultData({ result, locale }: { result: Snapshot | null; locale: Locale }) {
  const text = uiText(locale);
  const readable = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
  const seconds = new Intl.NumberFormat(locale, { style: "unit", unit: "second", unitDisplay: "short", maximumFractionDigits: 3 });
  const number = (value: number) => readable.format(Math.abs(value) < 0.0005 ? 0 : value);
  if (!result) return <p className="help">{text("empty")}</p>;
  const { science, education } = result;
  const rows = renderSnapshot(result).states;
  return <>
    <p className="elapsed">{text("elapsed", { time: seconds.format(science.time.seconds) })}</p>
    {rows.map((body, index) => <section className="body-result" key={body.bodyId ?? body.stateId}>
      <h3><span aria-hidden="true">{index === 0 ? "●" : "■"}</span> {bodyLabel(text, index, rows.length)}</h3>
      <dl className="facts">
        <dt>{text("originPosition")}</dt>
        <dd>{body.position.map((value, axis) => ["X", "Y", "Z"][axis] + " " + number(value)).join(" · ")} m</dd>
        <dt>{text("speed")}</dt><dd>{number(Math.hypot(...body.velocity))} m/s</dd>
        {body.rotation?.angularVelocity && <><dt>{text("angularSpeed")}</dt><dd>{number(Math.hypot(...body.rotation.angularVelocity))} rad/s</dd></>}
      </dl>
    </section>)}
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

function RenderReview() {
  const { locale, choose } = useSiteLocale("renderTitle");
  const text = useMemo(() => uiText(locale), [locale]);
  const labels = useMemo(() => {
    const number = new Intl.NumberFormat(locale, { maximumSignificantDigits: 6 });
    return { body: (index: number, count: number) => bodyLabel(text, index, count),
      time: (seconds: number) => text("physicsTime") + " · " + number.format(seconds) + " s" };
  }, [locale, text]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<CanvasRenderer | null>(null);
  const experiment = useRef<AbortController | null>(null);
  const scene = useRef<{ id: string | null; latest: Snapshot | null; done: boolean } | null>(null);
  const [selected, select] = useState<Experiment>("constant-force");
  const [settings, setSettings] = useState(initialSettings);
  const [renderStatus, setRenderStatus] = useState<RenderStatus>("loading");
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<{ key: "running" | "completed" | "ended" | "interrupted"; example?: Experiment } | null>(null);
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
    if (experiment.current) return;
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
      });
      setResult(terminal.last);
      setStatus({ key: terminal.state === "COMPLETED" ? "completed" : "ended", example: selected });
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
      }
    }
  }

  function toggleLayer(layer: Layer, show: boolean) {
    setSettings(value => ({ ...value, hiddenLayers: show ? value.hiddenLayers.filter(item => item !== layer)
      : [...value.hiddenLayers, layer] }));
  }

  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    const target = renderer.current;
    if (!target || event.altKey || event.ctrlKey || event.metaKey || event.target !== event.currentTarget) return;
    switch (event.key) {
      case "ArrowLeft": target.pan(-nudge, 0); break;
      case "ArrowRight": target.pan(nudge, 0); break;
      case "ArrowUp": target.pan(0, -nudge); break;
      case "ArrowDown": target.pan(0, nudge); break;
      case "+": case "=": target.zoom(1.25); break;
      case "-": target.zoom(0.8); break;
      case "Home": target.restoreView(); break;
      default: return;
    }
    event.preventDefault();
  }

  const ready = renderStatus === "ready";
  return <main className="review" data-theme={settings.theme}>
    <header className="page-header">
      <div><a href="./">{productName}</a><h1>{text("renderTitle")}</h1>
        <p className="intro">{text("renderIntro")}</p>
      </div>
      <div className="page-preferences">
      <LanguageSelect locale={locale} choose={choose} />
      <label>{text("theme")}<select value={settings.theme}
        onChange={event => setSettings({ ...settings, theme: event.target.value as RenderSettings["theme"] })}>
        <option value="dark">{text("dark")}</option><option value="light">{text("light")}</option>
      </select></label>
      </div>
    </header>
    <section className="experiment-panel" aria-label={text("experiment")}>
      <div className="experiment-controls">
        <label>{text("examples")}<select value={selected} disabled={running} onChange={event => select(event.target.value as Experiment)}>
          {experiments.map(id => <option key={id} value={id}>{experimentText(locale, id)}</option>)}
        </select></label>
        <button className="primary" onClick={() => void execute()} disabled={running}>{text("run")}</button>
      </div>
      <p className="help">{translate(locale, experimentHints[selected])}</p>
      <div role="status">{status && text(status.key, status.example ? { name: experimentText(locale, status.example) } : undefined)}</div>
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
        <div className="viewport" role="region" aria-label={text("viewport")} aria-describedby="view-help"
          tabIndex={ready ? 0 : undefined} onKeyDown={keyboard}>
          <canvas ref={canvas} aria-hidden="true" hidden={!ready && renderStatus !== "loading"} />
          {!ready && <p className="viewport-message" role="status">{text(renderStatus)}</p>}
        </div>
        <p id="view-help" className="help">{text("viewHelp")}</p>
      </section>
      <aside className="inspector" aria-label={text("resultsSettings")}>
        <section aria-label={text("result")}>
          <h2>{text("result")}</h2>
          <ResultData result={result} locale={locale} />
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
  </main>;
}

createRoot(document.getElementById("render-review")!).render(<RenderReview />);
