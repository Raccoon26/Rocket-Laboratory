import { lazy, Suspense, useState } from "react";
import type { ComponentProps } from "react";
import { replayText } from "@rocket-laboratory/i18n/replay";
import { uiText } from "@rocket-laboratory/i18n/ui";
import type ReplayPanel from "./replay-panel";
import type ReplayMedia from "./replay-media";

const Panel = lazy(() => import("./replay-panel"));
const Media = lazy(() => import("./replay-media"));

export function ReplayDetails(props: ComponentProps<typeof ReplayPanel>) {
  const [open, setOpen] = useState(false);
  return <details className="replay-section" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{replayText(props.locale)("replay")}</summary>
    {open && <Suspense fallback={<p role="status">{uiText(props.locale)("loading")}</p>}><Panel {...props} /></Suspense>}
  </details>;
}

export function LiveCaptureDetails(props: ComponentProps<typeof ReplayMedia>) {
  const [open, setOpen] = useState(false);
  return <details className="replay-live" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{replayText(props.locale)("live")}</summary>
    {open && <Suspense fallback={<p role="status">{uiText(props.locale)("loading")}</p>}><Media {...props} /></Suspense>}
  </details>;
}
