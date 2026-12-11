import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { decimalFor, defaultQuantity, normalizeQuantity, PROFILES } from "@rocket-laboratory/contracts/inputs";
import type { Accepted, Catalog, InputIssue, InputSnapshot, NumberFormat, Profile, QuantityDraft, VirtualDetails } from "@rocket-laboratory/contracts/inputs";
import type { EnvironmentSample } from "@rocket-laboratory/contracts/environment";
import type { Snapshot } from "@rocket-laboratory/contracts/cpu";
import type { InputField } from "@rocket-laboratory/contracts/science";
import { inputText } from "@rocket-laboratory/i18n/inputs";
import type { InputText } from "@rocket-laboratory/i18n/inputs";
import { productName } from "@rocket-laboratory/i18n/ui";
import { CpuRuntimeError, CpuWorker } from "@rocket-laboratory/sim-worker/cpu";
import { fieldElementId, inputMessage, QuantityInput } from "./quantity-input";
import { LanguageSelect, useSiteLocale } from "./site-language";
import "./input-check.css";

type Details = Omit<VirtualDetails, "rows">;
type Draft = { quantities: Record<string, QuantityDraft>; details: Details; rowCount: number };
type Issues = Record<string, InputIssue>;
type Result = { input: InputSnapshot; result: EnvironmentSample | Snapshot };
const settings = { method: "fixed", end: 0.75, step: 0.01, min: 0, max: 0, absolute: 0, relative: 0,
  attempts: 1000, rhs: 12000 } as const;
const previewRun = ["constant-force", "linear-damping", "free-rotor", "gravity-pair", "circular-orbit", "elliptic-orbit"] as const;
const runProfiles = new Set<Profile>(previewRun);
const rowKey = (index: number, field: string) => "row-" + index + "-" + field;
const isVirtual = (profile: Profile) => profile === "virtual-vacuum" || profile === "virtual-gas";

function defaults(catalog: Catalog, decimal: NumberFormat): Draft {
  const quantities: Draft["quantities"] = {};
  for (const field of catalog.fields) quantities[field.fieldId] = defaultQuantity(field, decimal);
  for (const field of catalog.rowFields) quantities[rowKey(0, field.fieldId)] = defaultQuantity(field, decimal);
  return { quantities, rowCount: catalog.maxRows ? 1 : 0,
    details: { id: "virtual.lesson", name: "Lab", description: "", weather: "unspecified" } };
}

function collect(catalog: Catalog, draft: Draft, decimal: NumberFormat): { snapshot: InputSnapshot; issues: Issues } {
  const issues: Issues = {};
  function read(field: InputField, key: string) {
    const value = normalizeQuantity(field, draft.quantities[key]!, decimal);
    if (value.ok) return value.value;
    issues[key] = value.issue;
    return { fieldId: field.fieldId, value: 0, unit: field.unit };
  }
  const fields = catalog.fields.map(field => read(field, field.fieldId));
  const rows = Array.from({ length: draft.rowCount }, (_, index) => {
    const [heightM, temperatureK, pressurePa, densityKgPerM3] = catalog.rowFields.map(field =>
      read(field, rowKey(index, field.fieldId)).value);
    return { heightM: heightM!, temperatureK: temperatureK!, pressurePa: pressurePa!, densityKgPerM3: densityKgPerM3! };
  });
  const base = { version: 1, profile: catalog.profile, modelId: catalog.modelId, modelVersion: catalog.modelVersion, fields };
  return { snapshot: isVirtual(catalog.profile) ? { ...base, virtualDetails: { ...draft.details, rows } } : base, issues };
}

function workerIssue(error: unknown, catalog: Catalog | null): Issues {
  if (!(error instanceof CpuRuntimeError)) return { connection: {} };
  const fault = error.details.fault;
  const field = fault.field ?? "model";
  const row = /^rows\.(\d+)\.(height|temperature|pressure|density|idealGas)$/.exec(field);
  if (row) {
    return { [rowKey(Number(row[1]), "row-" + (row[2] === "idealGas" ? "pressure" : row[2]))]: { fault } };
  }
  if (field === "profile.id") return { "profile-id": { fault } };
  if (field === "profile.name") return { "profile-name": { fault } };
  if (field === "profile.description") return { "profile-description": { fault } };
  if (field === "profile.vacuumWeather") return { "profile-weather": { fault } };
  if (field === "orbit.periapsis" || field.startsWith("separation")) {
    const floor = catalog?.fields.find(candidate => candidate.fieldId.endsWith(".min-separation"));
    if (floor) return { [floor.fieldId]: { fault } };
  }
  return { [field]: { fault } };
}

