// The languages Matko's apps and course packages speak. Each app sets up its
// own translations (the desktop's src/lib/i18n.ts) from these.
export const locales = ['en', 'sr', 'sr-Cyrl'] as const
export type Locale = (typeof locales)[number]

export function isLocale(value: unknown): value is Locale {
  return locales.includes(value as Locale)
}
