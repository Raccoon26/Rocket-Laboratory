import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { experimentCatalog } from "@rocket-laboratory/contracts/experiment-catalog";
import { decimalFor, displayQuantity, EXPERIMENT_PROFILES, isExperimentProfile } from "@rocket-laboratory/contracts/inputs";
import type { ExperimentProfile, InputIssue, InputSnapshot, NumberFormat, QuantityDraft } from "@rocket-laboratory/contracts/inputs";
import { propulsionLessons } from "@rocket-laboratory/contracts/propulsion-catalog";
import { approvedPhysicsProfile, captureLinkedRun, sameExperimentInput } from "@rocket-laboratory/contracts/science-link";
import type { LinkedRun, ScienceLinks, ScienceOrigin } from "@rocket-laboratory/contracts/science-link";
import type { PhysicsProfile, VehicleIssue, VehicleReference } from "@rocket-laboratory/contracts/vehicle";
import type { RenderSettings } from "@rocket-laboratory/contracts/render";
import type { Terminal } from "@rocket-laboratory/contracts/cpu";
import { inputText } from "@rocket-laboratory/i18n/inputs";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { scienceLinkText } from "@rocket-laboratory/i18n/science-link";
import { collect, defaults, focusInput, workerIssue } from "./input-draft";
import type { Draft, Issues } from "./input-draft";
import { fieldElementId, inputMessage, QuantityInput } from "./quantity-input";
import { ExperimentReview } from "./experiment-review";
import type { ObservationRun } from "./experiment-review";
import { validateExperimentInput } from "./render-experiment";
import "./science-link-panel.css";

export interface ScienceRequest {
  readonly profile?: ExperimentProfile;
  readonly origin?: ScienceOrigin;
}

function fromApproval(profile: ExperimentProfile, decimal: NumberFormat, approved?: PhysicsProfile): Draft {
  const catalog = experimentCatalog[profile];
  const draft = defaults(catalog, decimal);
  if (approved?.approved.snapshot.profile !== profile) return draft;
  for (const field of catalog.fields) {
    const saved = approved.approved.snapshot.fields.find(value => value.fieldId === field.fieldId);
    if (saved) {
      const unit = draft.quantities[field.fieldId]?.unit ?? field.unit;
      draft.quantities[field.fieldId] = displayQuantity(field, saved.value, unit, decimal) ?? draft.quantities[field.fieldId]!;
    }
  }
  return draft;
}

function CheckedValues({ snapshot, locale }: { snapshot: InputSnapshot; locale: Locale }) {
  const text = inputText(locale);
  const format = new Intl.NumberFormat(locale, { maximumSignificantDigits: 12 });
  return <dl className="facts" data-approved-values>
    {snapshot.fields.map(field => <div key={field.fieldId}>
      <dt>{text.name(field.fieldId)}</dt><dd>{format.format(field.value)} {field.unit}</dd>
    </div>)}
  </dl>;
}

