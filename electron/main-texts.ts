// The few texts main shows itself (the menu bar icon's, SLJ-129), from the
// app's own locale files, so they're translated and checked like the rest
// (`npm run check:i18n`). `{{name}}` is filled from `values`.

import { sourceLocale, translations } from '@matko/locales'
import type { Locale } from '../src/lib/i18n'

const locales = translations
const en = translations[sourceLocale]

export function backgroundText(
  locale: Locale,
  key: keyof (typeof en)['background'],
  values: Record<string, string | number> = {},
): string {
  const template = locales[locale]?.background?.[key] ?? en.background[key]
  return template.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(values[name] ?? ''))
}
