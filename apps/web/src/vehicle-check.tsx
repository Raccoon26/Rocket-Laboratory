import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { decodeVehicle, encodeVehicle, reviseVehicle } from "@rocket-laboratory/contracts/vehicle";
import type { VehicleErrorCode, VehicleIssue } from "@rocket-laboratory/contracts/vehicle";
import { vehicleExamples, vehicleFixture } from "@rocket-laboratory/contracts/vehicle-fixtures";
import type { VehicleExample } from "@rocket-laboratory/contracts/vehicle-fixtures";
import { buildAssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";
import type { Quality, RenderSettings, View } from "@rocket-laboratory/contracts/render";
import type { CanvasRenderer } from "@rocket-laboratory/render-2d";
import { productName, uiText } from "@rocket-laboratory/i18n/ui";
import { vehicleText } from "@rocket-laboratory/i18n/vehicle";
import type { VehicleKey } from "@rocket-laboratory/i18n/vehicle";
import { LanguageSelect, useSiteLocale } from "./site-language";
import { operateView } from "./view-keyboard";
import "./render-check.css";
import "./vehicle-check.css";

const views = ["side", "front", "top"] as const;
const qualities = ["low", "standard", "high"] as const;
const initialSettings: RenderSettings = { view: "side", quality: "standard", theme: "dark", hiddenLayers: [] };
const partNames: Readonly<Record<string, VehicleKey>> = {
  root: "root", body: "body", cap: "cap", "fin-left": "fin-left", "fin-right": "fin-right",
  "lower-group": "lower-group", "lower-body": "lower-body",
};

function errorKey(code: VehicleErrorCode): VehicleKey {
  if (code === "root") return "rootError";
  if (code === "parent") return "parentError";
  return code;
}

function readExample(example: VehicleExample) {
  const encoded = encodeVehicle(vehicleFixture(example));
  return encoded.ok ? decodeVehicle(encoded.value) : encoded;
}

function VehicleReview() {
  const { locale, choose } = useSiteLocale("vehicleTitle");
  const text = uiText(locale);
  const vehicle = vehicleText(locale);
  const [example, setExample] = useState<VehicleExample>("single");
  const [data, setData] = useState(() => readExample("single"));
  const [issue, setIssue] = useState<VehicleIssue | null>(null);
  const [partId, selectPart] = useState("body");
  const [settings, setSettings] = useState(initialSettings);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const scene = useMemo(() => data.ok ? buildAssemblyScene(data.value) : null, [data]);
  const labels = useMemo(() => {
    const translate = vehicleText(locale);
    const number = new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 });
    return { part: (id: string, name: string) => {
      const key = Object.hasOwn(partNames, id) ? partNames[id] : undefined;
      return key ? translate(key) : name;
    }, scale: (units: number) => translate("scale").replace("{value}", number.format(units)) };
  }, [locale]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<CanvasRenderer | null>(null);
  const state = useRef({ scene, labels, settings, partId });
  const selected = scene?.parts.find(part => part.id === partId);
  const parent = scene?.parts.find(part => part.id === selected?.parentId);
  const sourcePart = data.ok ? data.value.visual.parts.find(part => part.id === partId) : undefined;
  const fault = issue ?? (data.ok ? null : data.issue);

  useEffect(() => {
    state.current = { scene, labels, settings, partId };
    renderer.current?.setAssembly(scene);
    renderer.current?.setAssemblyLabels(labels);
    renderer.current?.setSettings(settings);
    renderer.current?.selectPart(partId);
  }, [scene, labels, settings, partId]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let generation = 0;
    function release() {
      generation++;
      renderer.current?.dispose();
      renderer.current = null;
    }
    function start() {
      const current = ++generation;
      setStatus("loading");
      void import("@rocket-laboratory/render-2d").then(({ CanvasRenderer }) => {
        if (generation !== current) return;
        const instance = new CanvasRenderer(element!, () => {
          renderer.current = null;
          setStatus("unavailable");
        });
        const model = state.current;
        instance.setSettings(model.settings);
        instance.setAssembly(model.scene);
        instance.setAssemblyLabels(model.labels);
        instance.selectPart(model.partId);
        if (!instance.initialize()) return;
        renderer.current = instance;
        setStatus("ready");
      }).catch(() => { if (generation === current) setStatus("unavailable"); });
    }
    function restore(event: PageTransitionEvent) { if (event.persisted) start(); }
    window.addEventListener("pagehide", release);
    window.addEventListener("pageshow", restore);
    start();
    return () => {
      window.removeEventListener("pagehide", release);
      window.removeEventListener("pageshow", restore);
      release();
    };
  }, []);

  function changeExample(next: VehicleExample) {
    setExample(next);
    setData(readExample(next));
    selectPart("body");
    setIssue(null);
    renderer.current?.restoreView();
  }

  function changeVisibility(visible: boolean) {
    if (!data.ok || !sourcePart) return;
    const updated = reviseVehicle(data.value, { visual: { ...data.value.visual,
      parts: data.value.visual.parts.map(part => part.id === partId ? { ...part, visible } : part) } });
    if (updated.ok) { setData(updated); setIssue(null); }
    else setIssue(updated.issue);
  }

  const ready = status === "ready";
  return <main className="review vehicle-review" data-theme={settings.theme}>
    <header className="page-header">
      <div><a href="./">{productName}</a><h1>{text("vehicleTitle")}</h1><p className="intro">{vehicle("intro")}</p></div>
      <div className="page-preferences">
        <LanguageSelect locale={locale} choose={choose} />
        <label>{text("theme")}<select value={settings.theme}
          onChange={event => setSettings({ ...settings, theme: event.target.value as RenderSettings["theme"] })}>
          <option value="dark">{text("dark")}</option><option value="light">{text("light")}</option>
        </select></label>
      </div>
    </header>
    {fault && <p role="alert" className="assembly-error">{vehicle(errorKey(fault.code))}</p>}
    <div className="workspace">
      <section className="viewport-panel" aria-label={text("observation")}>
        <div className="view-toolbar">
          <label>{vehicle("example")}<select value={example} onChange={event => changeExample(event.target.value as VehicleExample)}>
            {vehicleExamples.map(id => <option key={id} value={id}>{vehicle(id)}</option>)}
          </select></label>
          <label>{text("direction")}<select value={settings.view} disabled={!ready}
            onChange={event => setSettings({ ...settings, view: event.target.value as View })}>
            {views.map(view => <option key={view} value={view}>{text(view)}</option>)}
          </select></label>
          <div className="zoom-controls" role="group" aria-label={text("viewTools")}>
            <button disabled={!ready} onClick={() => renderer.current?.zoom(1.25)}>{text("zoomIn")}</button>
            <button disabled={!ready} onClick={() => renderer.current?.zoom(0.8)}>{text("zoomOut")}</button>
            <button disabled={!ready} onClick={() => renderer.current?.restoreView()}>{text("resetView")}</button>
          </div>
        </div>
        <div className="viewport" role="region" aria-label={text("viewport")} tabIndex={ready ? 0 : undefined}
          aria-describedby={ready ? "vehicle-keys" : undefined} onKeyDown={event => operateView(event, renderer.current)}>
          <canvas ref={canvas} aria-hidden="true" hidden={status === "unavailable"} />
          {!ready && <p className="viewport-message" role="status">{status === "loading" ? text("loading") : vehicle("noCanvas")}</p>}
        </div>
        {ready && <p id="vehicle-keys" className="help">{text("viewHelp")}</p>}
      </section>
      <aside className="inspector">
        <section aria-labelledby="part-list-heading">
          <h2 id="part-list-heading">{vehicle("partList")}</h2>
          <ol className="part-list">
            {scene?.parts.map(part => <li key={part.id} style={{ paddingInlineStart: Math.min(6, part.ancestors.length) * 12 }}>
              <button data-part-id={part.id} aria-pressed={part.id === partId} onClick={() => selectPart(part.id)}>
                <span>{labels.part(part.id, part.name)}</span><small>{vehicle(part.visible ? "shown" : "hidden")}</small>
              </button>
            </li>)}
          </ol>
        </section>
        {selected && <section aria-label={vehicle("selected")}>
          <h2>{labels.part(selected.id, selected.name)}</h2>
          {parent && <p className="help">{vehicle("parent")} · {labels.part(parent.id, parent.name)}</p>}
          <label className="check"><input type="checkbox" checked={sourcePart?.visible ?? false}
            onChange={event => changeVisibility(event.target.checked)} />{vehicle("showPart")}</label>
        </section>}
        <details>
          <summary>{text("display")}</summary>
          <label>{text("quality")}<select value={settings.quality} disabled={!ready}
            onChange={event => setSettings({ ...settings, quality: event.target.value as Quality })}>
            {qualities.map(value => <option key={value} value={value}>{text(value)}</option>)}
          </select></label>
        </details>
        {data.ok && <details>
          <summary>{vehicle("data")}</summary>
          <p className="help">{vehicle("verified")}</p>
          <pre><code>{JSON.stringify(data.value, null, 2)}</code></pre>
        </details>}
      </aside>
    </div>
  </main>;
}

createRoot(document.getElementById("vehicle-review")!).render(<VehicleReview />);
