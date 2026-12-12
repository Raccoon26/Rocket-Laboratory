import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ProductInspector } from "./product-inspector";
import { ProductViewTools } from "./product-view-tools";
import { useWorkspaceHeader } from "./product-screen";
import { useOfflineActivity } from "./offline-activity";
import type { FormEvent, KeyboardEvent, PointerEvent } from "react";
import { buildSpaceportScene, createSpaceport, daylights, facilityKinds, facilityRegistry, skies, spaceportLimits, terrains } from "@rocket-laboratory/contracts/spaceport";
import type { Facility, FacilityKind, SpaceportEnvironment } from "@rocket-laboratory/contracts/spaceport";
import { editSpaceport, facilityGridStep, startSpaceportHistory, translateFacilities, travelSpaceport } from "@rocket-laboratory/contracts/spaceport-editor";
import type { SpaceportEdit, SpaceportHistory } from "@rocket-laboratory/contracts/spaceport-editor";
import type { Quality, RenderSettings, View } from "@rocket-laboratory/contracts/render";
import type { VisualVector } from "@rocket-laboratory/contracts/vehicle";
import { defaultVehicleView } from "@rocket-laboratory/contracts/vehicle-view";
import { surfaces } from "@rocket-laboratory/contracts/component-shapes";
import type { Surface } from "@rocket-laboratory/contracts/component-shapes";
import { decimalFor, parseNumber } from "@rocket-laboratory/contracts/inputs";
import { assemblyText } from "@rocket-laboratory/i18n/assembly";
import { componentText } from "@rocket-laboratory/i18n/components";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { spaceportText } from "@rocket-laboratory/i18n/spaceport";
import { launchText } from "@rocket-laboratory/i18n/launch";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { vehicleText } from "@rocket-laboratory/i18n/vehicle";
import { productText } from "@rocket-laboratory/i18n/product";
import { LanguageSelect } from "./site-language";
import { useAssemblyCanvas } from "./use-assembly-canvas";
import { operateView } from "./view-keyboard";
import "./spaceport-editor.css";

const views = ["top", "side", "front"] as const;
const viewAxes = { side: [0, 2], front: [1, 2], top: [0, 1] } as const;
const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as const;
const zero: VisualVector = [0, 0, 0];
const mime = "application/x-rocket-laboratory-facility";

function FacilityFields({ facility, locale, onDirty, onEdit }: {
  facility: Facility; locale: Locale; onDirty: (value: boolean) => void; onEdit: (change: SpaceportEdit) => boolean;
}) {
  const words = spaceportText(locale);
  const assembly = assemblyText(locale);
  const text = componentText(locale);
  const formId = useId();
  const draftOf = useCallback(() => [...facility.position, facility.heading, ...facility.size].map(String), [facility]);
  const [fields, setFields] = useState(draftOf);
  const [color, setColor] = useState(facility.color);
  const [surface, setSurface] = useState(facility.surface);
  const { offset, minSize, maxSize } = spaceportLimits;
  const labels = [assembly("posX"), assembly("posY"), assembly("posZ"), words("heading"), words("sizeX"), words("sizeY"), words("sizeZ")];
  const ranges = [[-offset, offset], [-offset, offset], [-offset, offset], [-180, 180], [minSize, maxSize],
    [minSize, maxSize], [minSize, maxSize]] as const;
  const values = fields.map(value => {
    const parsed = parseNumber(value, decimalFor(locale));
    return parsed.ok ? parsed.value : NaN;
  });
  const valid = values.map((value, i) => Number.isFinite(value) && value >= ranges[i]![0] && value <= ranges[i]![1]);
  const colorValid = /^#[\da-fA-F]{6}$/u.test(color);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = valid.indexOf(false);
    if (invalid >= 0 || !colorValid) {
      document.getElementById(formId + (invalid >= 0 ? "-" + invalid : "-color"))?.focus();
      return;
    }
    const [x, y, z, heading, width, depth, height] = values;
    if (onEdit({ type: "update", id: facility.id, fields: { position: [x!, y!, z!], heading: heading!,
      size: [width!, depth!, height!], color, surface } })) onDirty(false);
  }

  return <form className="facility-form" onSubmit={apply}>
    <p className="help">{text("sizeHelp")}</p>
    <div className="facility-fields">
      {fields.map((value, index) => {
        const inputId = formId + "-" + index;
        return <div key={index}><label htmlFor={inputId}>{labels[index]}</label>
          <input id={inputId} inputMode="decimal" maxLength={32} value={value} aria-invalid={!valid[index]}
            aria-describedby={inputId + "-range"} onChange={event => {
              setFields(fields.map((value, i) => i === index ? event.target.value : value));
              onDirty(true);
            }} />
          <small id={inputId + "-range"}>{valid[index] ? text("sizeLimit", {
            min: String(ranges[index]![0]), max: String(ranges[index]![1]),
          }) : words("invalidNumber")}</small>
        </div>;
      })}
      <div><label htmlFor={formId + "-color"}>{text("color")}</label>
        <input id={formId + "-color"} value={color} maxLength={7} aria-invalid={!colorValid} onChange={event => {
          setColor(event.target.value);
          onDirty(true);
        }} aria-describedby={!colorValid ? formId + "-color-info" : undefined} />
        {!colorValid && <small id={formId + "-color-info"}>{text("colorError")}</small>}
      </div>
      <label>{text("surface")}<select value={surface} onChange={event => {
        setSurface(event.target.value as Surface);
        onDirty(true);
      }}>{surfaces.map(item => <option key={item} value={item}>{text(`surface.${item}`)}</option>)}</select></label>
    </div>
    <div className="spaceport-actions">
      <button type="submit">{text("apply")}</button>
      <button type="button" onClick={() => {
        setFields(draftOf()); setColor(facility.color); setSurface(facility.surface); onDirty(false);
      }}>{text("cancel")}</button>
    </div>
  </form>;
}

