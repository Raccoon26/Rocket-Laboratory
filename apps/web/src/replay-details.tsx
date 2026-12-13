import { useProductScreen } from "./product-screen";
import { lazy, Suspense, useEffect, useState } from "react";
import type { ComponentProps } from "react";
import { replayText } from "@rocket-laboratory/i18n/replay";
import { uiText } from "@rocket-laboratory/i18n/ui";
import type ReplayPanel from "./replay-panel";
import type ReplayMedia from "./replay-media";

const Panel = lazy(() => import("./replay-panel"));
const Media = lazy(() => import("./replay-media"));

export function ReplayDetails(props: ComponentProps<typeof ReplayPanel>) {
  const screen = useProductScreen();
  const initiallyOpen = screen === "replay" || screen === "export";
  const [open, setOpen] = useState(initiallyOpen);
  useEffect(() => { if (initiallyOpen) setOpen(true); }, [initiallyOpen]);
  return <details open={open} className="replay-section" onToggle={event => setOpen(event.currentTarget.open)}>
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
