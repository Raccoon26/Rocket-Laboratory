import { useState } from "react";
import { foundationMessages } from "@rocket-laboratory/i18n";
import { LanguageSelect, useSiteLocale } from "./site-language";

type Status = "idle" | "checking" | "ready" | "failed";

export function FoundationStatus() {
  const [status, setStatus] = useState<Status>("idle");
  const { locale, choose } = useSiteLocale();
  const foundationText = foundationMessages(locale);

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
      <button type="button" onClick={checkConnection} disabled={status === "checking"}>
        {foundationText.check}
      </button>
      <p role="status">{foundationText[status]}</p>
    </main>
  );
}
