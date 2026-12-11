import { useEffect, useState } from "react";
import { isLocale, localeNames, locales } from "@rocket-laboratory/i18n/locale";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { uiText } from "@rocket-laboratory/i18n/ui";
import type { UiKey } from "@rocket-laboratory/i18n/ui";
import { describePage, firstLocale, saveLocale } from "./site-locale";

export function useSiteLocale(title?: UiKey) {
  const [locale, setLocale] = useState(firstLocale);
  useEffect(() => { describePage(locale, title); }, [locale, title]);
  function choose(next: Locale) {
    setLocale(next);
    saveLocale(next);
  }
  return { locale, choose };
}

export function LanguageSelect({ locale, choose, disabled = false, className }: {
  locale: Locale; choose: (locale: Locale) => void; disabled?: boolean; className?: string;
}) {
  return <label className={className}>{uiText(locale)("language")}
    <select value={locale} disabled={disabled} onChange={event => {
      const next = event.currentTarget.value;
      if (isLocale(next)) choose(next);
    }}>
      {locales.map(id => <option key={id} value={id} lang={id}>{localeNames[id]}</option>)}
    </select>
  </label>;
}
