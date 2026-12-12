import { useProductScreen } from "./product-screen";
import { ProductInspector } from "./product-inspector";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ReactNode, RefObject } from "react";
import { cameraLimits, cameraModes, cameraPixels, cameraTargets, defaultCamera, removeCameraPreset, resolveCamera,
  saveCameraPreset, visibleCameraCount } from "@rocket-laboratory/contracts/camera";
import type { CameraContext, CameraIntent, CameraMode, CameraPreset, CameraTarget } from "@rocket-laboratory/contracts/camera";
import type { LaunchDisplay, LaunchMoment } from "@rocket-laboratory/contracts/launch";
import type { RenderSettings, View } from "@rocket-laboratory/contracts/render";
import { defaultVehicleView } from "@rocket-laboratory/contracts/vehicle-view";
import type { AssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";
import { CameraProjectionCache, FrameBatch } from "@rocket-laboratory/render-2d/workspace";
import type { CameraGesture, CanvasFailure, CanvasRenderer } from "@rocket-laboratory/render-2d";
import type { SnapshotConsumer } from "@rocket-laboratory/render-2d/scene";
import { cameraText } from "@rocket-laboratory/i18n/camera";
import { componentText } from "@rocket-laboratory/i18n/components";
import { spaceportText } from "@rocket-laboratory/i18n/spaceport";
import { replayText } from "@rocket-laboratory/i18n/replay";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { productText } from "@rocket-laboratory/i18n/product";
import { ProductViewTools } from "./product-view-tools";
import { useAssemblyCanvas } from "./use-assembly-canvas";
import { useProject, useProjectLogos } from "./project-context";
import { LiveCaptureDetails } from "./replay-details";
import { operateView } from "./view-keyboard";
import "./camera-workspace.css";

const views = ["side", "front", "top"] as const;
const noSelection: readonly string[] = [];
const assemblyLabels = { part: (_id: string, name: string) => name, scale: () => "" };
const ignore = () => {};
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const automatic = (mode: CameraMode) => mode === "auto" || mode === "cinematic";
const compactQuery = "(max-width: 640px)";

function useMedia(query: string) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const changed = () => setMatches(media.matches);
    changed();
    media.addEventListener("change", changed);
    return () => media.removeEventListener("change", changed);
  }, [query]);
  return matches;
}

type Status = "loading" | "ready" | "unavailable";
type ScienceLabels = Parameters<CanvasRenderer["setLabels"]>[0];
type Unavailable = string | ((failure: CanvasFailure | "load") => string);
type DisplayInput = {
  launch?: { scene: AssemblyScene; display: LaunchDisplay; sink: RefObject<(moment: LaunchMoment) => void> };
  science?: { source: SnapshotConsumer; labels: ScienceLabels };
};

