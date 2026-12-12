import { lazy, Suspense, useEffect, useState } from "react";
import type { ComponentProps } from "react";
import type AnalysisPanel from "./analysis-panel";
import { analysisText } from "@rocket-laboratory/i18n/analysis";
import { uiText } from "@rocket-laboratory/i18n/ui";

const Panel = lazy(() => import("./analysis-panel"));

export function AnalysisDetails({ opened = false, ...props }: ComponentProps<typeof AnalysisPanel> & { opened?: boolean }) {
  const [open, setOpen] = useState(opened);
  useEffect(() => { if (opened) setOpen(true); }, [opened]);
  const content = <Suspense fallback={<p role="status">{uiText(props.locale)("loading")}</p>}><Panel {...props} /></Suspense>;
  if (props.standalone) return content;
  return <details open={open} className="analysis-section" name="analysis-workspace" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{analysisText(props.locale)("title")}</summary>
    {open && content}
  </details>;
}
