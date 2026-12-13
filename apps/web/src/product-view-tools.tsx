import type { View } from "@rocket-laboratory/contracts/render";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { productText } from "@rocket-laboratory/i18n/product";
import { uiText } from "@rocket-laboratory/i18n/ui";

const directions = [["side", "sideShort"], ["front", "frontShort"], ["top", "topShort"]] as const;

export function ProductViewTools({ locale, view, enabled, direction, zoom, reset }: {
  locale: Locale; view: View; enabled: boolean; direction: (view: View) => void; zoom: (value: number) => void; reset: () => void;
}) {
  const ui = uiText(locale), text = productText(locale);
  return <div className="product-view-tools" role="group" aria-label={ui("viewTools")}>
    {directions.map(([value, label]) => <button key={value} type="button" aria-label={ui(value)} aria-pressed={view === value}
      disabled={!enabled} onClick={() => direction(value)}>{text(label)}</button>)}
    <button type="button" disabled={!enabled} aria-label={ui("zoomIn")} onClick={() => zoom(1.25)}>+</button>
    <button type="button" disabled={!enabled} aria-label={ui("zoomOut")} onClick={() => zoom(0.8)}>−</button>
    <button type="button" disabled={!enabled} onClick={reset}>{text("fit")}</button>
  </div>;
}