function focusInput(key: string) {
  const element = document.getElementById(fieldElementId(key));
  const section = element?.closest("details");
  if (section) section.open = true;
  element?.focus();
  return Boolean(element);
}

function resultRows(result: Result["result"], text: InputText): [string, string][] {
  if ("science" in result) return [
    [text.ui("physicsTime"), result.science.time.seconds + " s"],
    [text.ui("positionAxes"), result.science.position.join(" · ") + " m"],
    [text.ui("velocityAxes"), result.science.velocity.join(" · ") + " m/s"],
  ];
  switch (result.kind) {
    case "atmosphere": return [
      [text.name("row-temperature"), result.sample.temperatureK + " K"],
      [text.name("row-pressure"), result.sample.pressurePa + " Pa"],
      [text.name("row-density"), result.sample.densityKgPerM3 + " kg/m³"],
    ];
    case "geodeticToCartesian": case "cartesianToGeodetic":
      return [[text.ui("positionAxes"), result.sample.positionM.join(" · ") + " m"]];
    case "earthSpin": return [[text.word("orientation"), result.sample.angleRad + " rad"]];
    case "validateVirtual": return [[text.word("profileId"), result.sample.profileId], [text.word("rowCount"), String(result.sample.rows)]];
    default: return [];
  }
}

