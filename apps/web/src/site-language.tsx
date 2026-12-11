import { useEffect, useState } from "react";
import { isLocale, localeNames, locales, preferredLocale } from "@rocket-laboratory/i18n/locale";
import type { Locale } from "@rocket-laboratory/i18n/locale";

const preferenceKey = "rocket-laboratory.locale";
const label: Record<Locale, string> = {
  en: "Language", ja: "言語", ko: "언어", "zh-Hans": "语言", "zh-Hant": "語言",
};

function firstLocale(): Locale {
  try {
    const saved = localStorage.getItem(preferenceKey);
    if (isLocale(saved)) return saved;
  } catch { /* Storage may be unavailable in a private or restricted context. */ }
  return preferredLocale([...(navigator.languages ?? []), navigator.language]);
}

export function useSiteLocale() {
  const [locale, setLocale] = useState(firstLocale);
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  function choose(next: Locale) {
    setLocale(next);
    try { localStorage.setItem(preferenceKey, next); }
    catch { /* The change still applies to this page. */ }
  }
  return { locale, choose };
}

export function LanguageSelect({ locale, choose, disabled = false, className }: {
  locale: Locale; choose: (locale: Locale) => void; disabled?: boolean; className?: string;
}) {
  return <label className={className}>{label[locale]}
    <select value={locale} disabled={disabled} onChange={event => {
      const next = event.currentTarget.value;
      if (isLocale(next)) choose(next);
    }}>
      {locales.map(id => <option key={id} value={id} lang={id}>{localeNames[id]}</option>)}
    </select>
  </label>;
}