export function SpaceportEditor({ history, update, available, active, locale, choose, control, theme, setTheme, quality }: {
  history: SpaceportHistory; update: (value: SpaceportHistory) => void; available: number; active: boolean;
  locale: Locale; choose: (locale: Locale) => void; control: () => void; theme: RenderSettings["theme"];
  setTheme: (theme: RenderSettings["theme"]) => void; quality: Quality;
}) {
  const text = spaceportText(locale);
  const ui = uiText(locale);
  const launch = launchText(locale);
  const common = assemblyText(locale);
  const vehicle = vehicleText(locale);
  const { current } = history;
  const workspace = useWorkspaceHeader();
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [kind, setKind] = useState<FacilityKind>("pad");
  const [preset, setPreset] = useState<SpaceportEnvironment["terrain"]>("plain");
  const [view, setView] = useState<View>("top");
  const [grid, setGrid] = useState(true);
  const [snap, setSnap] = useState(false);
  const [moving, setMoving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<"invalid" | "limit" | null>(null);
  const [preview, setPreview] = useState<SpaceportHistory["current"] | null>(null);
  useOfflineActivity(active && (dirty || preview !== null));
  const drag = useRef<{ pointer: number; x: number; y: number; ids: readonly string[]; revision: number; canvas: HTMLCanvasElement } | null>(null);
  const frame = useRef<number | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const help = useId();
  const typesId = useId();
  const presetId = useId();
  const environmentId = useId();
  const referenceId = useId();
  const selectedPart = current.facilities.find(item => item.id === selected.at(-1));
  const settings: RenderSettings = useMemo(() => ({ view, quality, theme, environment: current.environment,
    hiddenLayers: grid ? [] : ["grid"] }), [view, quality, theme, current.environment, grid]);
  const scene = useMemo(() => buildSpaceportScene(preview ?? current).scene, [preview, current]);
  const labels = useMemo(() => ({ part: (_id: string, kind: string) => spaceportText(locale)(kind as FacilityKind),
    scale: (value: number) => vehicleText(locale)("scale").replace("{value}", new Intl.NumberFormat(locale, {
      maximumSignificantDigits: 3,
    }).format(value)) }), [locale]);
  const input = useMemo(() => ({ scene, settings, labels, view: defaultVehicleView, ids: selected, primary: selectedPart?.id ?? null,
    placementMode: moving, gridStep: snap ? facilityGridStep : null }), [scene, settings, labels, selected, selectedPart, moving, snap]);
  const clearDrag = useCallback(() => {
    const previous = drag.current;
    drag.current = null;
    if (previous?.canvas.hasPointerCapture(previous.pointer)) previous.canvas.releasePointerCapture(previous.pointer);
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    setPreview(null);
  }, []);
  const { canvas, renderer, status } = useAssemblyCanvas(input, clearDrag, active, { fitAssembly: workspace });
  const ready = status === "ready";
  useEffect(() => { if (active) headingRef.current?.focus(); }, [active]);

  function edit(change: SpaceportEdit) {
    const result = editSpaceport(history, change, available);
    setError(result.ok ? null : result.issue.code === "limit" ? "limit" : "invalid");
    if (!result.ok) return false;
    update(result.value);
    if (change.type === "add") setSelected(result.value.current.facilities.slice(-1).map(item => item.id));
    if (change.type === "remove" || change.type === "preset") setSelected([]);
    return true;
  }

  function axisMove(x: number, y: number): VisualVector {
    const result: [number, number, number] = [0, 0, 0];
    const axes = viewAxes[view];
    result[axes[0]] = x * facilityGridStep;
    result[axes[1]] = y * facilityGridStep;
    return result;
  }

  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && drag.current) { clearDrag(); return; }
    if (moving && !dirty && Object.hasOwn(keys, event.key) && selected.length && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const [x, y] = keys[event.key as keyof typeof keys];
      event.preventDefault();
      edit({ type: "translate", ids: selected, delta: axisMove(x, y), snap });
    } else operateView(event, renderer.current);
  }

  function pointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0 || dirty) return;
    const hit = renderer.current?.pickPart(event.clientX, event.clientY);
    if (!hit) return;
    const ids = selected.includes(hit) ? selected : [hit];
    setSelected(ids);
    if (moving) {
      drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, ids, revision: current.revision,
        canvas: event.currentTarget };
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  }

  function pointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const item = drag.current;
    if (item?.pointer !== event.pointerId) return;
    const delta = renderer.current?.displayDelta(event.clientX - item.x, event.clientY - item.y) ?? zero;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      if (drag.current === item && current.revision === item.revision) {
        setPreview({ ...current, facilities: translateFacilities(current, item.ids, delta, snap) });
      }
    });
  }

  function pointerUp(event: PointerEvent<HTMLCanvasElement>) {
    const item = drag.current;
    if (item?.pointer !== event.pointerId) return;
    const delta = renderer.current?.displayDelta(event.clientX - item.x, event.clientY - item.y) ?? zero;
    clearDrag();
    if (item.revision === current.revision && Math.hypot(event.clientX - item.x, event.clientY - item.y) >= 3) {
      edit({ type: "translate", ids: item.ids, delta, snap });
    }
  }

  const addFacility = <button type="button" className="primary" disabled={dirty} draggable={!dirty} onDragStart={event => {
    event.dataTransfer.setData(mime, kind); event.dataTransfer.effectAllowed = "copy";
  }} onClick={() => edit({ type: "add", kind })}>{text("add")}</button>;
  const chooseFacility = <div>
    <label htmlFor={typesId}>{text("type")}</label>
    <select id={typesId} value={kind} disabled={dirty} onChange={event => setKind(event.target.value as FacilityKind)}>
      {facilityKinds.map(option => <option key={option} value={option}>{text(option)}</option>)}
    </select>
  </div>;
  const move = <button disabled={!ready || dirty} aria-pressed={moving} onClick={() => { clearDrag(); setMoving(!moving); }}>{text("move")}</button>;
  return <main className="review spaceport-review" data-product-spaceport={workspace || undefined} data-theme={theme} hidden={!active}>
    <header className="page-header">
      <div><h1 ref={headingRef} tabIndex={-1}>{text("designer")}</h1><p className="intro">{text("intro")}</p>
        {!workspace && <button type="button" className="launch-back" onClick={control}>{text("controlRoom")}</button>}</div>
      {!workspace && <div className="page-preferences">
        <LanguageSelect locale={locale} choose={choose} />
        <label>{ui("theme")}<select value={theme} onChange={event => setTheme(event.target.value as RenderSettings["theme"])}>
          <option value="dark">{ui("dark")}</option><option value="light">{ui("light")}</option>
        </select></label>
      </div>}
    </header>
    <div className="workspace">
      <section className="viewport-panel" aria-label={text("designer")}>
        {workspace && <div className="product-panel-title"><strong>{current.name}</strong><span>{productText(locale)("relativeView")}</span></div>}
        {!workspace && <div className="view-toolbar">
          <label>{ui("direction")}<select value={view} disabled={!ready} onChange={event => { clearDrag(); setView(event.target.value as View); }}>
            {views.map(option => <option key={option} value={option}>{ui(option)}</option>)}
          </select></label>
          <div className="zoom-controls" role="group" aria-label={ui("viewTools")}>
            <button disabled={!ready} onClick={() => renderer.current?.zoom(1.25)}>{ui("zoomIn")}</button>
            <button disabled={!ready} onClick={() => renderer.current?.zoom(0.8)}>{ui("zoomOut")}</button>
            <button disabled={!ready} onClick={() => renderer.current?.restoreView()}>{ui("resetView")}</button>
            {move}
          </div>
          {chooseFacility}{addFacility}
        </div>}
        <div className="viewport spaceport-viewport" tabIndex={ready ? 0 : undefined} role="region" aria-label={ui("viewport")}
          aria-describedby={help} data-moving={moving} onKeyDown={key}
          onDragOver={event => {
            if (event.dataTransfer.types.includes(mime) && !dirty && ready) {
              event.preventDefault();
              event.dataTransfer.dropEffect = "copy";
            }
          }}
          onDrop={event => {
            const dropped = event.dataTransfer.getData(mime) as FacilityKind;
            if (!facilityKinds.includes(dropped) || dirty || !ready) return;
            event.preventDefault();
            const position = renderer.current?.displayPoint(event.clientX, event.clientY, zero) ?? zero;
            const snapped = position.map(value => snap ? Math.round(value / facilityGridStep) * facilityGridStep : value) as unknown as VisualVector;
            edit({ type: "add", kind: dropped, position: snapped });
            clearDrag();
          }}>
          <canvas ref={canvas} hidden={status === "unavailable"} aria-hidden="true" onPointerDownCapture={pointerDown}
            onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={clearDrag} onLostPointerCapture={clearDrag} />
          {!ready && <p className="viewport-message">{status === "loading" ? ui("loading") : launch("unavailable")}</p>}
        </div>
        {workspace && <ProductViewTools locale={locale} view={view} enabled={ready} direction={value => { clearDrag(); setView(value); }}
          zoom={value => renderer.current?.zoom(value)} reset={() => renderer.current?.restoreView()} />}
        <p id={help} className="help">{moving ? text("help") : ui("viewHelp")}</p>
        <div className="spaceport-actions spaceport-grid">
          {workspace && move}
          <label className="check"><input type="checkbox" checked={grid} onChange={event => setGrid(event.target.checked)} />{common("grid")}</label>
          <label className="check"><input type="checkbox" checked={snap} onChange={event => setSnap(event.target.checked)} />{common("snap")}</label>
        </div>
      </section>
      <ProductInspector locale={locale} name={text("facilities")} sheet={workspace}
        actions={workspace ? <button type="button" className="primary" disabled={dirty} onClick={control}>{text("controlRoom")}</button> : undefined}>
        {workspace && <section className="spaceport-catalog"><h2>{text("facilities")}</h2>{chooseFacility}{addFacility}</section>}
        <section data-spaceport-id={current.id} data-spaceport-revision={current.revision}>
          <h2>{current.name}</h2>
          <div className="spaceport-actions">
            <button type="button" disabled={dirty} onClick={() => {
              if (current.facilities.length && !window.confirm(text("replace"))) return;
              update(startSpaceportHistory(createSpaceport(text("blank")))); setSelected([]); setError(null);
            }}>{text("create")}</button>
            {(["undo", "redo"] as const).map(action => <button key={action} disabled={dirty || !(action === "undo" ? history.past : history.future).length}
              onClick={() => {
                const next = travelSpaceport(history, action, available);
                if (next.ok) {
                  update(next.value);
                  setSelected(selected.filter(id => next.value.current.facilities.some(item => item.id === id)));
                  setError(null);
                } else setError("invalid");
              }}>{common(action)}</button>)}
          </div>
          {error && <p role="alert">{text(error)}</p>}
          {dirty && <p className="help">{common("pending")}</p>}
          <form className="facility-form" key={current.id + "\n" + current.name + "\n" + current.identifier} onSubmit={event => {
            event.preventDefault(); const data = new FormData(event.currentTarget);
            edit({ type: "name", name: String(data.get("site-name")).trim(), identifier: String(data.get("site-id")).trim() });
          }}>
            <label>{text("name")}<input name="site-name" maxLength={80} required defaultValue={current.name} /></label>
            <label>{common("identifier")}<input name="site-id" maxLength={32} defaultValue={current.identifier} /></label>
            <button type="submit" disabled={dirty}>{componentText(locale)("apply")}</button>
          </form>
        </section>
        <section>
          <h2>{text("environment")}</h2>
          <div className="facility-fields">
            {([["terrain", terrains], ["daylight", daylights], ["sky", skies]] as const).map(([field, values]) =>
              <div key={field}><label htmlFor={environmentId + field}>{text(field)}</label>
                <select id={environmentId + field} disabled={dirty} value={current.environment[field]} onChange={event =>
                  edit({ type: "environment", value: { ...current.environment, [field]: event.target.value } })}>
                  {values.map(value => <option key={value} value={value}>{text(value)}</option>)}
                </select>
              </div>)}
            <div><label htmlFor={presetId}>{text("preset")}</label><select id={presetId} value={preset} disabled={dirty}
              onChange={event => setPreset(event.target.value as SpaceportEnvironment["terrain"])}>
              {terrains.map(option => <option key={option} value={option}>{text(option)}</option>)}
            </select></div>
            <button type="button" disabled={dirty} onClick={() => edit({ type: "preset", terrain: preset })}>{text("load")}</button>
          </div>
        </section>
        <section>
          <h2>{text("facilities")}</h2>
          <fieldset className="facility-list"><legend>{text("select")}</legend>
            {current.facilities.map(item => <label key={item.id} className="check" data-facility={item.kind} data-facility-id={item.id}>
              <input type="checkbox" checked={selected.includes(item.id)}
                onChange={event => {
                  if (!dirty) setSelected(event.target.checked ? [...selected, item.id] : selected.filter(id => id !== item.id));
                }} disabled={dirty} />
              <span>{text(item.kind)} · {vehicle(item.visible ? "shown" : "hidden")}</span>
            </label>)}
          </fieldset>
          <div className="spaceport-actions">
            {(["clone", "remove"] as const).map(action =>
              <button key={action} type="button" disabled={!selected.length || dirty} onClick={() => edit({ type: action, ids: selected })}>
                {common(action === "clone" ? "duplicate" : "remove")}</button>)}
            {([true, false] as const).map(visible => <button key={String(visible)} disabled={!selected.length || dirty}
              onClick={() => edit({ type: "visibility", ids: selected, visible })}>{common(visible ? "show" : "hide")}</button>)}
            {([-1, 1] as const).map(direction => <button key={direction} disabled={!selectedPart || dirty}
              onClick={() => selectedPart && edit({ type: "order", id: selectedPart.id, direction })}>{common(direction < 0 ? "up" : "down")}</button>)}
          </div>
        </section>
        {selectedPart && <section>
          <h2>{text("selected")} · {text(selectedPart.kind)}</h2>
          <p className="help">{text("propInfo")}</p>
          <FacilityFields key={selectedPart.id + ":" + current.revision} facility={selectedPart} locale={locale} onDirty={setDirty} onEdit={edit} />
          <details><summary>{text("reference")}</summary>
            <p className="help">{text("attribution")}</p><code>{facilityRegistry[selectedPart.kind].assetId}</code>
          </details>
        </section>}
        <section>
          <h2>{text("reference")}</h2>
          {([["lightingId", "lighting"], ["cameraId", "camera"]] as const).map(([key, type]) =>
            <div key={key}><label htmlFor={referenceId + key}>{text(type)}</label>
              <select id={referenceId + key} disabled={dirty} value={current[key] ?? ""} onChange={event => edit({
              type: "references", lightingId: current.lightingId, cameraId: current.cameraId, [key]: event.target.value || null,
            })}>
              <option value="">{text("none")}</option>
              {current.facilities.filter(part => part.kind === type).map((part, i) =>
                <option key={part.id} value={part.id}>{text(type)} {new Intl.NumberFormat(locale).format(i + 1)}</option>)}
              </select>
            </div>)}
        </section>
      </ProductInspector>
    </div>
  </main>;
}
