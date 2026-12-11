import { useState } from "react";
import { foundationMessages } from "@rocket-laboratory/i18n";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { spaceportText } from "@rocket-laboratory/i18n/spaceport";
import { LanguageSelect, useSiteLocale } from "./site-language";

type Status = "idle" | "checking" | "ready" | "failed";

export function FoundationStatus() {
  const [status, setStatus] = useState<Status>("idle");
  const { locale, choose } = useSiteLocale();
  const foundationText = foundationMessages(locale);
  const text = uiText(locale);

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

  return (
    <main>
      <h1>{foundationText.title}</h1>
      <LanguageSelect locale={locale} choose={choose} className="site-language" />
      <p>{foundationText.description}</p>
      <nav aria-label={text("navigation")}>
        <ul>
          <li><a href="./input-check.html">{text("inputTitle")}</a></li>
          <li><a href="./render-check.html">{text("renderTitle")}</a></li>
          <li><a href="./vehicle-check.html">{text("vehicleTitle")}</a></li>
          <li><a href="./launch-check.html">{text("launchTitle")}</a></li>
          <li><a href="./launch-check.html#spaceport">{spaceportText(locale)("designer")}</a></li>
          <li><a href="./cpu-check.html">{text("cpuTitle")}</a></li>
          <li><a href="./gpu-check.html">{text("gpuTitle")}</a></li>
        </ul>
      </nav>
      <button type="button" onClick={checkConnection} disabled={status === "checking"}>
        {foundationText.check}
      </button>
      <p role="status">{foundationText[status]}</p>
    </main>
  );
}
