import { useProductScreen } from "./product-screen";
import { lazy, Suspense, useEffect, useState } from "react";
import type { ComponentProps } from "react";
import { replayText } from "@rocket-laboratory/i18n/replay";
import { uiText } from "@rocket-laboratory/i18n/ui";
import type ReplayPanel from "./replay-panel";
import type ReplayMedia from "./replay-media";

const Media = lazy(() => import("./replay-media"));

export function DeferredReplay(props: ComponentProps<typeof ReplayPanel>) {
  const [Panel, setPanel] = useState<typeof ReplayPanel | null>();
  useEffect(() => {
    let active = true;
    void import("./replay-panel").then(({ default: Replay }) => {
      if (active) setPanel(() => Replay);
    }, () => {
      if (active) setPanel(null);
    });
    return () => { active = false; };
  }, []);
  if (Panel) return <Panel {...props} />;
  const text = uiText(props.locale);
  return Panel === null ? <p role="alert">{text("load")}</p> : <p role="status">{text("loading")}</p>;
}

export function ReplayDetails(props: ComponentProps<typeof ReplayPanel>) {
  const screen = useProductScreen();
  const initiallyOpen = screen === "replay" || screen === "export";
  const [open, setOpen] = useState(initiallyOpen);
  useEffect(() => { if (initiallyOpen) setOpen(true); }, [initiallyOpen]);
  return <details open={open} className="replay-section" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{replayText(props.locale)("replay")}</summary>
    {open && <DeferredReplay {...props} />}
  </details>;
}

export function LiveCaptureDetails(props: ComponentProps<typeof ReplayMedia>) {
  const [open, setOpen] = useState(false);
  return <details className="replay-live" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{replayText(props.locale)("live")}</summary>
    {open && <Suspense fallback={<p role="status">{uiText(props.locale)("loading")}</p>}><Media {...props} /></Suspense>}
  </details>;
}
