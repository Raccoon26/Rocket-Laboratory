import { useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { defaultCamera, cameraModes, cameraTargets } from "@rocket-laboratory/contracts/camera";
import type { CameraIntent } from "@rocket-laboratory/contracts/camera";
import { playback, playbackReducer, replayRates, setCameraKey, stepReplay } from "@rocket-laboratory/contracts/replay";
import type { CameraTrack, ReplayRate } from "@rocket-laboratory/contracts/replay";
import type { RenderSettings, View } from "@rocket-laboratory/contracts/render";
import type { AnalysisRun, Metric } from "@rocket-laboratory/contracts/telemetry";
import type { MissionRecord, VehicleHistory } from "@rocket-laboratory/contracts/vehicle-history";
import { analysisText } from "@rocket-laboratory/i18n/analysis";
import { cameraText } from "@rocket-laboratory/i18n/camera";
import { experimentText } from "@rocket-laboratory/i18n/experiments";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { replayText } from "@rocket-laboratory/i18n/replay";
import { uiText } from "@rocket-laboratory/i18n/ui";
import type { CanvasRenderer } from "@rocket-laboratory/render-2d";
import { useProject, useProjectLogos } from "./project-context";
import ReplayMedia, { paintOverlay } from "./replay-media";
import { useProductScreen } from "./product-screen";
import { ProductInspector } from "./product-inspector";
import { fromAnalysis, fromMission, replayContext, replayEvent, replayLabels, replayPicture, replayRenderer } from "./replay-scene";
import type { ReplaySource } from "./replay-scene";
import { ReportExports } from "./replay-report";
import "./replay.css";

type ReplayInput = { locale: Locale; theme: RenderSettings["theme"] } & (
  { run: AnalysisRun; other?: AnalysisRun | undefined; units?: Partial<Record<Metric, string>>;
    reportDetails?: (run: AnalysisRun, peer: AnalysisRun | undefined, locale: Locale) => ReactNode } |
  { mission: MissionRecord; journal: VehicleHistory }
);
const noTrack: CameraTrack = [];
const views = ["side", "front", "top"] as const;

function ReplayView({ source, at, camera, track, settings, locale, reduce, canvas, onCanvas, Renderer, compact }: {
  source: ReplaySource; at: number; camera: CameraIntent; track: CameraTrack; settings: RenderSettings; locale: Locale;
  reduce: boolean; canvas: RefObject<HTMLCanvasElement | null>; onCanvas: (value: boolean) => void;
  Renderer: typeof CanvasRenderer | null | undefined;
  compact: boolean;
}) {
  const logos = useProjectLogos();
  const handle = useRef<ReturnType<typeof replayRenderer>>(null);
  const render = useRef(() => {});
  const text = replayText(locale);
  const picture = replayPicture(source, at);
  const lines = replayLabels(source, at, locale, picture);
  const [available, setAvailable] = useState(false);
  const show = source.kind === "science" || !!source.session;

  useLayoutEffect(() => {
    if (!Renderer || !show || !canvas.current) return;
    const element = canvas.current;
    const failure = () => {
      handle.current = null;
      element.width = element.height = 0;
      setAvailable(false);
      onCanvas(false);
    };
    handle.current = replayRenderer(Renderer, element, source, logos, failure);
    if (!handle.current) return;
    setAvailable(true);
    onCanvas(true);
    const observer = new ResizeObserver(() => render.current());
    observer.observe(element);
    return () => {
      observer.disconnect();
      handle.current?.dispose();
      handle.current = null;
      element.width = element.height = 0;
    };
  }, [Renderer, canvas, logos, onCanvas, show, source]);

  useLayoutEffect(() => {
    render.current = () => {
      const element = canvas.current;
      if (!element || !handle.current) return;
      const rect = element.getBoundingClientRect();
      const ratio = Math.min(1.5, devicePixelRatio, Math.sqrt(921_600 / (rect.width * rect.height)));
      const width = Math.max(1, Math.floor(rect.width * ratio)), height = Math.max(1, Math.floor(rect.height * ratio));
      if (element.width !== width) element.width = width;
      if (element.height !== height) element.height = height;
      handle.current.draw(at, camera, track, settings, locale, reduce);
    };
    render.current();
  }, [Renderer, at, camera, canvas, locale, reduce, settings, track]);

  const description = lines.map((line, index) => <p key={index}>{line}</p>);
  return <figure className="replay-view">
    {show && <canvas ref={canvas} role="img" aria-label={text(source.kind) + " · " + text("camera")} hidden={!available} />}
    {!available && <p>{show && Renderer === undefined ? uiText(locale)("loading") : text(show ? "canvas" : "missing")}</p>}
    <figcaption data-replay-observation={picture.kind === "science" ? picture.status : picture.event?.kind}>
      {compact && available ? <details><summary>{uiText(locale)("details")}</summary>{description}</details> : description}
    </figcaption>
  </figure>;
}

function Controls({ source, peer, locale, settings, reports }: {
  source: ReplaySource; peer: ReplaySource | null; locale: Locale; settings: RenderSettings; reports?: ReactNode;
}) {
  const full = source.record.range!;
  const screen = useProductScreen();
  const text = replayText(locale), ui = uiText(locale), words = cameraText(locale), analysis = analysisText(locale);
  const project = useProject();
  const logos = useProjectLogos();
  const presets = project?.read().cameras[source.kind === "science" ? "science" : "launch"]?.presets ?? [];
  const [state, dispatch] = useReducer(playbackReducer, full, playback);
  const [bounds, setBounds] = useState<readonly [string, string]>(() => full.map(String) as [string, string]);
  const [invalid, setInvalid] = useState(false);
  const [camera, setCamera] = useState(() => defaultCamera("replay-camera", settings.view, source.frame));
  const [track, setTrack] = useState<CameraTrack>(noTrack);
  const [useTrack, setUseTrack] = useState(true);
  const [trackLimit, setTrackLimit] = useState(false);
  const [compare, setCompare] = useState(false);
  const [available, onCanvas] = useState(false);
  const [peerAvailable, onPeerCanvas] = useState(false);
  const [Renderer, setRenderer] = useState<typeof CanvasRenderer | null>();
  const [reduce, setReduce] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const canvas = useRef<HTMLCanvasElement>(null), otherCanvas = useRef<HTMLCanvasElement>(null);
  const id = useId();
  useEffect(() => {
    let live = true;
    void import("@rocket-laboratory/render-2d").then(({ CanvasRenderer }) => {
      if (live) setRenderer(() => CanvasRenderer);
    }).catch(() => { if (live) setRenderer(null); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduce(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    if (state.status !== "playing") return;
    let frame: number, last = performance.now();
    const interval = reduce || settings.quality === "low" ? 64 : 32;
    function advance(now: number) {
      const ms = now - last;
      if (ms >= interval) {
        dispatch({ type: "tick", seconds: Math.min(ms, 150) / 1000 });
        last = now;
      }
      frame = requestAnimationFrame(advance);
    }
    const pauseHidden = () => { if (document.hidden) dispatch({ type: "pause" }); };
    frame = requestAnimationFrame(advance);
    document.addEventListener("visibilitychange", pauseHidden);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("visibilitychange", pauseHidden); };
  }, [reduce, settings.quality, state.status]);

  const [start, end] = state.range;
  const at = state.at;
  const picture = replayPicture(source, at);
  const context = replayContext(source, picture, reduce);
  const targets = cameraTargets(camera.mode, context.targets);
  const activeTrack = useTrack ? track : noTrack;
  const rangeStep = Math.min(0.01, (end - start) / 100);
  const num = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 });
  const seek = (seconds: number) => dispatch({ type: "seek", seconds });
  const events = source.kind === "fiction" ? source.record.events.map(marker =>
    ({ at: marker.at, seq: marker.sequence, kind: marker.value.kind, label: replayEvent(locale, marker.value.kind) })) :
    source.record.samples.filter(marker => marker.value.eventId !== null).map(marker =>
      ({ at: marker.at, seq: marker.sequence, kind: "science", label: analysis("event") + " " + marker.value.eventId }));
  const peerRange = peer?.record.range, peerCamera = useMemo(() => defaultCamera("replay-peer", settings.view, peer?.frame ?? source.frame), [peer, settings.view, source.frame]);
  const relative = at - full[0];
  const peerTime = peerRange ? peerRange[0] + relative : 0;
  const peerVisible = compare && peer && peerRange && peerTime <= peerRange[1];
  const labels = () => replayLabels(source, at, locale, picture);
  function applyBounds() {
    const a = bounds[0].trim() ? Number(bounds[0]) : NaN, b = bounds[1].trim() ? Number(bounds[1]) : NaN;
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < full[0] || b > full[1] || a > b) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    if (a !== start || b !== end) dispatch({ type: "range", range: [a, b] });
  }
  function rewind() {
    setBounds([String(full[0]), String(full[1])]);
    setInvalid(false);
    dispatch({ type: "range", range: full });
    dispatch({ type: "stop" });
  }

  const workspace = screen === "replay" || screen === "export" ? screen : undefined;
  const outputs = <div key="replay-output" className="replay-output">
    <ProductInspector locale={locale} name={text("capture")} sheet={screen === "export"}>
      <ReplayMedia locale={locale} available={available} supportsLayout={!!peerVisible && peerAvailable}
        sources={all => [canvas.current, ...(all && peerVisible && peerAvailable ? [otherCanvas.current] : [])]
          .filter((item): item is HTMLCanvasElement => item !== null && !item.hidden)}
        labels={labels} offline={{ range: state.range, setup: (element, overlay) => {
          let failed = false;
          if (!Renderer) throw new Error("canvas");
          const renderer = replayRenderer(Renderer, element, source, logos, () => { failed = true; });
          if (!renderer) throw new Error("canvas");
          return { draw(position) {
            const shown = renderer.draw(position, camera, activeTrack, settings, locale, reduce);
            if (failed) throw new Error("canvas");
            if (overlay) paintOverlay(element, replayLabels(source, position, locale, shown));
          }, dispose: renderer.dispose };
        } }} />
      {workspace === "export" && reports}
    </ProductInspector>
  </div>;

  return <section className="replay-player" aria-label={text(source.kind)} data-replay-state={state.status} data-replay-at={at}
    data-replay-layout={workspace}>
    <div className="replay-overview">
      <p>{text(source.kind)} · {text("recordTime")} · {source.record.createdAt === null ? analysis("missing") :
        new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "medium" }).format(source.record.createdAt)}</p>
      {full[0] === full[1] && <p>{text(source.kind === "science" ? "still" : "stillFiction")}</p>}
      {source.kind === "science" && source.run.limited && <p>{text("limited")}</p>}
    </div>
    <div className="replay-stage">
      <div className="replay-views" data-compare={compare}>
        <ReplayView source={source} at={at} camera={camera} track={activeTrack} settings={settings} locale={locale} compact={!!workspace}
          reduce={reduce} canvas={canvas} onCanvas={onCanvas} Renderer={Renderer} />
        {peerVisible ? <ReplayView source={peer} at={peerTime} camera={peerCamera} track={noTrack} settings={settings} locale={locale} compact={!!workspace}
          reduce={reduce} canvas={otherCanvas} onCanvas={onPeerCanvas} Renderer={Renderer} /> : compare && <p>{text("gap")}</p>}
      </div>
      <div className="replay-buttons">
        <button type="button" disabled={end <= start} onClick={() => dispatch({ type: "start" })}>{text("play")}</button>
        <button type="button" disabled={end <= start} onClick={() => dispatch({ type: state.status === "playing" ? "pause" : "resume" })}>
          {text(state.status === "playing" ? "pause" : "resume")}</button>
        <button type="button" onClick={() => dispatch({ type: "stop" })}>{text("stop")}</button>
        <button type="button" onClick={rewind}>{text("rewind")}</button>
        {([-1, 1] as const).map(direction => <button key={direction} type="button" disabled={end <= start} onClick={() =>
          seek(source.kind === "science" ? stepReplay(source.record.samples, at, direction) : stepReplay(source.record.events, at, direction))}>
          {text(direction < 0 ? "previous" : "next")}</button>)}
      </div>
      <p role="status">{text(state.status)}</p>
      <label className="replay-timeline">{text("seek")} · {text("playTime")} · {num.format(relative)} s
        <input type="range" min={start} max={end} step={rangeStep > 0 ? "any" : 1} value={at} disabled={end <= start}
          aria-valuetext={num.format(relative) + " s"}
          onKeyDown={event => {
            const key = event.key;
            if (["ArrowLeft", "ArrowDown", "ArrowRight", "ArrowUp"].includes(key)) {
              event.preventDefault();
              seek(at + (key === "ArrowLeft" || key === "ArrowDown" ? -1 : 1) * rangeStep);
            }
          }}
          onChange={event => seek(event.currentTarget.valueAsNumber)} /></label>
    </div>
    {workspace === "export" && outputs}
    <div className="replay-settings">
      <div className="replay-fields">
        {[0, 1].map(i => <label key={i}>{text(i === 0 ? "start" : "end")}
          <input type="number" min={full[0]} max={full[1]} step="any" value={bounds[i]} aria-describedby={invalid ? id : undefined}
            aria-invalid={invalid} onChange={event => {
              const value = event.currentTarget.value;
              setBounds(before => i === 0 ? [value, before[1]] : [before[0], value]);
              setInvalid(false);
            }} onBlur={applyBounds} onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} /></label>)}
        <label>{text("rate")}<select aria-label={text("rate")} value={state.rate}
          onChange={event => dispatch({ type: "rate", rate: Number(event.currentTarget.value) as ReplayRate })}>
          {replayRates.map(rate => <option key={rate} value={rate}>{num.format(rate)}×</option>)}
        </select></label>
        {events.length > 0 && <label>{text("events")}<select name="replay-event" aria-label={text("events")} value="" onChange={event => {
          const marker = events.find(item => String(item.seq) === event.currentTarget.value);
          if (!marker) return;
          if (marker.at < start || marker.at > end) {
            setBounds([String(full[0]), String(full[1])]);
            setInvalid(false);
            dispatch({ type: "range", range: full });
          }
          seek(marker.at);
        }}><option value="">{analysis("none")}</option>
          {events.map(event => <option key={event.seq} value={event.seq} data-replay-kind={event.kind}>{event.label} · {num.format(event.at)} s</option>)}
        </select></label>}
      </div>
      {invalid && <p id={id} role="alert">{text("bound")}</p>}
      <label><input type="checkbox" checked={state.repeat} onChange={event => dispatch({ type: "repeat", repeat: event.currentTarget.checked })} /> {text("repeat")}</label>
      <details open={workspace === "replay" || undefined}>
        <summary>{text("camera")}</summary>
        <div className="replay-fields">
          <label>{words("presetMode")}<select aria-label={words("presetMode")} value={camera.mode} onChange={event => {
            const mode = event.currentTarget.value as CameraIntent["mode"];
            setCamera(value => ({ ...value, mode, target: null, auto: true }));
          }}>{cameraModes.map(mode => <option value={mode} key={mode}>{mode === "side" || mode === "front" || mode === "top" ? ui(mode) : words(mode)}</option>)}</select></label>
          <label>{ui("direction")}<select aria-label={ui("direction")} value={camera.view} onChange={event => {
            const view = event.currentTarget.value as View;
            setCamera(value => ({ ...value, view, mode: "free", target: null }));
          }}>{views.map(view => <option key={view} value={view}>{ui(view)}</option>)}</select></label>
          {targets.length > 0 && <label>{words("target")}<select aria-label={words("target")} value={camera.target?.id ?? ""} onChange={event => {
            const item = targets.find(target => target.id === event.currentTarget.value);
            setCamera(value => ({ ...value, target: item ? { id: item.id, kind: item.kind } : null }));
          }}><option value="">{words("defaultTarget")}</option>
            {camera.target && !targets.some(target => target.id === camera.target?.id) &&
              <option value={camera.target.id} disabled>{words("targetMissing")}</option>}
            {targets.map(target => <option key={target.id} value={target.id}>{target.name ?? target.id}</option>)}
          </select></label>}
          {presets.some(preset => preset.intent.frame === source.frame) && <label>{words("personal")}<select aria-label={words("personal")} value="" onChange={event => {
            const saved = presets.find(item => item.intent.id === event.currentTarget.value && item.intent.frame === source.frame);
            if (saved) setCamera({ ...saved.intent, id: camera.id });
          }}><option value="">{analysis("none")}</option>
            {presets.filter(preset => preset.intent.frame === source.frame).map(preset =>
              <option key={preset.intent.id} value={preset.intent.id}>{preset.name}</option>)}</select></label>}
        </div>
        <div className="replay-buttons">
          <button type="button" onClick={() => {
            const next = setCameraKey(track, at, camera, full);
            setTrackLimit(next === track);
            setTrack(next);
          }}>{text("mark")}</button>
          <button type="button" disabled={!track.length} onClick={() => { setTrack(noTrack); setTrackLimit(false); }}>{text("clear")}</button>
        </div>
        <label><input type="checkbox" checked={useTrack} onChange={event => setUseTrack(event.currentTarget.checked)} /> {text("track")}</label>
        {trackLimit && <p role="alert">{text("trackLimit")}</p>}
        {track.length > 0 && <ol>{track.map(point => <li key={point.at}><button type="button" onClick={() => seek(point.at)}>
          {num.format(point.at)} s · {point.value.mode === "side" || point.value.mode === "front" || point.value.mode === "top" ?
            ui(point.value.mode) : words(point.value.mode)}
        </button></li>)}</ol>}
      </details>
      {peerRange && <label><input type="checkbox" checked={compare} onChange={event => setCompare(event.currentTarget.checked)} /> {text("compare")}</label>}
      {compare && <p>{text("compareHelp")}</p>}
    </div>
    {workspace !== "export" && outputs}
    {workspace !== "export" && reports && <div className="replay-record-exports">{reports}</div>}
  </section>;
}

export default function ReplayPanel(props: ReplayInput) {
  const { locale, theme } = props;
  const project = useProject();
  const saved = project?.read().views["run" in props ? "science" : "launch"];
  const settings = useMemo<RenderSettings>(() => saved ? { ...saved, theme } : {
    quality: "standard", theme, view: "side", hiddenLayers: [],
  }, [saved, theme]);
  // Opening a replay pins the available immutable record so late worker results cannot move the timeline.
  const [source] = useState(() => "run" in props ? fromAnalysis(props.run) : fromMission(props.mission, props.journal, settings));
  const other = "run" in props ? props.other : undefined;
  const peer = useMemo(() => other ? fromAnalysis(other) : null, [other]);
  const reports = "run" in props && source.kind === "science" && <ReportExports locale={locale}
    title={experimentText(locale, source.run.input.profile)} run={source.run} peer={other} units={props.units} details={props.reportDetails} />;
  return <>
    {source.record.range ? <Controls source={source} peer={peer} settings={settings} locale={locale} reports={reports} /> :
      <><p>{replayText(locale)("empty")}</p>{reports}</>}
  </>;
}
