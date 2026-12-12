import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import type { ReactNode, RefObject } from "react";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { productText } from "@rocket-laboratory/i18n/product";

const query = "(max-width: 640px)";
function subscribe(change: () => void) {
  const media = matchMedia(query);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

export function useProductCompact() {
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches);
}

export function ProductInspector({ locale, name, sheet, children, actions, dialogRef }: {
  locale: Locale; name: string; sheet: boolean; children: ReactNode; actions?: ReactNode;
  dialogRef?: RefObject<HTMLDialogElement | null>;
}) {
  const compact = useProductCompact();
  const useSheet = compact && sheet;
  const text = productText(locale);
  const ownPanel = useRef<HTMLDialogElement>(null);
  const panel = dialogRef ?? ownPanel;
  useLayoutEffect(() => {
    const dialog = panel.current;
    if (!dialog) return;
    if (dialog.matches(":modal")) dialog.close();
    dialog.toggleAttribute("open", !useSheet);
  }, [panel, useSheet]);
  return <>
    {useSheet && (actions ? <div className="product-workbar">
      <button type="button" className="product-inspector-trigger" onClick={() => panel.current?.showModal()}>{name}</button>{actions}
    </div> : <button type="button" className="product-inspector-trigger" onClick={() => panel.current?.showModal()}>{name}</button>)}
    <dialog ref={panel} className={useSheet ? "inspector product-sheet" : "inspector product-inspector"}
      role={useSheet ? "dialog" : "complementary"} aria-label={name}
      onCancel={event => { if (!useSheet) event.preventDefault(); }}>
      {useSheet && <header><h2>{name}</h2><button type="button" onClick={() => panel.current?.close()}>{text("close")}</button></header>}
      {children}
    </dialog>
  </>;
}
