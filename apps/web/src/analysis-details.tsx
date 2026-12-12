import { lazy, Suspense, useState } from "react";
import type { ComponentProps } from "react";
import type AnalysisPanel from "./analysis-panel";
import { analysisText } from "@rocket-laboratory/i18n/analysis";
import { uiText } from "@rocket-laboratory/i18n/ui";

const Panel = lazy(() => import("./analysis-panel"));

export function AnalysisDetails(props: ComponentProps<typeof AnalysisPanel>) {
  const [open, setOpen] = useState(false);
  return <details className="analysis-section" name="analysis-workspace" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{analysisText(props.locale)("title")}</summary>
    {open && <Suspense fallback={<p role="status">{uiText(props.locale)("loading")}</p>}><Panel {...props} /></Suspense>}
  </details>;
}