export function ScienceLinkPanel({ request, locale, theme, vehicle, links, records, onLink, onClose, onRecord }: {
  request: ScienceRequest; locale: Locale; theme: RenderSettings["theme"]; vehicle: VehicleReference; links: ScienceLinks;
  records: readonly LinkedRun[];
  onLink: (profile: PhysicsProfile | null, origin: ScienceOrigin | null) => VehicleIssue | null;
  onClose: () => void;
  onRecord: (record: LinkedRun) => void;
}) {
  const text = useMemo(() => inputText(locale), [locale]);
  const words = scienceLinkText(locale);
  const decimal = decimalFor(locale);
  const attached = links.current;
  const previouslyLinked = attached?.profile.approved.snapshot.profile;
  const [selected, setSelected] = useState<ExperimentProfile>(() =>
    request.profile ?? (isExperimentProfile(previouslyLinked) ? previouslyLinked : "constant-force"));
  const [verified, setVerified] = useState<PhysicsProfile | undefined>(() => attached?.profile);
  const [draft, setDraft] = useState(() => fromApproval(selected, decimal, verified));
  const [issues, setIssues] = useState<Issues>({});
  const [error, setError] = useState<VehicleIssue | null>(null);
  const [checking, setChecking] = useState(false);
  const [observe, setObserve] = useState(false);
  const revision = useRef(0);
  const approval = useRef<AbortController | null>(null);
  const selectRef = useRef<HTMLSelectElement>(null);
  const heading = useId();
  const experimentId = useId();
  const errorId = useId();
  const catalog = experimentCatalog[selected];
  const prepared = useMemo(() => collect(catalog, draft, decimal), [catalog, draft, decimal]);
  const matched = Boolean(verified && !Object.keys(prepared.issues).length && sameExperimentInput(verified.approved.snapshot, prepared.snapshot));
  const savedMatches = Boolean(matched && verified && attached && sameExperimentInput(attached.profile.approved.snapshot, verified.approved.snapshot));
  const source = request.origin ?? attached?.origin ?? null;
  const origin = source && propulsionLessons[source.lessonId].relatedExperiments.some(profile => profile === selected) ? source : null;
  const formatted = new Intl.NumberFormat(locale);
  const linkedContext = attached && savedMatches && !checking ? { association: attached, revision: links.revision, vehicle } : null;

  useEffect(() => {
    selectRef.current?.focus();
    return () => { approval.current?.abort(); approval.current = null; };
  }, []);

  function edit(key: string, value: QuantityDraft) {
    revision.current++;
    setDraft(before => ({ ...before, quantities: { ...before.quantities, [key]: value } }));
    setIssues(before => Object.fromEntries(Object.entries(before).filter(([id]) => id !== key)));
    setError(null);
  }

  function report(next: Issues) {
    setIssues(next);
    requestAnimationFrame(() => {
      const field = Object.keys(next)[0];
      if (!field || !focusInput(field)) document.getElementById(errorId)?.focus();
    });
  }

  function handleIssue(key: string, value: InputIssue) { setIssues(before => ({ ...before, [key]: value })); }

  function select(profile: ExperimentProfile) {
    revision.current++;
    setSelected(profile);
    setDraft(fromApproval(profile, decimal, verified));
    setIssues({});
    setError(null);
  }

  function restore(forceDefaults: boolean) {
    if (forceDefaults) { revision.current++; setDraft(defaults(catalog, decimal)); setIssues({}); setError(null); return; }
    const previous = verified?.approved.snapshot.profile;
    if (isExperimentProfile(previous)) select(previous);
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (approval.current || event.currentTarget.querySelector("[data-composing=true]")) return;
    if (Object.keys(prepared.issues).length) { report(prepared.issues); return; }
    const request = new AbortController();
    const submitted = revision.current;
    approval.current = request;
    setChecking(true);
    setError(null);
    setIssues({});
    try {
      const accepted = await validateExperimentInput(prepared.snapshot, request.signal);
      if (request.signal.aborted || revision.current !== submitted) return;
      if (!sameExperimentInput(prepared.snapshot, accepted.snapshot)) {
        setError({ code: "shape", path: "scienceLink.approved.snapshot" }); return;
      }
      const result = approvedPhysicsProfile(accepted, verified);
      if (result.ok) setVerified(result.value);
      else setError(result.issue);
    } catch (failure) {
      if (!request.signal.aborted && revision.current === submitted) report(workerIssue(failure, catalog));
    } finally {
      if (approval.current === request) { approval.current = null; setChecking(false); }
    }
  }

  function attach() {
    if (!verified || !matched || checking) return;
    const issue = onLink(verified, origin);
    setError(issue);
    if (!issue) setObserve(true);
  }

  function loadLinked() {
    const profile = attached?.profile;
    const key = profile?.approved.snapshot.profile;
    if (!profile || !isExperimentProfile(key)) return;
    revision.current++;
    setVerified(profile);
    setSelected(key);
    setDraft(fromApproval(key, decimal, profile));
    setIssues({});
    setError(null);
  }

  function complete(captured: ObservationRun, terminal: Terminal) {
    onRecord(captureLinkedRun(captured.association, captured.revision, captured.vehicle, terminal));
  }

  return <section className="experiment-panel science-link-panel" aria-labelledby={heading}>
    <div className="science-link-heading">
      <h2 id={heading}>{words("open")}</h2>
      <button type="button" onClick={onClose}>{words("close")}</button>
    </div>
    <p className="help">{words("explain")}</p>
    {request.origin && <p className="help">{words("source")}</p>}
    <div className="science-linked-input">
      <form className="science-link-form" onSubmit={event => void confirm(event)}>
        <label htmlFor={experimentId}>{words("choose")}</label>
        <select id={experimentId} ref={selectRef} value={selected} disabled={checking} onChange={event => {
          const next = event.target.value;
          if (isExperimentProfile(next)) select(next);
        }}>
          {EXPERIMENT_PROFILES.map(profile => <option key={profile} value={profile}>{text.profile(profile)}</option>)}
        </select>
        <h3>{words("conditions")}</h3>
        <p className="help">{text.word("formatting")}</p>
        {Object.keys(issues).length > 0 && <section id={errorId} role="alert" tabIndex={-1} className="science-input-error">
          <h4>{text.word("issues")}</h4>
          <ul>{Object.entries(issues).map(([id, issue]) => <li key={id}>
            {Object.hasOwn(draft.quantities, id) ? <a href={"#" + fieldElementId(id)} onClick={event => { event.preventDefault(); focusInput(id); }}>
              {inputMessage(text, issue)}</a> : id === "connection" ? text.issue("connection") : inputMessage(text, issue)}
          </li>)}</ul>
        </section>}
        <div className="science-quantity-grid">
          {catalog.fields.map(field => <QuantityInput key={field.fieldId} field={field} fieldKey={field.fieldId}
            draft={draft.quantities[field.fieldId]!} {...(issues[field.fieldId] && { issue: issues[field.fieldId] })}
            decimal={decimal} text={text} onEdit={edit} onIssue={handleIssue} />)}
        </div>
        <div className="editor-actions">
          <button type="submit" className="primary" disabled={checking}>{words("confirm")}</button>
          <button type="button" disabled={!matched || checking} onClick={attach}>{words("link")}</button>
          <button type="button" onClick={() => restore(true)}>{words("reset")}</button>
          <button type="button" disabled={!verified} onClick={() => restore(false)}>{words("restore")}</button>
        </div>
        <p role="status">{words(checking ? "checking" : matched ? "ready" : "pending")}</p>
        {error && <p role="alert">{words(error.code === "limit" ? "limitError" : "referenceError")}</p>}
      </form>
      <aside className="science-link-info">
        <h3>{attached ? words("linked", { name: text.profile(attached.profile.approved.snapshot.profile) }) : words("noLink")}</h3>
        {attached && <div className="editor-actions">
          <button type="button" onClick={() => setObserve(true)}>{words("showResult")}</button>
          {!savedMatches && <button type="button" disabled={checking} onClick={loadLinked}>{words("loadLinked")}</button>}
          <button type="button" onClick={() => setError(onLink(null, null))}>{words("unlink")}</button>
        </div>}
        {verified && <details open>
          <summary>{words("last")} · {text.profile(verified.approved.snapshot.profile)}</summary>
          <CheckedValues snapshot={verified.approved.snapshot} locale={locale} />
          <details>
            <summary>{words("inputData")}</summary>
            <pre data-science-approval>{JSON.stringify(verified, null, 2)}</pre>
          </details>
        </details>}
        <details>
          <summary>{words("details")}</summary>
          <p className="help">{catalog.modelId} · v{catalog.modelVersion} · {text.ui("limited")} ({catalog.verification})</p>
          <p>{text.scope(selected)}</p>
          <p>{words("limited")}</p>
          <p><a target="_blank" rel="noreferrer" href="https://github.com/Raccoon26/Rocket-Laboratory/blob/main/docs/PHYSICS_MODEL_REGISTRY.md">{words("sourceDocs")}</a></p>
        </details>
        <p><a target="_blank" rel="noreferrer" href="./input-check.html">{words("environment")}</a></p>
        {links.revision > 1 && <details>
          <summary>{words("linkData")}</summary>
          <pre data-science-link>{JSON.stringify(links, null, 2)}</pre>
        </details>}
      </aside>
    </div>
    {observe && <ExperimentReview locale={locale} linked={{ context: linkedContext, theme, complete }} />}
    {records.length > 0 && <section className="science-records">
      <h3>{words("stored")}</h3>
      {[...records].reverse().map(result => <details key={result.id}>
        <summary>{words("record", { name: text.profile(result.record.input.profile),
          number: formatted.format(result.record.vehicle.visualRevision) })}</summary>
        <CheckedValues snapshot={result.record.input} locale={locale} />
        <pre data-linked-record>{JSON.stringify(result, null, 2)}</pre>
      </details>)}
    </section>}
  </section>;
}
