// The few texts main shows itself (the menu bar icon's, SLJ-129), from the
// app's own locale files, so they're translated and checked like the rest
// (`npm run check:i18n`). `{{name}}` is filled from `values`.

import en from '../src/locales/en.json'
import sr from '../src/locales/sr.json'
import srCyrl from '../src/locales/sr-Cyrl.json'
import type { Locale } from '../src/lib/i18n'

const locales: Record<Locale, typeof en> = { en, sr, 'sr-Cyrl': srCyrl }

export function backgroundText(
  locale: Locale,
  key: keyof (typeof en)['background'],
  values: Record<string, string | number> = {},
): string {
  const template = locales[locale]?.background?.[key] ?? en.background[key]
  return template.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(values[name] ?? ''))
}

// What an agent shows the teacher when it connects over MCP (`get_started`
// in mcp-tools.ts, SLJ-246): the ways it can help, asked as a question, with
// the teacher deciding how much it does; as Markdown, in the teacher's
// language. The agent passes it on in its own words, so it's guidance, not a
// script.
export function agentWelcomeText(locale: Locale): string {
  const text = (key: keyof (typeof en)['agentWelcome']) => locales[locale]?.agentWelcome?.[key] ?? en.agentWelcome[key]
  const list = (keys: (keyof (typeof en)['agentWelcome'])[]) => keys.map((key) => `- ${text(key)}`).join('\n')
  return [
    text('connected'),
    list(['organize', 'exerciseTypes', 'ownMaterial', 'review', 'programs']),
    text('youDecide'),
    text('inApp'),
    text('examplesTitle'),
    list(['example1', 'example2', 'example3']),
  ].join('\n\n')
}
