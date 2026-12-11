import { Fragment, useId } from "react";
import { quantityViewInput, vehicleViewModes } from "@rocket-laboratory/contracts/vehicle-view";
import type { QuantityView, VehicleViewMode, VehicleViewSettings } from "@rocket-laboratory/contracts/vehicle-view";
import type { ScienceLink } from "@rocket-laboratory/contracts/science-link";
import { inputText } from "@rocket-laboratory/i18n/inputs";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { scienceLinkText } from "@rocket-laboratory/i18n/science-link";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { vehicleViewText } from "@rocket-laboratory/i18n/vehicle-view";

const modes = Object.keys(vehicleViewModes) as VehicleViewMode[];
const controls = {
  transparent: { value: "opacity", label: "opacity", min: 10, max: 90 },
  cutaway: { value: "section", label: "section", min: 0, max: 100 },
  exploded: { value: "spread", label: "separation", min: 0, max: 100 },
} as const;

export function VehicleViewChooser({ locale, mode, select }: {
  locale: Locale; mode: VehicleViewMode; select: (mode: VehicleViewMode) => void;
}) {
  const id = useId();
  const text = vehicleViewText(locale);
  return <div className="vehicle-mode-choice">
    <label htmlFor={id}>{text("mode")}</label>
    <select id={id} value={mode} onChange={event => {
      const next = event.currentTarget.value as VehicleViewMode;
      if (Object.hasOwn(vehicleViewModes, next)) select(next);
    }}>
      {modes.map(key => <option key={key} value={key}>{text(key === "thermal" ? "thermalOption" : key)}</option>)}
    </select>
  </div>;
}

export function VehicleViewControls({ locale, view, setView, exterior }: {
  locale: Locale; view: VehicleViewSettings; setView: (view: VehicleViewSettings) => void; exterior: () => void;
}) {
  const id = useId();
  const numberId = useId();
  if (view.mode === "exterior") return null;
  const text = vehicleViewText(locale);
  const mode = view.mode;
  const control = Object.hasOwn(controls, mode) ? controls[mode as keyof typeof controls] : undefined;
  const scoped = Boolean(control) || mode === "wireframe";

  return <div className="vehicle-mode-controls">
    {scoped && <div>
      <label htmlFor={id}>{text("scope")}</label>
      <select id={id} value={view.scope} onChange={event =>
        setView({ ...view, scope: event.target.value === "selected" ? "selected" : "all" })}>
        <option value="all">{text("whole")}</option>
        <option value="selected">{text("selection")}</option>
      </select>
    </div>}
    {control && <div>
      <label htmlFor={numberId}>{text("percent", { name: text(control.label) })}</label>
      <div className="vehicle-percent">
        <input id={numberId} type="number" min={control.min} max={control.max} value={view[control.value]}
          onChange={event => {
            const n = event.target.valueAsNumber;
            if (Number.isFinite(n)) setView({ ...view, [control.value]: n });
          }}
          onBlur={() => {
            const value = view[control.value];
            const bounded = Math.max(control.min, Math.min(value, control.max));
            if (value !== bounded) setView({ ...view, [control.value]: bounded });
          }} />
        <input type="range" aria-label={text("slider", { name: text(control.label) })} min={control.min} max={control.max}
          value={view[control.value]} onChange={event => setView({ ...view, [control.value]: event.target.valueAsNumber })} />
      </div>
    </div>}
    {(mode === "exploded" || mode === "cutaway") && <label className="check">
      <input type="checkbox" checked={view.connections} onChange={event => setView({ ...view, connections: event.target.checked })} />
      {text("connections")}
    </label>}
    <button type="button" onClick={exterior}>{text("restore")}</button>
  </div>;
}

export function VehicleQuantityView({ locale, mode, link, openExperiment }: {
  locale: Locale; mode: QuantityView; link: ScienceLink | null; openExperiment: () => void;
}) {
  const text = vehicleViewText(locale);
  const science = scienceLinkText(locale);
  const ui = uiText(locale);
  const input = inputText(locale);
  const data = quantityViewInput(mode, link);
  const format = new Intl.NumberFormat(locale, { maximumSignificantDigits: 12 });
  return <div className="vehicle-quantity-view" data-quantity={mode} data-available={Boolean(data)}>
    <h2>{text(mode)}</h2>
    <p>{text(mode === "mass" ? "massHelp" : mode === "force" ? "forceHelp" : "thermalHelp")}</p>
    {data && <div>
      <h3>{text("approvedSource")}</h3>
      <p>{input.profile(data.profile)}</p>
      <dl className="facts">
        {data.fields.map(field => <Fragment key={field.fieldId}>
          <dt>{input.name(field.fieldId)}</dt><dd data-si-field={field.fieldId}>{format.format(field.value)} {field.unit}</dd>
        </Fragment>)}
        <dt>{ui("model")}</dt><dd>{data.modelId} v{data.modelVersion}</dd>
        <dt>{ui("verification")}</dt><dd>{ui("limited")} ({data.verification})</dd>
      </dl>
      <p className="help">{input.scope(data.profile)}</p>
    </div>}
    {!data && mode !== "thermal" && <p>{text("unavailable")}</p>}
    {mode === "thermal" ? <a href="./input-check.html" target="_blank" rel="noreferrer">{science("environment")}</a>
      : <button type="button" onClick={openExperiment}>{text("openExperiment")}</button>}
  </div>;
}
