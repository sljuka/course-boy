import type { Locale } from "@znamo/course/locale";

import en from "./en.json";
import sr from "./sr.json";
import srCyrl from "./sr-Cyrl.json";

// Every word the apps show, by language: one JSON file per language, en.json
// the source of truth, and every other file with exactly its keys, plurals in
// the language's own forms (`npm run check:i18n`, packages/locales/check-i18n.mjs). The languages are
// @znamo/course's list, so a language on the list without a file here, or a
// file without its language, doesn't compile.

export type Translation = typeof en;

export const sourceLocale = "en" satisfies Locale;

export const translations: Record<Locale, Translation> = { en, sr, "sr-Cyrl": srCyrl };
