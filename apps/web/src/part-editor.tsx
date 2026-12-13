import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { applyComponent, previewComponent, vehicleLimits } from "@rocket-laboratory/contracts/vehicle";
import type { ComponentEdit, VehicleDesign, VehiclePart, VisualAppearance, VisualRotation, VisualVector } from "@rocket-laboratory/contracts/vehicle";
import { componentRegistry, defaultAppearance, presetProfile, profileLimits, supportsProfile, surfaces } from "@rocket-laboratory/contracts/component-shapes";
import type { ShapePreset, Surface } from "@rocket-laboratory/contracts/component-shapes";
import { decimalFor, parseNumber } from "@rocket-laboratory/contracts/inputs";
import { componentText } from "@rocket-laboratory/i18n/components";
import type { ComponentKey } from "@rocket-laboratory/i18n/components";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { vehicleText } from "@rocket-laboratory/i18n/vehicle";

interface Draft {
  readonly name: string;
  readonly visible: boolean;
  readonly rotation: string;
  readonly size: readonly [string, string, string];
  readonly color: string;
  readonly surface: Surface;
  readonly logoId: string;
  readonly preset: ShapePreset;
  readonly spread: string;
  readonly roundness: string;
  readonly mirrored: boolean;
  readonly widths: readonly string[];
}
type Field = "name" | "color" | "rotation" | "spread" | "roundness" | `size.${number}` | `width.${number}` | "form";

function shapeDraft(appearance?: VisualAppearance) {
  const [width, depth, length] = appearance?.size ?? [1, 1, 1];
  return { rotation: "0", size: [String(width), String(depth), String(length)] as const,
    color: appearance?.color ?? "#557BA5", surface: appearance?.surface ?? "matte",
    logoId: appearance?.logoId ?? "", preset: appearance?.profile?.preset ?? appearance?.shape ?? "box",
    spread: String(appearance?.profile?.spread ?? 0.25), roundness: String(appearance?.profile?.roundness ?? 0.65),
    mirrored: appearance?.profile?.mirrored ?? true,
    widths: appearance?.profile?.widths?.map(String) ?? presetProfile("custom").widths!.map(String) };
}