function CameraPane({ slot, current, intent, locale, settings, context, input, scheduler, cache, budget, help,
  multiple, select, changed, report, register, unavailable, overlay }: {
  slot: number; current: boolean; intent: CameraIntent; locale: Locale; settings: RenderSettings; context: CameraContext;
  input: DisplayInput; scheduler: FrameBatch; cache: CameraProjectionCache; budget: number; help: string;
  multiple: boolean; select: (slot: number) => void; changed: (slot: number, action: CameraGesture) => void;
  report: (slot: number, status: Status) => void; register: (slot: number, renderer: CanvasRenderer | null) => void;
  unavailable: Unavailable; overlay?: ReactNode;
}) {
  const ui = uiText(locale);
  const text = cameraText(locale);
  const plan = useMemo(() => resolveCamera(intent, context), [context, intent]);
  const logos = useProjectLogos();
  const params = useMemo(() => ({ scene: input.launch?.scene ?? null, settings: { ...settings, view: plan.view }, view: defaultVehicleView, logos,
    labels: assemblyLabels, ids: noSelection, primary: null, placementMode: false, gridStep: null, plan, budget,
    ...(input.launch && { launch: input.launch.display }), ...(input.science && { scienceLabels: input.science.labels }) }),
  [input, settings, plan, budget, logos]);
  const options = useMemo(() => ({ scheduler, cache, gesture: (action: CameraGesture) => changed(slot, action),
    ...(input.science && { source: input.science.source }) }), [scheduler, cache, changed, slot, input.science]);
  const { canvas, renderer, status, failure, generationKey, retry } = useAssemblyCanvas(params, ignore, true, options);
  useEffect(() => {
    register(slot, renderer.current);
    report(slot, status);
    return () => register(slot, null);
  }, [register, renderer, report, slot, status]);
  useEffect(() => () => report(slot, "loading"), [report, slot]);
  return <div className="camera-pane" data-active-camera={current} data-camera-id={slot + 1} data-camera-mode={intent.mode} data-camera-view={plan.view}
    data-camera-target={plan.anchor?.id} data-camera-effective={plan.mode} data-camera-zoom={intent.zoom} data-camera-pan={intent.pan.join(",")}
    data-camera-time={input.launch?.display.moment.sceneMs ?? input.science?.source.latest?.time.seconds}>
    <div className={input.launch ? "viewport launch-viewport" : "viewport"} role="region"
      aria-label={multiple ? text("pane", { number: new Intl.NumberFormat(locale).format(slot + 1) }) : ui("viewport")}
      aria-describedby={help} tabIndex={status === "ready" ? 0 : undefined}
      onFocus={() => select(slot)} onPointerDown={() => select(slot)}
      onKeyDown={event => operateView(event, renderer.current)}>
      <canvas key={generationKey} ref={canvas} aria-hidden="true" hidden={status === "unavailable"} />
      {status !== "ready" && <div className="viewport-message">
        <p>{status === "loading" ? ui("loading") : typeof unavailable === "string" ? unavailable : unavailable(failure)}</p>
        {status === "unavailable" && multiple && <button type="button" onClick={retry}>{text("retry")}</button>}
      </div>}
      {current && overlay}
    </div>
  </div>;
}

export function modeLabel(locale: Locale, mode: CameraMode) {
  return mode === "side" || mode === "front" || mode === "top" ? uiText(locale)(mode) : cameraText(locale)(mode);
}

function targetName(locale: Locale, target: CameraTarget) {
  if (target.facilityKind) return spaceportText(locale)(target.facilityKind);
  if (target.partKind && (target.id === target.name || !target.name)) return componentText(locale)(`part.${target.partKind}`);
  if (target.kind === "body") return uiText(locale)("namedObject", { name: target.id });
  return target.name ?? cameraText(locale)("rocket");
}

