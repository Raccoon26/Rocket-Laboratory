import { createRoot } from "react-dom/client";
import { productName, uiText } from "@rocket-laboratory/i18n/ui";
import { LanguageSelect, useSiteLocale } from "./site-language";
import "./style.css";

function DiagnosticPage({ device }: { device: "cpu" | "gpu" }) {
  const title = device === "cpu" ? "cpuTitle" : "gpuTitle";
  const { locale, choose } = useSiteLocale(title);
  const text = uiText(locale);
  return <main>
    <a href="./">{productName}</a>
    <h1>{text(title)}</h1>
    <LanguageSelect locale={locale} choose={choose} className="site-language" />
    <p>{text(device === "cpu" ? "cpuHelp" : "gpuHelp")}</p>
  </main>;
}

export function mountDiagnosticPage(device: "cpu" | "gpu") {
  const root = document.getElementById("diagnostic-page");
  if (root) createRoot(root).render(<DiagnosticPage device={device} />);
}
