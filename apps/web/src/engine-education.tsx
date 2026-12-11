import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { engineEducationLimits } from "@rocket-laboratory/contracts/engine-education";
import type { EngineEducationInput, EngineEducationSetting } from "@rocket-laboratory/contracts/engine-education";
import type { ExperimentProfile } from "@rocket-laboratory/contracts/inputs";
import { enginePresets, fuelClasses, fuelPresets, propulsionClasses, propulsionLessons, propulsionSources } from "@rocket-laboratory/contracts/propulsion-catalog";
import type { FuelClass, PropulsionClass } from "@rocket-laboratory/contracts/propulsion-catalog";
import type { VehicleIssue } from "@rocket-laboratory/contracts/vehicle";
import { componentText } from "@rocket-laboratory/i18n/components";
import { experimentText } from "@rocket-laboratory/i18n/experiments";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { propulsionText } from "@rocket-laboratory/i18n/propulsion";
import { propulsionLessonText } from "@rocket-laboratory/i18n/propulsion-lessons";
import { scienceLinkText } from "@rocket-laboratory/i18n/science-link";

type OpenExperiment = (profile: ExperimentProfile, lesson: PropulsionClass) => void;

interface Draft {
  method: PropulsionClass | "";
  fuel: FuelClass | "";
  name: string;
  description: string;
  customMethod: string;
  customFuel: string;
}

function fromSetting(value?: EngineEducationSetting): Draft {
  return { method: value?.preset.id ?? "", fuel: value?.fuel?.id ?? "", name: value?.name ?? "",
    description: value?.description ?? "", customMethod: value?.customMethod ?? "", customFuel: value?.customFuel ?? "" };
}

function Lesson({ kind, locale, onExperiment }: { kind: PropulsionClass; locale: Locale; onExperiment?: OpenExperiment | undefined }) {
  const text = propulsionText(locale);
  const reading = propulsionLessonText(locale);
  const preset = enginePresets[kind];
  const lesson = propulsionLessons[preset.lessonId];
  const number = new Intl.NumberFormat(locale);
  return <article className="engine-lesson">
    <h4>{text(preset.nameKey)}</h4>
    <p>{reading(preset.descriptionKey)}</p>
    <p>{reading(lesson.detailKey)}</p>
    <dl className="facts">
      <dt>{text("scopeLabel")}</dt><dd>{reading(lesson.scopeKey)}</dd>
      <dt>{text("statusLabel")}</dt><dd>{text("evidence")} · {text(lesson.topicKey)} · {text("version", { number: number.format(preset.version) })}</dd>
      <dt>{text("related")}</dt><dd>{lesson.relatedExperiments.map(experiment => experimentText(locale, experiment)).join(" · ")}
        {" · "}<a href="./input-check.html">{text("reviewLink")}</a></dd>
    </dl>
    {onExperiment && lesson.relatedExperiments.map(profile => <button type="button" key={profile}
      onClick={() => onExperiment(profile, kind)}>{scienceLinkText(locale)("openRelated", { name: experimentText(locale, profile) })}</button>)}
    <h5>{text("reference")}</h5>
    <ul>
      {lesson.sources.map(id => <li key={id}>
        <a href={propulsionSources[id].url} target="_blank" rel="noreferrer">{reading(`source.${id}`)}</a>
      </li>)}
    </ul>
  </article>;
}

function Reading({ locale, method, onExperiment }: { locale: Locale; method: Draft["method"]; onExperiment?: OpenExperiment | undefined }) {
  const text = propulsionText(locale);
  const reading = propulsionLessonText(locale);
  const terms = propulsionLessons[method || "solid"].terms;
  return <details className="engine-reading">
    <summary>{text("principles")}</summary>
    {method ? <Lesson kind={method} locale={locale} onExperiment={onExperiment} /> : propulsionClasses.map(kind => <details key={kind}>
      <summary>{text(enginePresets[kind].nameKey)}</summary>
      <Lesson kind={kind} locale={locale} onExperiment={onExperiment} />
    </details>)}
    <dl className="facts engine-terms">
      {terms.map(term => <div key={term}>
        <dt>{reading(`term.${term}`)}</dt><dd>{reading(`meaning.${term}`)}</dd>
      </div>)}
    </dl>
  </details>;
}

const fields = ["name", "description", "customMethod", "customFuel", "method", "fuel"] as const;
type Field = typeof fields[number];

function failedField(issue: VehicleIssue): Field | undefined {
  const key = issue.path.split(".").at(-1);
  if (key === "preset") return "method";
  return fields.find(field => field === key);
}

