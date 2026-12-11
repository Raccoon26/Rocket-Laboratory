import { isLocale, preferredLocale } from "@rocket-laboratory/i18n/locale";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { productName, uiText } from "@rocket-laboratory/i18n/ui";
import type { UiKey } from "@rocket-laboratory/i18n/ui";

const preferenceKey = "rocket-laboratory.locale";

export function firstLocale(): Locale {
  try {
    const saved = localStorage.getItem(preferenceKey);
    if (isLocale(saved)) return saved;
  } catch { /* Storage may be unavailable in restricted contexts. */ }
  return preferredLocale([...(navigator.languages ?? []), navigator.language]);
}

export function saveLocale(locale: Locale) {
  try { localStorage.setItem(preferenceKey, locale); }
  catch { /* The change still applies to this page. */ }
}

export function describePage(locale: Locale, title?: UiKey) {
  document.documentElement.lang = locale;
  document.title = title ? uiText(locale)(title) + " · " + productName : productName;
}
