import { productText } from "@rocket-laboratory/i18n/product";
import { useProductScreen, useWorkspaceHeader } from "./product-screen";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { decimalFor, defaultQuantity, EXPERIMENT_PROFILES, PROFILES } from "@rocket-laboratory/contracts/inputs";
import type { Accepted, Catalog, InputIssue, InputSnapshot, Profile, QuantityDraft } from "@rocket-laboratory/contracts/inputs";
import type { EnvironmentSample } from "@rocket-laboratory/contracts/environment";
import type { Snapshot } from "@rocket-laboratory/contracts/cpu";
import type { InputField } from "@rocket-laboratory/contracts/science";
import { inputText } from "@rocket-laboratory/i18n/inputs";
import type { InputText } from "@rocket-laboratory/i18n/inputs";
import { productName } from "@rocket-laboratory/i18n/ui";
import { CpuRuntimeError, CpuWorker } from "@rocket-laboratory/sim-worker/cpu";
import { fieldElementId, inputMessage, QuantityInput } from "./quantity-input";
import { LanguageSelect, useSiteLocale } from "./site-language";
import { collect, defaults, focusInput, isVirtual, rowKey, workerIssue } from "./input-draft";
import type { Details, Draft, Issues } from "./input-draft";
import { fragmentParams } from "./local-address";
import { useOfflineActivity } from "./offline-activity";
import { offlineText } from "@rocket-laboratory/i18n/offline";
import "./input-check.css";

type Result = { input: InputSnapshot; result: EnvironmentSample | Snapshot };
const settings = { method: "fixed", end: 0.75, step: 0.01, min: 0, max: 0, absolute: 0, relative: 0,
  attempts: 1000, rhs: 12000 } as const;
const previewRun = EXPERIMENT_PROFILES;
const runProfiles = new Set<Profile>(previewRun);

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
  const decimalRef = useRef(decimal);
  useEffect(() => { decimalRef.current = decimal; }, [decimal]);
  const screen = useProductScreen();
  const workspace = useWorkspaceHeader();
  const environmentView = workspace && screen === "environment";
  const product = productText(locale);
  const [profile, setProfile] = useState<Profile>(() => {
    const selected = fragmentParams().get("profile");
    return PROFILES.find(id => id === selected) ?? (screen === "environment" ? "geometric-atmosphere" : "constant-force");
  });
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [issues, setIssues] = useState<Issues>({});
  const [accepted, setAccepted] = useState<{ value: Accepted; form: Draft } | null>(null);
  const [dirty, setDirty] = useState(true);
  const [edited, setEdited] = useState(false);
  const [busy, setBusy] = useState<"loading" | "checking" | "running" | null>(null);
  useOfflineActivity(!!busy && busy !== "loading");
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
          setCatalog(value.value); setDraft(defaults(value.value, decimalRef.current));
        }
      } catch (error) {
        if (alive) setIssues(workerIssue(error, null));
      } finally {
        if (alive) setBusy(null);
      }
    })();
    return () => { alive = false; };
  }, [profile]);
  useEffect(() => () => { worker.current?.terminate(); }, []);
  useEffect(() => {
    if (!edited || !dirty) return;
    const quit = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", quit);
    return () => window.removeEventListener("beforeunload", quit);
  }, [edited, dirty]);

  const onIssue = useCallback((key: string, issue: InputIssue) => setIssues(prior => ({ ...prior, [key]: issue })), []);
  const change = useCallback((transform: (draft: Draft) => Draft, key?: string) => {
    revision.current++;
    setEdited(true);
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

  return <main className="lab" data-environment-workspace={environmentView || undefined}>
    {catalog && <a href={"./science-library.html#model=" + encodeURIComponent(catalog.modelId)}>{offlineText(locale)("library")}</a>}
    <header className="masthead">
      <div>{!workspace && <a className="brand" href="./">{productName}</a>}<h1>{screen === "environment" ? product("environment") : text.ui("inputTitle")}</h1></div>
      {!workspace && <LanguageSelect locale={locale} choose={choose} disabled={Boolean(busy)} className="language" />}
    </header>
    <nav className="review-nav" aria-label={text.ui("experiment")}>
      <button type="button" aria-pressed={runProfiles.has(profile)} disabled={Boolean(busy)} onClick={() => setProfile("constant-force")}>{text.word("physics")}</button>
      <button type="button" aria-pressed={!runProfiles.has(profile)} disabled={Boolean(busy)} onClick={() => setProfile("geometric-atmosphere")}>{text.word("environment")}</button>
    </nav>
    <section className="workspace">
      {environmentView && <section className="panel environment-observation" aria-label={product(isVirtual(profile) ? "virtualEnvironment" : "earthReference")}>
        <div className="product-panel-title"><strong>{product(isVirtual(profile) ? "virtualEnvironment" : "earthReference")}</strong>
          <span>{text.ui("observation")}</span></div>
        <div className="environment-diagram" data-virtual={isVirtual(profile)} aria-hidden="true">
          <div className="environment-globe"><i /><i /><i /></div>
        </div>
        {result && <dl className="facts environment-readings">
          {resultRows(result.result, text).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl>}
      </section>}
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
