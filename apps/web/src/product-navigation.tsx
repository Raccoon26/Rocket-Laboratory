import { useLayoutEffect, useRef } from "react";
import type { MouseEvent } from "react";
import type { ReactNode } from "react";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { productText } from "@rocket-laboratory/i18n/product";
import { productScreens, productHref } from "./product-screen";
import type { ProductScreen } from "./product-screen";
import { LanguageSelect } from "./site-language";
import { saveLocale } from "./site-locale";

const primary = ["home", "projects", "vehicle", "physics", "environment", "spaceport", "control", "analysis", "library", "settings"] as const;
const quick = ["home", "vehicle", "control", "analysis"] as const;
const quickLabel = { home: "home", vehicle: "assemblyQuick", control: "controlQuick", analysis: "analysisQuick" } as const;
const shortcuts = {
  parts: "vehicle", section: "vehicle", history: "vehicle", cameras: "control", space: "control",
  recovery: "control", experiment: "physics", compare: "analysis", replay: "analysis", export: "analysis",
} as const satisfies Partial<Record<ProductScreen, ProductScreen>>;

const symbols: Partial<Record<ProductScreen | "more", string>> = {
  home: "M3 10 12 3l9 7v10h-6v-6H9v6H3z", projects: "M3 6h7l2 2h9v12H3z",
  vehicle: "M9 16l-3 3m9-3 3 3M12 3c4 4 5 8 3 13H9c-2-5-1-9 3-13z",
  physics: "M7 4h10M9 4v6l-5 8v2h16v-2l-5-8V4M7 14h10",
  environment: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM3 12h18m-9-9c5 5 5 13 0 18-5-5-5-13 0-18",
  spaceport: "M3 3h18v18H3zM7 17V7h10v10M5 17h14",
  control: "M3 4h18v13H3zm1 9 4-4 4 4 5-5 3 3M9 21h6m-3-4v4",
  analysis: "M3 3v18h18M6 16l4-5 4 2 6-7",
  library: "M3 4h8v16H3zm10 0h8v16h-8z",
  settings: "M3 6h18m-18 6h18m-18 6h18M8 3v6m8 0v6m-6 0v6",
  more: "M4 6h16M4 12h16M4 18h16",
};

export function ProductIcon({ name }: { name: keyof typeof symbols }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={symbols[name] ?? "M5 12h14m-5-5 5 5-5 5"} /></svg>;
}

export function ProductNavigation({ screen, locale, preferences = false, tools }: {
  screen: ProductScreen; locale: Locale; preferences?: boolean; tools?: ReactNode;
}) {
  const text = productText(locale);
  const dialog = useRef<HTMLDialogElement>(null);
  const bottom = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const navigation = bottom.current;
    if (!navigation) return;
    const measure = () => {
      const height = navigation.getBoundingClientRect().height;
      if (height > 0) document.documentElement.style.setProperty("--rl-nav-height", height + "px");
    };
    const observer = new ResizeObserver(measure);
    observer.observe(navigation);
    measure();
    return () => { observer.disconnect(); document.documentElement.style.removeProperty("--rl-nav-height"); };
  }, []);
  const group = Object.hasOwn(shortcuts, screen) ? shortcuts[screen as keyof typeof shortcuts] : screen;
  function syncAddress(event: MouseEvent<HTMLAnchorElement>, destination: ProductScreen) {
    event.currentTarget.href = productHref(destination);
    dialog.current?.close();
  }
  function links(items: readonly ProductScreen[], icons: boolean, condensed = false) {
    return items.map(item => <a key={item} href={productHref(item)}
      onClick={event => syncAddress(event, item)} aria-current={screen === item ? "page" : undefined}
      data-group-active={item === group}>
      {icons && <ProductIcon name={item} />}{text(condensed ? quickLabel[item as keyof typeof quickLabel] : item)}
    </a>);
  }
  return <>
    <nav className="product-rail" aria-label={text("quick")}>
      {links(primary, true)}
      {group in productScreens && Object.hasOwn(symbols, group) &&
        <div className="product-subnav">{links((Object.keys(shortcuts) as (keyof typeof shortcuts)[]).filter(key => shortcuts[key] === group), false)}</div>}
    </nav>
    <nav ref={bottom} className="product-bottom" aria-label={text("mobileNav")}>
      {links(quick, true, preferences)}
      <button type="button" aria-label={text("more")} onClick={() => dialog.current?.showModal()}><ProductIcon name="more" />{text("moreQuick")}</button>
    </nav>
    <dialog ref={dialog} className="product-sheet" aria-label={text("more")}>
      <header><h2>{text("more")}</h2><button type="button" onClick={() => dialog.current?.close()}>{text("close")}</button></header>
      {preferences && <LanguageSelect locale={locale} choose={saveLocale} className="product-menu-language" />}
      {tools}
      <nav aria-label={text("more")}>{links(Object.keys(productScreens) as ProductScreen[], true)}</nav>
    </dialog>
  </>;
}