function InputReview() {
  const { locale, choose } = useSiteLocale("inputTitle");
  const text = useMemo(() => inputText(locale), [locale]);
  const decimal = useMemo(() => decimalFor(locale), [locale]);
  const [profile, setProfile] = useState<Profile>("constant-force");
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [issues, setIssues] = useState<Issues>({});
  const [accepted, setAccepted] = useState<{ value: Accepted; form: Draft } | null>(null);
  const [dirty, setDirty] = useState(true);
  const [busy, setBusy] = useState<"loading" | "checking" | "running" | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const revision = useRef(0);
  const worker = useRef<CpuWorker | null>(null);
  const summaryId = "input-issues";
  const selectable = PROFILES.filter(id => runProfiles.has(id) === runProfiles.has(profile));
  const activeFields = new Set(Object.keys(draft?.quantities ?? {}));
  if (draft && isVirtual(profile)) {
    for (const key of ["profile-id", "profile-name", "profile-description"]) activeFields.add(key);
    if (profile === "virtual-gas") activeFields.add("profile-weather");
  }

  async function ready() {
    const cpu = worker.current ?? (worker.current = new CpuWorker());
    if (cpu.state !== "READY") {
      if (cpu.state !== "UNINITIALIZED" && cpu.state !== "DISPOSED") await cpu.dispose();
      await cpu.initialize();
    }
    return cpu;
  }
  useEffect(() => {
    let alive = true;
    setCatalog(null); setDraft(null); setAccepted(null); setIssues({}); setResult(null); setDirty(true); setBusy("loading");
    void (async () => {
      try {
        const cpu = await ready();
        const { value } = await cpu.queryInputs({ kind: "catalog", profile });
        if (alive && value.kind === "catalog") {
          setCatalog(value.value); setDraft(defaults(value.value, decimal));
        }
      } catch (error) {
        if (alive) setIssues(workerIssue(error, null));
      } finally {
        if (alive) setBusy(null);
      }
    })();
    return () => { alive = false; };
  }, [profile, decimal]);
  useEffect(() => () => { worker.current?.terminate(); }, []);

  const onIssue = useCallback((key: string, issue: InputIssue) => setIssues(prior => ({ ...prior, [key]: issue })), []);
  const change = useCallback((transform: (draft: Draft) => Draft, key?: string) => {
    revision.current++;
    setDirty(true);
    setDraft(prior => prior && transform(prior));
    if (key) setIssues(prior => Object.fromEntries(Object.entries(prior).filter(([name]) => name !== key)));
  }, []);
  const onEdit = useCallback((key: string, value: QuantityDraft) =>
    change(prior => ({ ...prior, quantities: { ...prior.quantities, [key]: value } }), key), [change]);

  function expose(errs: Issues) {
    setIssues(errs);
    requestAnimationFrame(() => {
      const first = Object.keys(errs)[0];
      if (!first || !focusInput(first)) document.getElementById(summaryId)?.focus();
    });
  }

  async function validate(event: FormEvent) {
    event.preventDefault();
    if (!catalog || !draft || busy || document.querySelector("[data-composing=true]")) return;
    const { snapshot, issues: localIssues } = collect(catalog, draft, decimal);
    if (Object.keys(localIssues).length) { expose(localIssues); return; }
    const submitted = revision.current;
    setBusy("checking"); setIssues({});
    try {
      const { value } = await (await ready()).queryInputs({ kind: "validate", snapshot });
      if (value.kind !== "accepted") throw new Error("Unexpected validation reply");
      setAccepted({ value: value.value, form: draft });
      if (revision.current === submitted) setDirty(false);
    } catch (error) {
      if (revision.current === submitted) expose(workerIssue(error, catalog));
    } finally { setBusy(null); }
  }

  async function execute() {
    if (!accepted || dirty || !catalog || busy) return;
    // A new local draft can be edited during a run. The wire snapshot belongs to this request.
    const input = structuredClone(accepted.value.snapshot);
    setBusy("running"); setIssues({}); setResult(null);
    try {
      const cpu = await ready();
      const fixture = previewRun.find(id => id === input.profile);
      if (fixture) {
        const run = await cpu.run({ ...settings, fixture, input });
        if (run.error) throw new CpuRuntimeError(run.error);
        if (run.last) setResult({ input, result: run.last });
      } else {
        const { value } = await cpu.queryInputs({ kind: "query", snapshot: input });
        if (value.kind === "sample") setResult({ input, result: value.value });
      }
    } catch (error) { expose(workerIssue(error, catalog)); }
    finally { setBusy(null); }
  }

  function restore(cancel: boolean) {
    revision.current++;
    if (catalog) setDraft(cancel && accepted ? accepted.form : defaults(catalog, decimal));
    setIssues({}); setDirty(!cancel || !accepted);
  }

  function rows(delta: number) {
    if (!catalog) return;
    change(prior => {
      const index = prior.rowCount;
      const next = index + delta;
      const quantities = { ...prior.quantities };
      for (const field of catalog.rowFields) {
        if (delta > 0) {
          const base = defaultQuantity(field, decimal);
          quantities[rowKey(index, field.fieldId)] = field.fieldId === "row-height"
            ? { text: String(index * 100), unit: "m" } : base;
        } else delete quantities[rowKey(next, field.fieldId)];
      }
      return { ...prior, rowCount: next, quantities };
    });
    setIssues({});
  }

  function editDetails<K extends keyof Details>(key: K, value: Details[K], inputKey: string) {
    change(prior => ({ ...prior, details: { ...prior.details, [key]: value } }), inputKey);
  }

  const renderField = (field: InputField, key = field.fieldId) => draft && <QuantityInput key={key} field={field} fieldKey={key}
    draft={draft.quantities[key]!} {...(issues[key] && { issue: issues[key] })}
    decimal={decimal} text={text} onEdit={onEdit} onIssue={onIssue} />;

  return <main className="lab">
    <header className="masthead">
      <div><a className="brand" href="./">{productName}</a><h1>{text.ui("inputTitle")}</h1></div>
      <LanguageSelect locale={locale} choose={choose} disabled={Boolean(busy)} className="language" />
    </header>
    <nav className="review-nav" aria-label={text.ui("experiment")}>
      <button type="button" aria-pressed={runProfiles.has(profile)} disabled={Boolean(busy)} onClick={() => setProfile("constant-force")}>{text.word("physics")}</button>
      <button type="button" aria-pressed={!runProfiles.has(profile)} disabled={Boolean(busy)} onClick={() => setProfile("geometric-atmosphere")}>{text.word("environment")}</button>
    </nav>
    <section className="workspace">
      <form className="panel inputs-panel" onSubmit={validate}>
        <label className="model-field">{text.word("model")}
          <select value={profile} disabled={Boolean(busy)} onChange={event => {
            const next = selectable.find(candidate => candidate === event.target.value); if (next) setProfile(next);
          }}>{selectable.map(id => <option key={id} value={id}>{text.profile(id)}</option>)}</select>
        </label>
        {Object.keys(issues).length > 0 && <section id={summaryId} tabIndex={-1} role="alert" className="error-summary">
          <h2>{text.word("issues")}</h2>
          <ul>{Object.entries(issues).map(([key, issue]) => <li key={key}>{activeFields.has(key)
            ? <a href={"#" + fieldElementId(key)} onClick={event => { event.preventDefault(); focusInput(key); }}>
              {key === "profile-name" ? text.issue("profileName") : inputMessage(text, issue)}</a>
            : key === "connection" ? text.issue("connection") : inputMessage(text, issue)}</li>)}</ul>
        </section>}
        {catalog && draft && <>
          <h2>{text.word("fields")}</h2>
          <p className="format-hint">{text.word("formatting")}</p>
          <div className="field-grid">{catalog.fields.map(field => renderField(field))}</div>
          {isVirtual(profile) && <details>
            <summary>{text.word("advanced")}</summary>
            <div className="field-grid">
              {(["id", "name", "description"] as const).map((key, index) => {
                const id = "profile-" + key;
                return <div key={key} className="details-label">
                  <label htmlFor={fieldElementId(id)}>{text.word((["profileId", "profileName", "description"] as const)[index]!)}</label>
                  <input id={fieldElementId(id)} value={draft.details[key]} maxLength={[64, 128, 512][index]}
                    aria-required={key !== "description" || undefined}
                    aria-invalid={Boolean(issues[id])} aria-describedby={issues[id] ? id + "-error" : undefined}
                    onChange={event => editDetails(key, event.currentTarget.value, id)} />
                  {issues[id] && <span id={id + "-error"} className="field-error">
                    {key === "name" ? text.issue("profileName") : inputMessage(text, issues[id])}</span>}
                </div>;
              })}
              {profile === "virtual-gas" && <label className="details-label">{text.word("weather")}
                <select id={fieldElementId("profile-weather")} value={draft.details.weather} onChange={event => {
                  const value = event.currentTarget.value as Details["weather"]; editDetails("weather", value, "profile-weather");
                }}><option value="unspecified">{text.word("unspecified")}</option><option value="clearIllustration">{text.word("clear")}</option>
                  <option value="cloudyIllustration">{text.word("cloudy")}</option></select>
              </label>}
            </div>
          </details>}
          {catalog.maxRows > 0 && <section className="rows">
            <h2>{text.word("rows")}</h2>
            {Array.from({ length: draft.rowCount }, (_, index) => <fieldset key={index}>
              <legend>{text.word("row")} {index + 1}</legend>
              <div className="field-grid">{catalog.rowFields.map(field => renderField(field, rowKey(index, field.fieldId)))}</div>
            </fieldset>)}
            <div className="actions">
              <button type="button" disabled={draft.rowCount >= catalog.maxRows} onClick={() => rows(1)}>{text.word("addRow")}</button>
              <button type="button" disabled={draft.rowCount <= 1} onClick={() => rows(-1)}>{text.word("removeRow")}</button>
            </div>
          </section>}
          <footer className="actions form-actions">
            <button type="submit" className="primary" disabled={Boolean(busy)}>{text.word("validate")}</button>
            <button type="button" disabled={dirty || !accepted || Boolean(busy)} onClick={execute}>
              {catalog.executable ? text.ui("run") : text.word("query")}
            </button>
            <button type="button" disabled={busy === "checking"} onClick={() => restore(false)}>{text.word("defaults")}</button>
            <button type="button" disabled={!dirty || !accepted || busy === "checking"} onClick={() => restore(true)}>{text.word("cancel")}</button>
          </footer>
        </>}
      </form>
      <aside className="panel inspector">
        <h2>{text.word("scope")}</h2>
        {catalog && <><p className="model-id">{catalog.modelId} · v{catalog.modelVersion}</p>
          <p>{text.scope(catalog.profile)}</p>
          <p className="warning"><strong>{text.ui("verification")}</strong> {text.ui("limited")} ({catalog.verification})</p></>}
        <div role="status" className="run-status">{busy ? text.word("busy") : accepted && !dirty ? text.word("approved") : ""}</div>
        {result && <section className="results">
          <h2>{text.ui("result")}</h2>
          <dl>{resultRows(result.result, text).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
          <details><summary>{text.word("next")}</summary>
            <dl>{result.input.fields.map(value => <div key={value.fieldId}><dt>{text.name(value.fieldId)}</dt>
              <dd>{value.value} {value.unit}</dd></div>)}</dl></details>
        </section>}
      </aside>
    </section>
  </main>;
}

const container = document.getElementById("input-review");
if (container) createRoot(container).render(<InputReview />);
