import { useState } from "react";
import { foundationText } from "@rocket-laboratory/i18n";

type Status = "idle" | "checking" | "ready" | "failed";

export function FoundationStatus() {
  const [status, setStatus] = useState<Status>("idle");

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
      <p>{foundationText.description}</p>
      <button type="button" onClick={checkConnection} disabled={status === "checking"}>
        {foundationText.check}
      </button>
      <p role="status">{foundationText[status]}</p>
    </main>
  );
}