export function CameraWorkspace({ locale, settings, context, input, enabled = true, unavailable, help, overlay,
  onStatus, onView, onMode, product }: {
  locale: Locale; settings: RenderSettings; context: CameraContext; input: DisplayInput; enabled?: boolean;
  unavailable: Unavailable; help: string; overlay?: ReactNode;
  onStatus?: (ready: boolean, allUnavailable: boolean) => void;
  onView?: (view: View) => void;
  onMode?: (mode: CameraMode) => void;
  product?: { title: string; caption: string; settingsTarget: HTMLElement | null; showCounts: boolean };
}) {
  const text = cameraText(locale);
  const ui = uiText(locale);
  const productLabel = productText(locale);
  const project = useProject();
  const initialState = project?.initial?.cameras[input.launch ? "launch" : "science"];
  const projectRead = project?.read, projectUpdate = project?.update;
  const cameraKey = input.launch ? "launch" : "science";
  const helpId = useId();
  const number = new Intl.NumberFormat(locale);
  const compact = useMedia(compactQuery);
  const reduce = useMedia("(prefers-reduced-motion: reduce)");
  const environment = useMemo(() => ({ ...context, reducedMotion: reduce }), [context, reduce]);
  const [scheduler] = useState(() => new FrameBatch());
  const [cache] = useState(() => new CameraProjectionCache());
  const [intents, setIntents] = useState<readonly CameraIntent[]>(() => initialState?.intents ?? Array.from({ length: cameraLimits.views }, (_, i) =>
    defaultCamera("camera-" + (i + 1), i === 0 ? settings.view : views[(i - 1) % views.length]!, context.frame)));
  const screen = useProductScreen();
  const [count, setCount] = useState(() => initialState?.count ?? (screen === "cameras" ? cameraLimits.views : 1));
  const [active, setActive] = useState(0);
  const [statuses, setStatuses] = useState<readonly Status[]>(Array<Status>(cameraLimits.views).fill("loading"));
  const renderers = useRef<(CanvasRenderer | null)[]>(Array<CanvasRenderer | null>(cameraLimits.views).fill(null));
  const grid = useRef<HTMLDivElement>(null);
  const latestMoment = useRef<LaunchMoment | null>(null);
  const [presets, setPresets] = useState<readonly CameraPreset[]>(() => initialState?.presets ?? []);
  useEffect(() => {
    if (projectRead && projectUpdate) projectUpdate({ cameras: { ...projectRead().cameras, [cameraKey]: { intents, presets, count } } });
  }, [cameraKey, count, intents, presets, projectRead, projectUpdate]);
  const [chosen, setChosen] = useState("");
  const [name, setName] = useState("");
  const [notice, setNotice] = useState<"saved" | "presetFull" | "badPreset" | null>(null);
  const amount = visibleCameraCount(count, settings.quality, compact);
  const soleSlot = amount === 1 ? active : -1;
  const indices = amount === 1 ? [active] : Array.from({ length: amount }, (_, i) => i);
  const intent = intents[active]!;
  const plan = resolveCamera(intent, environment);
  const ready = statuses[active] === "ready";
  const anyReady = enabled && indices.some(index => statuses[index] === "ready");
  const allUnavailable = enabled && indices.every(index => statuses[index] === "unavailable");
  const targets = cameraTargets(intent.mode, context.targets);
  const isMirrored = amount < count;

  const select = useCallback((slot: number) => {
    if (slot === active) return;
    setActive(slot);
    setChosen("");
    setNotice(null);
  }, [active]);
  const report = useCallback((slot: number, status: Status) => setStatuses(before => before[slot] === status
    ? before : before.map((item, i) => i === slot ? status : item)), []);
  const register = useCallback((slot: number, renderer: CanvasRenderer | null) => { renderers.current[slot] = renderer; }, []);
  const change = useCallback((slot: number, edit: Partial<CameraIntent>) =>
    setIntents(before => before.map((item, i) => i === slot ? { ...item, ...edit } : item)), []);
  const changed = useCallback((slot: number, action: CameraGesture) => {
    const offset = renderers.current[slot]?.cameraOffset();
    setIntents(before => before.map((item, i) => {
      if (i !== slot) return item;
      if (action.kind === "reset") return { ...item, zoom: 1, pan: [0, 0] };
      const held = automatic(item.mode) && item.auto ? offset : undefined;
      const base = held ? { ...item, view: held.view, auto: false, zoom: clamp(held.zoom, cameraLimits.minZoom, cameraLimits.maxZoom),
        pan: [clamp(held.pan[0], -cameraLimits.pan, cameraLimits.pan), clamp(held.pan[1], -cameraLimits.pan, cameraLimits.pan)] as const } : item;
      if (action.kind === "zoom") return { ...base, zoom: clamp(base.zoom * action.factor, cameraLimits.minZoom, cameraLimits.maxZoom) };
      return { ...base, pan: [clamp(base.pan[0] + action.x, -cameraLimits.pan, cameraLimits.pan),
        clamp(base.pan[1] + action.y, -cameraLimits.pan, cameraLimits.pan)] };
    }));
  }, []);

  useEffect(() => { onStatus?.(anyReady, allUnavailable); }, [onStatus, anyReady, allUnavailable]);
  useEffect(() => { onView?.(plan.view); }, [onView, plan.view]);
  useEffect(() => { onMode?.(plan.mode); }, [onMode, plan.mode]);
  useEffect(() => () => cache.clear(), [cache, amount, enabled, soleSlot]);
  const launch = input.launch;
  const display = launch?.display;
  const sink = launch?.sink;
  useEffect(() => {
    if (!sink || !display || !enabled) return;
    latestMoment.current = display.moment;
    sink.current = moment => {
      latestMoment.current = moment;
      const next = { ...display, moment };
      for (const renderer of renderers.current) renderer?.setLaunchDisplay(next);
    };
    return () => { sink.current = ignore; };
  }, [sink, display, enabled]);

  function updatePreset(update: boolean) {
    const result = saveCameraPreset(presets, intent, name.trim(), update ? chosen : undefined);
    if (!result.ok) { setNotice(result.issue.code === "limit" ? "presetFull" : "badPreset"); return; }
    setPresets(result.value.presets);
    setChosen(result.value.id);
    setNotice("saved");
  }

  if (!enabled) return null;
  function changeCount(next: number) {
    setCount(next);
    if (active >= next) select(0);
  }
  const direction = (view: View) => change(active, { mode: "free", view, target: null });
  return <div className="camera-workspace" data-camera-count={amount}>
    {product?.showCounts && <div className="product-view-tools camera-count-tools" role="group" aria-label={text("count")}>
      {[1, 2, 3, 4].map(value => <button key={value} type="button" aria-pressed={count === value}
        onClick={() => changeCount(value)}>{productLabel("viewCount", { count: number.format(value) })}</button>)}
    </div>}
    {product && <div className="product-panel-title"><strong>{product.title}</strong><span>{product.caption}</span></div>}
    {!product && <div className="view-toolbar">
      <label>{ui("direction")}<select value={plan.view} disabled={!ready}
        onChange={event => direction(event.currentTarget.value as View)}>
        {views.map(view => <option key={view} value={view}>{ui(view)}</option>)}
      </select></label>
      <div className="zoom-controls" role="group" aria-label={ui("viewTools")}>
        <button disabled={!ready} onClick={() => changed(active, { kind: "zoom", factor: 1.25 })}>{ui("zoomIn")}</button>
        <button disabled={!ready} onClick={() => changed(active, { kind: "zoom", factor: 0.8 })}>{ui("zoomOut")}</button>
        <button disabled={!ready} onClick={() => changed(active, { kind: "reset" })}>{ui("resetView")}</button>
        {input.science && <button disabled={!ready || !context.targets.length}
          onClick={() => change(active, { mode: "rocket", target: null, pan: [0, 0] })}>{ui("center")}</button>}
      </div>
    </div>}
    {!product && isMirrored && <p className="help">{text("single")}</p>}
    <div className="camera-grid" ref={grid} data-multiple={amount > 1}>
      {indices.map(slot => <CameraPane key={slot} slot={slot} current={slot === active} intent={intents[slot]!} locale={locale}
        settings={settings} context={environment} input={input} scheduler={scheduler} cache={cache}
        budget={cameraPixels(settings.quality, amount)} help={helpId} multiple={amount > 1} select={select}
        changed={changed} report={report} register={register} unavailable={unavailable} overlay={overlay} />)}
    </div>
    {product && <ProductViewTools locale={locale} view={plan.view} enabled={ready} direction={direction}
      zoom={factor => changed(active, { kind: "zoom", factor })} reset={() => changed(active, { kind: "reset" })} />}
    {(() => {
      const controls = <details className="camera-controls" open={screen === "cameras" || undefined}>
      <summary>{text("cameras")}</summary>
      <ProductInspector locale={locale} name={text("presetMode")} sheet={screen === "cameras" && !product}>
      <div className="camera-inputs">
        {product && isMirrored && <p className="help">{text("single")}</p>}
        <label>{text("count")}<select value={count} onChange={event => changeCount(Number(event.currentTarget.value))}>
          {[1, 2, 3, 4].map(value => <option key={value} value={value}>{number.format(value)}</option>)}
        </select></label>
        <div className="camera-selectors" role="group" aria-label={text("cameras")}>
          {Array.from({ length: count }, (_, index) => <button key={index} type="button" aria-pressed={active === index}
            onClick={() => select(index)}>{text("pane", { number: number.format(index + 1) })}</button>)}
        </div>
        <label>{text("presetMode")}<select value={intent.mode} onChange={event =>
          change(active, { mode: event.currentTarget.value as CameraMode, target: null, auto: true, pan: [0, 0], zoom: 1 })}>
          {cameraModes.map(mode => <option value={mode} key={mode}>{modeLabel(locale, mode)}</option>)}
        </select></label>
        {targets.length > 0 && <label>{text("target")}<select value={intent.target?.id ?? ""} onChange={event => {
          const target = targets.find(item => item.id === event.currentTarget.value);
          change(active, { target: target ? { kind: target.kind, id: target.id } : null });
        }}>
          <option value="">{text("defaultTarget")}</option>
          {intent.target && !targets.some(target => target.id === intent.target?.id) &&
            <option disabled value={intent.target.id}>{text("targetMissing")}</option>}
          {targets.map(target => <option key={target.kind + "/" + target.id} value={target.id}>{targetName(locale, target)}</option>)}
        </select></label>}
        {automatic(intent.mode) && !intent.auto && <div><p className="help">{text("autoPaused")}</p>
          <button type="button" onClick={() => change(active, { auto: true, zoom: 1, pan: [0, 0] })}>{text("resume")}</button></div>}
        {plan.notice && <p role="status">{text(plan.notice)}</p>}
        <details><summary>{text("personal")}</summary>
          <div className="camera-inputs">
            <label>{text("personal")}<select value={chosen} onChange={event => {
              const item = presets.find(preset => preset.intent.id === event.currentTarget.value);
              setChosen(item?.intent.id ?? "");
              setName(item?.name ?? "");
              setNotice(null);
              if (item) change(active, { ...item.intent, id: intent.id });
            }}>
              <option value="">{text("newPreset")}</option>
              {presets.map(item => <option key={item.intent.id} value={item.intent.id}>{item.name}</option>)}
            </select></label>
            <label>{text("name")}<input value={name} maxLength={cameraLimits.name} onChange={event => setName(event.currentTarget.value)} /></label>
            <div className="camera-selectors">
              <button type="button" onClick={() => updatePreset(false)}>{text("save")}</button>
              <button type="button" disabled={!chosen} onClick={() => updatePreset(true)}>{text("update")}</button>
              <button type="button" disabled={!chosen} onClick={() => {
                setPresets(removeCameraPreset(presets, chosen)); setChosen(""); setNotice(null);
              }}>{text("remove")}</button>
            </div>
            {notice && <p role={notice === "saved" ? "status" : "alert"}>{text(notice)}</p>}
          </div>
        </details>
      </div>
      </ProductInspector>
    </details>;
      const detail = <><p id={helpId} className="help">{help}{anyReady && <> {ui("viewHelp")}</>}</p>
      {controls}<LiveCaptureDetails locale={locale} available={ready} supportsLayout={amount > 1}
      sources={all => [...(grid.current?.querySelectorAll<HTMLCanvasElement>(all ? "canvas" : "[data-active-camera=true] canvas") ?? [])]
        .filter(canvas => !canvas.hidden && canvas.width > 0 && canvas.height > 0)}
      labels={() => {
        const words = replayText(locale);
        const moment = latestMoment.current;
        const sample = input.science?.source.latest;
        const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
        return input.launch ? [words("fiction"), words("sceneTime") + " · " + format.format(moment?.sceneMs ?? 0) + " ms"] :
          sample ? [words("science"), words("sampleTime") + " · " + format.format(sample.time.seconds) + " s"] : [words("science")];
      }} /></>;
      return product ? product.settingsTarget && createPortal(detail, product.settingsTarget) : detail;
    })()}
  </div>;
}
