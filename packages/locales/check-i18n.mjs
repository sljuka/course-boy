#!/usr/bin/env node
// Verifies that every locale in packages/locales/src has exactly the same key set as
// en.json, which is the source of truth. Untranslated or orphaned keys are the
// easiest thing to introduce and the hardest to notice by clicking around.
//
// Plurals are the one difference allowed: a count's words are keys ending in
// a plural form (`_one`, `_other`), and each language needs the forms its own
// plural rules have (Intl.PluralRules, which i18next uses too). English has
// `one` and `other`; Serbian also `few` (2–4, 22–24, …): without
// `count_few`, i18next falls back to English for those numbers.
//
// Usage: npm run check:i18n (node packages/locales/check-i18n.mjs)

import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const localesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'src')

const SOURCE_LOCALE = 'en'

function flattenKeys(value, prefix = '') {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return [prefix]
  }

  return Object.entries(value).flatMap(([key, nested]) =>
    flattenKeys(nested, prefix ? `${prefix}.${key}` : key),
  )
}

function readLocale(locale) {
  const file = path.join(localesDir, `${locale}.json`)
  return JSON.parse(readFileSync(file, 'utf8'))
}

function listLocales() {
  return readdirSync(localesDir)
    .filter((file) => file.endsWith('.json'))
    .map((file) => path.basename(file, '.json'))
}

const locales = listLocales()

if (!locales.includes(SOURCE_LOCALE)) {
  console.error(`✖ missing source locale packages/locales/src/${SOURCE_LOCALE}.json`)
  process.exit(1)
}

const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/

// The keys a locale must have: the source's, with each plural (a key with
// `_other`) in the locale's own plural forms instead of the source's.
function expectedKeys(sourceKeys, locale) {
  const forms = new Intl.PluralRules(locale).resolvedOptions().pluralCategories
  const plurals = new Set([...sourceKeys].filter((key) => key.endsWith('_other')).map((key) => key.slice(0, -'_other'.length)))
  const expected = new Set()
  for (const key of sourceKeys) {
    const base = key.replace(PLURAL_SUFFIX, '')
    if (base !== key && plurals.has(base)) continue
    expected.add(key)
  }
  for (const base of plurals) {
    for (const form of forms) expected.add(`${base}_${form}`)
  }
  return expected
}

const sourceKeys = new Set(flattenKeys(readLocale(SOURCE_LOCALE)))
let failed = false

for (const locale of locales) {
  const expected = expectedKeys(sourceKeys, locale)
  const keys = new Set(flattenKeys(readLocale(locale)))
  if (locale === SOURCE_LOCALE) {
    // The source itself needs its language's plural forms too.
    const missingForms = [...expected].filter((key) => !keys.has(key)).sort()
    for (const key of missingForms) console.error(`✖ ${locale}: missing plural form ${key}`)
    if (missingForms.length > 0) failed = true
    continue
  }

  const missing = [...expected].filter((key) => !keys.has(key)).sort()
  const extra = [...keys].filter((key) => !expected.has(key)).sort()

  if (missing.length === 0 && extra.length === 0) {
    console.log(`✔ ${locale}: ${keys.size} keys, in sync with ${SOURCE_LOCALE}`)
    continue
  }

  failed = true
  console.error(`✖ ${locale}:`)

  for (const key of missing) {
    console.error(`    missing (present in ${SOURCE_LOCALE}, or a plural form of ${locale}): ${key}`)
  }

  for (const key of extra) {
    console.error(`    orphaned (absent in ${SOURCE_LOCALE}, and not a plural form of ${locale}): ${key}`)
  }
}

if (failed) {
  console.error(
    `\n${SOURCE_LOCALE}.json is the source of truth: add missing keys, delete orphaned ones.`,
  )
  process.exit(1)
}
