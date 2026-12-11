export const locales = ["en", "ja", "ko", "zh-Hans", "zh-Hant"] as const;
export type Locale = typeof locales[number];
export type Translation = readonly [en: string, ja: string, ko: string, simplified: string, traditional: string];

export function translate(locale: Locale, entry: Translation): string {
  return entry[locales.indexOf(locale)]!;
}

export const localeNames: Readonly<Record<Locale, string>> = {
  en: "English", ja: "日本語", ko: "한국어", "zh-Hans": "简体中文", "zh-Hant": "繁體中文",
};

export function isLocale(value: string | null): value is Locale {
  return value !== null && (locales as readonly string[]).includes(value);
}

export function preferredLocale(preferences: readonly string[]): Locale {
  for (const preference of preferences) {
    let tag: Intl.Locale;
    try { tag = new Intl.Locale(preference); }
    catch { continue; }
    if (tag.language === "en" || tag.language === "ja" || tag.language === "ko") return tag.language;
    if (tag.language === "zh") {
      if (tag.script === "Hans") return "zh-Hans";
      if (tag.script === "Hant") return "zh-Hant";
      return tag.region && ["TW", "HK", "MO"].includes(tag.region) ? "zh-Hant" : "zh-Hans";
    }
  }
  return "en";
}