function compile(draft: Draft, part: VehiclePart, decimal: ReturnType<typeof decimalFor>):
  { ok: true; edit: ComponentEdit } | { ok: false; field: Field; message: ComponentKey } {
  if (!draft.name.trim() || draft.name.length > vehicleLimits.name || /[\p{Cc}\p{Bidi_Control}\p{Cs}]/u.test(draft.name)) {
    return { ok: false, field: "name", message: "nameError" };
  }
  const base = { name: draft.name, visible: draft.visible, pose: part.pose };
  if (!part.appearance) return { ok: true, edit: base };
  if (draft.color.length !== 7 || !/^#[0-9A-Fa-f]{6}$/u.test(draft.color)) return { ok: false, field: "color", message: "colorError" };
  let invalidField: Field | undefined;
  function read(text: string, min: number, max: number, field: Field) {
    const parsed = parseNumber(text, decimal);
    if (parsed.ok && parsed.value >= min && parsed.value <= max) return parsed.value;
    invalidField ??= field;
    return min;
  }
  const size = draft.size.map((value, index) => read(value, 0.05, vehicleLimits.size, `size.${index}`)) as unknown as VisualVector;
  const rotation = read(draft.rotation, -180, 180, "rotation");
  const orientation = turn(part.pose.orientation, rotation);
  const appearance = { size, color: draft.color, surface: draft.surface,
    ...(part.appearance.assetId ? { assetId: part.appearance.assetId } : {}),
    ...(draft.logoId ? { logoId: draft.logoId } : {}) };
  let shaped: VisualAppearance;
  if (supportsProfile(draft.preset)) {
    const spread = read(draft.spread, 0, 1, "spread");
    const roundness = read(draft.roundness, 0, 1, "roundness");
    const widths = draft.preset === "custom"
      ? draft.widths.map((value, index) => read(value, profileLimits.minWidth, profileLimits.maxWidth, `width.${index}`))
      : null;
    shaped = { ...appearance, shape: part.appearance.shape,
      profile: { preset: draft.preset, spread, roundness, mirrored: draft.mirrored, ...(widths ? { widths } : {}) } };
  } else shaped = { ...appearance, shape: draft.preset };
  return invalidField ? { ok: false, field: invalidField, message: "invalid" } :
    { ok: true, edit: { ...base, pose: { ...part.pose, orientation }, appearance: shaped } };
}

function turn([w, x, y, z]: VisualRotation, degrees: number): VisualRotation {
  if (degrees === 0) return [w, x, y, z];
  const a = degrees * Math.PI / 360;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const rotation: VisualRotation = [c * w - s * y, c * x + s * z, c * y + s * w, c * z - s * x];
  const norm = Math.hypot(...rotation);
  return [rotation[0] / norm, rotation[1] / norm, rotation[2] / norm, rotation[3] / norm];
}

export function PartEditor({ design, part, locale, onPreview, onApply, onCancel, onDirty, section, formId }: {
  design: VehicleDesign; part: VehiclePart; locale: Locale;
  section?: "shape" | "surface" | "logo" | "connections"; formId?: string;
  onPreview: (value: VehicleDesign | null) => void;
  onApply: (value: VehicleDesign) => void;
  onCancel: () => void;
  onDirty?: (value: boolean) => void;
}) {
  const text = componentText(locale);
  const common = vehicleText(locale);
  const entry = componentRegistry[part.kind];
  const [draft, setDraft] = useState<Draft>(() => ({ ...shapeDraft(part.appearance),
    name: part.name, visible: part.visible }));
  const [nameEdited, setNameEdited] = useState(false);
  const [changed, setChanged] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const decimal = decimalFor(locale);
  const prepared = useMemo(() => {
    if (!changed) return null;
    const built = compile(draft, part, decimal);
    if (!built.ok) return built;
    const preview = previewComponent(design, part.id, built.edit);
    return preview.ok ? { ...built, preview: preview.value } : { ok: false as const, field: "form" as const, message: "editError" as const };
  }, [changed, draft, part, decimal, design]);

  useEffect(() => { onPreview(prepared?.ok ? prepared.preview : null); }, [onPreview, prepared]);
  useEffect(() => { onDirty?.(changed); }, [onDirty, changed]);

  function update(values: Partial<Draft>) {
    setDraft(current => ({ ...current, ...values }));
    setChanged(true);
    setSaveError(false);
  }

  function updatePreset(preset: ShapePreset) {
    const profile = supportsProfile(preset) ? presetProfile(preset) : null;
    update({ preset, ...(profile ? { spread: String(profile.spread), roundness: String(profile.roundness),
      mirrored: profile.mirrored, ...(profile.widths ? { widths: profile.widths.map(String) } : {}) } : {}) });
  }

  function reset() {
    update({ ...shapeDraft(defaultAppearance(part.kind)), logoId: draft.logoId });
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!prepared?.ok) return;
    const result = applyComponent(design, part.id, prepared.edit);
    if (!result.ok) { setSaveError(true); return; }
    onApply(result.value);
  }

  function field(key: Field) {
    const invalid = Boolean(prepared && !prepared.ok && prepared.field === key);
    return { "aria-invalid": invalid || undefined, "aria-describedby": invalid ? "shape-error" : undefined };
  }

  function numeric(key: Field, title: string, value: string, min: number, max: number, change: (value: string) => void) {
    const fieldId = "shape-" + key;
    const errors = field(key);
    return <label key={key} className="shape-number">
      <span id={fieldId}>{title}</span>
      <input inputMode="decimal" value={value} onChange={event => change(event.target.value)} {...errors}
        aria-labelledby={fieldId} aria-describedby={[fieldId + "-range", errors["aria-describedby"]].filter(Boolean).join(" ")} />
      <small id={fieldId + "-range"}>{text("sizeLimit", { min: String(min), max: String(max) })}</small>
    </label>;
  }

  const showProfile = entry.fields.includes("profile") && supportsProfile(draft.preset);
  return <form className="shape-editor" id={formId} aria-labelledby="shape-title" onSubmit={save} hidden={section === "connections"}>
    <h2 id="shape-title">{text("heading")}</h2>
    <p className="help">{text(entry.nameKey)} · {text(entry.descriptionKey)}</p>
    {(!section || section === "shape") && <>
    <label>{text("partName")}<input value={!nameEdited && part.name === part.id ? text(entry.nameKey) : draft.name}
      maxLength={vehicleLimits.name}
      onChange={event => { setNameEdited(true); update({ name: event.target.value }); }} {...field("name")} /></label>
    <label className="check"><input type="checkbox" checked={draft.visible}
      onChange={event => update({ visible: event.target.checked })} />{common("showPart")}</label>
    {part.appearance && <>
      <label>{text("preset")}<select value={draft.preset} onChange={event => updatePreset(event.target.value as ShapePreset)}>
        {entry.presets.map(preset => <option key={preset} value={preset}>{text(`preset.${preset}`)}</option>)}
      </select></label>
      <p className="help">{text("sizeHelp")}</p>
      <div className="shape-grid">
        {(["width", "depth", "length"] as const).map((axis, i) => numeric(`size.${i}`, text(axis), draft.size[i]!, 0.05,
          vehicleLimits.size, value => update({ size: draft.size.map((x, index) => index === i ? value : x) as unknown as Draft["size"] })))}
        {numeric("rotation", text("orientation"), draft.rotation, -180, 180, value => update({ rotation: value }))}
      </div>
      {showProfile && <>
        <div className="shape-grid">
          {numeric("spread", text("spread"), draft.spread, 0, 1, value => update({ spread: value }))}
          {numeric("roundness", text("roundness"), draft.roundness, 0, 1, value => update({ roundness: value }))}
        </div>
        <label className="check"><input type="checkbox" checked={draft.mirrored}
          onChange={event => update({ mirrored: event.target.checked })} />{text("mirror")}</label>
        {draft.preset === "custom" && <fieldset>
          <legend>{text("points")}</legend>
          <div className="shape-grid">
            {draft.widths.map((value, index) => numeric(`width.${index}`,
              text("point", { number: String(index + 1) }), value, profileLimits.minWidth, profileLimits.maxWidth,
              next => update({ widths: draft.widths.map((x, i) => i === index ? next : x) })))}
          </div>
          <div className="editor-actions">
            <button type="button" disabled={draft.widths.length >= profileLimits.maxPoints}
              onClick={() => update({ widths: [...draft.widths, draft.widths.at(-1)!] })}>{text("addPoint")}</button>
            <button type="button" disabled={draft.widths.length <= profileLimits.minPoints}
              onClick={() => update({ widths: draft.widths.slice(0, -1) })}>{text("removePoint")}</button>
          </div>
        </fieldset>}
      </>}
    </>}
    </>}
    {part.appearance && (!section || section === "surface") && <>
      <div className="shape-grid">
        <label>{text("color")}<input value={draft.color} onChange={event => update({ color: event.target.value })} {...field("color")} /></label>
        <label>{text("picker")}<input type="color" value={/^#[\da-f]{6}$/iu.test(draft.color) ? draft.color : part.appearance.color}
          onChange={event => update({ color: event.target.value })} /></label>
      </div>
      <label>{text("surface")}<select value={draft.surface} onChange={event => update({ surface: event.target.value as Surface })}>
        {surfaces.map(surface => <option key={surface} value={surface}>{text(`surface.${surface}`)}</option>)}
      </select></label>
    </>}
    {part.appearance && (!section || section === "logo") && <>
      <label>{text("logo")}<select value={draft.logoId} onChange={event => update({ logoId: event.target.value })}>
        <option value="">{text("noLogo")}</option>
        {design.visual.assets.filter(asset => asset.kind === "logo").map(asset =>
          <option key={asset.id} value={asset.id}>{asset.catalogKey === "demo-badge" ? text("badge") : asset.id}</option>)}
      </select></label>
    </>}
    {prepared && !prepared.ok && <p role="alert" id="shape-error">{text(prepared.message)}</p>}
    {saveError && <p role="alert">{text("editError")}</p>}
    <div className="editor-actions">
      <button type="submit" className="primary" disabled={!prepared?.ok}>{text("apply")}</button>
      <button type="button" onClick={onCancel}>{text("cancel")}</button>
      {part.appearance && <button type="button" onClick={reset}>{text("reset")}</button>}
    </div>
  </form>;
}
