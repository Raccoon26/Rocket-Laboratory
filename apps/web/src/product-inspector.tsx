import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { productText } from "@rocket-laboratory/i18n/product";

const query = "(max-width: 640px)";
function subscribe(change: () => void) {
  const media = matchMedia(query);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

export function ProductInspector({ locale, name, sheet, children }: {
  locale: Locale; name: string; sheet: boolean; children: ReactNode;
}) {
  const compact = useSyncExternalStore(subscribe, () => matchMedia(query).matches);
  const useSheet = compact && sheet;
  const text = productText(locale);
  const panel = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = panel.current;
    if (!dialog) return;
    if (dialog.matches(":modal")) dialog.close();
    dialog.toggleAttribute("open", !useSheet);
  }, [useSheet]);
  return <>
    {useSheet && <button type="button" className="product-inspector-trigger" onClick={() => panel.current?.showModal()}>{name}</button>}
    <dialog ref={panel} className={useSheet ? "inspector product-sheet" : "inspector product-inspector"}
      role={useSheet ? "dialog" : "complementary"} aria-label={name}
      onCancel={event => { if (!useSheet) event.preventDefault(); }}>
      {useSheet && <header><h2>{name}</h2><button type="button" onClick={() => panel.current?.close()}>{text("close")}</button></header>}
      {children}
    </dialog>
  </>;
}
