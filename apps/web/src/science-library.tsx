import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { experimentCatalog } from "@rocket-laboratory/contracts/experiment-catalog";
import type { ExperimentProfile } from "@rocket-laboratory/contracts/inputs";
import { experimentText } from "@rocket-laboratory/i18n/experiments";
import { inputText } from "@rocket-laboratory/i18n/inputs";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { offlineText } from "@rocket-laboratory/i18n/offline";
import { libraryText } from "@rocket-laboratory/i18n/science-library";
import { productName, uiText } from "@rocket-laboratory/i18n/ui";
import { productText } from "@rocket-laboratory/i18n/product";
import { exampleUrl, libraryScope, registryVersion, scienceRegistry, searchModels, verificationLabels } from "./science-registry";
import type { LibraryModel } from "./science-registry";
import { fragmentParams } from "./local-address";
import { LanguageSelect, useSiteLocale } from "./site-language";
import { useWorkspaceHeader } from "./product-screen";
import { ProductInspector } from "./product-inspector";
import "./style.css";
import "./science-library.css";

const references = [
  ["BIPM · SI Brochure", "https://www.bipm.org/en/publications/si-brochure"],
  ["NASA · NASA-STD-7009B", "https://standards.nasa.gov/standard/NASA/NASA-STD-7009"],
  ["Cambridge · Numerical Analysis II", "https://help.uis.cam.ac.uk/system/files/documents/na2.pdf#page=49"],
] as const;

function ModelEvidence({ model, locale }: { model: LibraryModel; locale: Locale }) {
  const text = libraryText(locale), input = inputText(locale);
  const evidence = model.evidence;
  const fields = useMemo(() => [...new Map((evidence?.profiles ?? []).flatMap(profile =>
    (experimentCatalog[profile as ExperimentProfile]?.fields ?? []).map(field => [field.fieldId, field] as const))).values()], [evidence]);
  return <>
    <h3>{text(evidence ? "libraryScope" : "libraryCandidate")}</h3>
    {libraryScope(model, locale).map(item => <p key={item}>{item}</p>)}
    {evidence ? <>
      <h3>{text("libraryInputs")}</h3>
      {fields.length > 0 && <ul>{fields.map(field => <li key={field.fieldId}>{input.name(field.fieldId)} · {field.unit}</li>)}</ul>}
      <p>{evidence.units.join(" · ")}</p>
      <h3>{text("libraryFormula")}</h3>
      <p className="science-equation"><code>{evidence.equation}</code></p>
      <h3>{text("libraryEvidence")}</h3>
      <p>{text(evidence.proof)}</p>
      <p><a href={evidence.source[1]} rel="noreferrer">{text("librarySources")} · {evidence.source[0]}</a></p>
      <h3>{text("libraryProfiles")}</h3>
      <ul>{evidence.profiles.map(profile => <li key={profile}><a href={exampleUrl(profile)}>{experimentText(locale, profile)}</a></li>)}</ul>
    </> : <>
      <p>{text("libraryFuture")} · {model.stage}</p>
      <p>{text("libraryNoEvidence")}</p>
      <p>{text("libraryUnavailable")}</p>
    </>}
  </>;
}

function Entry({ model, locale, initial }: { model: LibraryModel; locale: Locale; initial: boolean }) {
  const text = libraryText(locale), ui = uiText(locale);
  const [open, setOpen] = useState(initial);
  return <article className="science-entry" data-science-model={model.id} data-science-status={model.status}>
    <h2>{text(model.name)}</h2>
    <p><code>{model.id}</code>{model.version && <> · v{model.version}</>} · {ui(verificationLabels[model.status])} ({model.status})</p>
    <details open={open} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>{text("libraryDetails")}</summary>
      {open && <ModelEvidence model={model} locale={locale} />}
    </details>
  </article>;
}