export function EngineEducationEditor({ locale, value, onDirty, onApply, onCancel, onExperiment }: {
  locale: Locale; value?: EngineEducationSetting | undefined; onDirty: (value: boolean) => void;
  onApply: (value: EngineEducationInput | null) => VehicleIssue | null; onCancel: () => void;
  onExperiment?: OpenExperiment;
}) {
  const text = propulsionText(locale);
  const reading = propulsionLessonText(locale);
  const common = componentText(locale);
  const [draft, setDraft] = useState(() => fromSetting(value));
  const [error, setError] = useState<VehicleIssue | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const field = error ? failedField(error) : undefined;
  const message = error && (error.code === "limit" ? "limitError"
    : field === "name" || field === "description" ? "textError"
      : field === "customMethod" || field === "customFuel" ? "customError" : "error");

  useEffect(() => { (form.current?.elements.namedItem("method") as HTMLSelectElement | null)?.focus(); }, []);
  useEffect(() => {
    if (field) (form.current?.elements.namedItem(field) as HTMLElement | null)?.focus();
  }, [field]);

  function change(update: Partial<Draft>) {
    setDraft(current => ({ ...current, ...update }));
    setError(null);
    onDirty(true);
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fault = onApply(draft.method ? {
      preset: draft.method, fuel: draft.fuel || null, name: draft.name, description: draft.description,
      customMethod: draft.method === "custom" ? draft.customMethod : "", customFuel: draft.fuel === "custom" ? draft.customFuel : "",
    } : null);
    if (fault) setError(fault);
  }

  function described(key: Field, helpId?: string) {
    const invalid = key === field;
    return { name: key, "aria-invalid": invalid || undefined,
      "aria-describedby": invalid ? [helpId, id + "-error"].filter(Boolean).join(" ") : helpId };
  }

  const chosenFuel = draft.fuel ? fuelPresets[draft.fuel] : null;
  const format = new Intl.NumberFormat(locale);
  return <form ref={form} className="shape-editor engine-form" aria-labelledby={id + "-title"} onSubmit={apply}>
    <h3 id={id + "-title"}>{text("educationOnly")}</h3>
    <p className="help" id={id + "-help"}>{text("help")}</p>
    <label>{text("method")}<select {...described("method", id + "-help")} value={draft.method}
      onChange={event => change({ method: event.target.value as Draft["method"] })}>
      <option value="">{text("unconfigured")}</option>
      {propulsionClasses.map(kind => <option key={kind} value={kind}>{text(enginePresets[kind].nameKey)}</option>)}
    </select></label>
    {draft.method && <>
      {draft.method === "custom" && <label>{text("customMethod")}<input {...described("customMethod")} value={draft.customMethod}
        maxLength={engineEducationLimits.customLabel} onChange={event => change({ customMethod: event.target.value })} /></label>}
      <label>{text("fuel")}<select {...described("fuel", id + "-fuel")} value={draft.fuel}
        onChange={event => change({ fuel: event.target.value as Draft["fuel"] })}>
        <option value="">{text("unconfigured")}</option>
        {fuelClasses.map(kind => <option value={kind} key={kind}>{text(fuelPresets[kind].nameKey)}</option>)}
      </select></label>
      <p id={id + "-fuel"} className="help">{chosenFuel ? <>
        {reading(chosenFuel.descriptionKey)} · {text(chosenFuel.scopeKey)}{" · "}{text("version", { number: format.format(chosenFuel.version) })}
      </> : text("fuelScope")}</p>
      {draft.fuel === "custom" && <label>{text("customFuel")}<input {...described("customFuel")} value={draft.customFuel}
        maxLength={engineEducationLimits.customLabel} onChange={event => change({ customFuel: event.target.value })} /></label>}
      <label>{text("name")}<input {...described("name")} value={draft.name} maxLength={engineEducationLimits.name}
        onChange={event => change({ name: event.target.value })} /></label>
      <label>{text("description")}<textarea {...described("description")} rows={3} value={draft.description} maxLength={engineEducationLimits.description}
        onChange={event => change({ description: event.target.value })} /></label>
    </>}
    <p className="help"><strong>{text("limitsLabel")}</strong>{" · "}{reading("limits")}</p>
    {message && <p role="alert" id={id + "-error"}>{text(message)}</p>}
    <div className="editor-actions">
      <button className="primary" type="submit">{common("apply")}</button>
      <button type="button" onClick={onCancel}>{common("cancel")}</button>
      <button type="button" onClick={() => change(fromSetting())}>{text("reset")}</button>
    </div>
    <p className="help">{text("resetHint")}</p>
    <Reading locale={locale} method={draft.method} onExperiment={onExperiment} />
  </form>;
}
