import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { isLocale, type Locale } from "@matko/course/locale";
import { sourceLocale, translations } from "@matko/locales";

// The phone's words come from @matko/locales (SLJ-187), the same files as the
// desktop's: its own strings under the "mobile" key, which only the phone
// uses (docs/contracts.md, contract 3).
//
// The language follows the phone's, until the app has a setting: Serbian
// written in Latin letters ("sr-Latn") is "sr", other Serbian is Cyrillic
// ("sr-Cyrl"), anything else is English.
export function phoneLocale(): Locale {
  const tag = Intl.DateTimeFormat().resolvedOptions().locale ?? sourceLocale;
  if (/^sr\b/i.test(tag)) return /latn/i.test(tag) ? "sr" : "sr-Cyrl";
  const language = tag.split("-")[0];
  return isLocale(language) ? language : sourceLocale;
}

void i18n.use(initReactI18next).init({
  fallbackLng: sourceLocale,
  interpolation: { escapeValue: false },
  lng: phoneLocale(),
  resources: Object.fromEntries(Object.entries(translations).map(([locale, translation]) => [locale, { translation }])),
});

export default i18n;

// The language the app is showing, for reading courses in it.
export function currentLocale(): Locale {
  return isLocale(i18n.language) ? i18n.language : sourceLocale;
}