function ScienceLibrary() {
  const { locale, choose } = useSiteLocale();
  const text = libraryText(locale), ui = uiText(locale), offline = offlineText(locale);
  const product = productText(locale);
  const workspace = useWorkspaceHeader();
  const initial = fragmentParams().get("model");
  const [query, search] = useState(initial ?? "");
  const [field, setField] = useState("");
  const [status, setStatus] = useState("");
  const [supported, setSupported] = useState(false);
  const [selected, select] = useState(initial ?? "");
  const found = useMemo(() => searchModels(locale, query, field, status, supported), [locale, query, field, status, supported]);
  const cards = workspace ? found.toSorted((a, b) => Number(b.evidence !== undefined) - Number(a.evidence !== undefined)) : found;
  const model = cards.find(item => item.id === selected) ?? cards[0];
  const totals = Object.keys(verificationLabels).flatMap(key => {
    const count = scienceRegistry.models.filter(model => model.status === key).length;
    return count ? [new Intl.NumberFormat(locale).format(count) + " " + key] : [];
  });
  useEffect(() => { document.title = offlineText(locale)("library") + " · " + productName; }, [locale]);
  return <main className="science-library" data-product-library={workspace || undefined}>
    <h1>{offline("library")}</h1>
    {!workspace && <LanguageSelect locale={locale} choose={choose} />}
    <p>{text("libraryIntro")}</p>
    {workspace ? <div className="mission-cards reference-summary">
      {Object.keys(verificationLabels).filter(key => scienceRegistry.models.some(item => item.status === key)).map(key => <div key={key}>
        <span>{ui(verificationLabels[key as keyof typeof verificationLabels])}</span>
        <strong>{new Intl.NumberFormat(locale).format(scienceRegistry.models.filter(item => item.status === key).length)}</strong></div>)}
      <div><span>{text("libraryModelSet")}</span><strong>v{registryVersion}</strong></div>
    </div> : <><p>{text("libraryModelSet")} · v{registryVersion} · {totals.join(" · ")}</p><p>{text("libraryVirtual")}</p></>}
    <div className="science-filters">
      <label>{text("librarySearch")}<input type="search" value={query} onChange={event => search(event.currentTarget.value)} /></label>
      <label>{text("libraryField")}<select value={field} onChange={event => setField(event.currentTarget.value)}>
        <option value="">{text("libraryAll")}</option>
        {scienceRegistry.candidates.map(item => <option key={item.id} value={item.id}>{text(item.name)}</option>)}
      </select></label>
      <label>{ui("verification")}<select value={status} onChange={event => setStatus(event.currentTarget.value)}>
        <option value="">{text("libraryAll")}</option>
        {Object.entries(verificationLabels).map(([key, label]) => <option key={key} value={key}>{ui(label)}</option>)}
      </select></label>
      <label><input type="checkbox" checked={supported} onChange={event => setSupported(event.currentTarget.checked)} />
        {" "}{text("librarySupported")}</label>
    </div>
    <p role="status">{found.length ? text("libraryResults") + " · " + new Intl.NumberFormat(locale).format(found.length) : text("libraryNone")}</p>
    {workspace ? <div className="science-workspace">
      <div className="science-results" aria-label={product("referenceModels")}>
        {cards.map(item => <article key={item.id} className="science-entry" data-science-model={item.id} data-science-status={item.status}>
          <button type="button" aria-pressed={item.id === model?.id} onClick={() => select(item.id)}>
            <strong>{text(item.name)}</strong><small>{item.id}</small><span>{ui(verificationLabels[item.status])}</span>
          </button>
        </article>)}
      </div>
      {model && <ProductInspector locale={locale} name={product("viewingDetails")} sheet>
        <section className="science-evidence" data-model-evidence={model.id}>
          <h2>{text(model.name)}</h2>
          <p>{ui(verificationLabels[model.status])} · {model.id}{model.version && <> · v{model.version}</>}</p>
          <p>{text("libraryVirtual")}</p>
          <ModelEvidence model={model} locale={locale} />
        </section>
      </ProductInspector>}
    </div> : <div className="science-results">
      {found.map(model => <Entry key={model.id} model={model} locale={locale} initial={model.id === initial} />)}
    </div>}
    <details><summary>{text("librarySources")}</summary><ul>
      {references.map(([label, url]) => <li key={url}><a href={url} rel="noreferrer">{label}</a></li>)}
    </ul></details>
  </main>;
}
createRoot(document.getElementById("science-library")!).render(<ScienceLibrary />);
