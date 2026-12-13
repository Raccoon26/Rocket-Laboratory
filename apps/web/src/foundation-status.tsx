import { useEffect, useMemo, useState } from "react";
import { foundationMessages } from "@rocket-laboratory/i18n";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { productText } from "@rocket-laboratory/i18n/product";
import { projectText } from "@rocket-laboratory/i18n/project";
import { buildAssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";
import { vehicleFixture } from "@rocket-laboratory/contracts/vehicle-fixtures";
import { defaultVehicleView } from "@rocket-laboratory/contracts/vehicle-view";
import { LanguageSelect, useSiteLocale } from "./site-language";
import { useProject, useProjectLogos } from "./project-context";
import { ProjectLibrary } from "./project-library";
import { productHref, useProductScreen, useWorkspaceHeader } from "./product-screen";
import { ProductIcon } from "./product-navigation";
import { setProductTheme, useProductTheme } from "./product-theme";
import { useAssemblyCanvas } from "./use-assembly-canvas";
import { ProjectPreview } from "./project-preview";

type Status = "idle" | "checking" | "ready" | "failed";
const example = vehicleFixture("single");
const destinations = ["vehicle", "spaceport", "experiment", "library"] as const;
const cancel = () => {};

export function FoundationStatus() {
  const [status, setStatus] = useState<Status>("idle");
  const { locale, choose } = useSiteLocale();
  const foundationText = foundationMessages(locale);
  const text = uiText(locale);
  const label = productText(locale);
  const projectLabel = projectText(locale);
  const project = useProject();
  const logos = useProjectLogos();
  const showLibrary = project?.setLibraryOpen;
  const screen = useProductScreen() ?? "home";
  const workspaceHeader = useWorkspaceHeader();
  const theme = useProductTheme();
  const design = project?.initial?.rockets.find(rocket => rocket.design.designId === project.initial?.activeVehicle)?.design ?? example;
  const scene = useMemo(() => buildAssemblyScene(design), [design]);
  const preview = useAssemblyCanvas({
    scene, labels: { part: (_, name) => name, scale: count => String(count) },
    settings: { view: "side", quality: "low", theme, hiddenLayers: [] }, view: defaultVehicleView,
    ids: [], primary: null, placementMode: false, gridStep: null, logos,
  }, cancel, screen === "home", { fitAssembly: true });
  useEffect(() => { if (screen === "projects") showLibrary?.(true); }, [screen, showLibrary]);

  async function checkConnection() {
    setStatus("checking");
    try {
      const { probeFoundation } = await import("@rocket-laboratory/sim-worker");
      await probeFoundation();
      setStatus("ready");
    } catch {
      setStatus("failed");
    }
  }

  return <main className="product-dashboard">
    <header className="page-header">
      <div><h1>{screen === "home" && !workspaceHeader ? foundationText.title : label(screen)}</h1></div>
      {!workspaceHeader && <LanguageSelect locale={locale} choose={choose} className="site-language" />}
    </header>
    {screen === "home" && <div className="product-home">
      <section className="product-hero">
        <div><h2>{label("tagline")}</h2><p>{foundationText.description}</p>
          <div className="product-actions">
            <a className="product-primary" href={productHref("projects")}>{projectLabel("new")}</a>
            <a href={productHref("vehicle")}>{label("vehicle")}</a>
          </div>
        </div>
        <div className="viewport-panel product-hero-view" aria-label={text("observation")}>
          <canvas ref={preview.canvas} aria-hidden="true" />
          {preview.status === "unavailable" && <p>{text("displayUnavailable")}</p>}
        </div>
      </section>
      <section><h2>{label("start")}</h2>
        <nav className="product-cards" aria-label={text("navigation")}>{destinations.map(destination =>
          <a className="product-card" key={destination} href={productHref(destination)}><ProductIcon name={destination} />{label(destination)}</a>
        )}</nav>
      </section>
      <section><h2>{label("projects")}</h2>
        {project?.rows.length ? <div className="project-preview-grid">{project.rows.slice(0, 3).map(row =>
          <article className="project-preview-card" key={row.id}><ProjectPreview entry={row} locale={locale} />
            <a className="product-recent-project" href={productHref("vehicle", row.id)}>{row.meta.name}</a></article>
        )}</div> : <p>{projectLabel("noRows")}</p>}
      </section>
    </div>}
    {screen === "projects" && <div className="project-home"><ProjectLibrary locale={locale} board /></div>}
    {screen === "settings" && <div className="product-settings-workspace">
      <section className="product-card product-appearance">
        <h2>{label("appearance")}</h2>
        <LanguageSelect locale={locale} choose={choose} className="site-language" />
        <label>{text("theme")}<select value={theme} onChange={event => setProductTheme(event.currentTarget.value === "light" ? "light" : "dark")}>
          <option value="dark">{text("dark")}</option><option value="light">{text("light")}</option>
        </select></label>
      </section>
      <section id="product-settings-offline" className="product-card" />
    </div>}
    {screen !== "projects" && <section className="product-diagnostics">
      <h2>{label("diagnostics")}</h2>
      <div className="product-actions">
        <button type="button" onClick={() => void checkConnection()} disabled={status === "checking"}>{foundationText.check}</button>
        <a href="./cpu-check.html">{text("cpuTitle")}</a><a href="./gpu-check.html">{text("gpuTitle")}</a>
      </div>
      <p role="status">{foundationText[status]}</p>
    </section>}
  </main>;
}
