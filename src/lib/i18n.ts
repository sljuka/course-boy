import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import en from '../locales/en.json'
import sr from '../locales/sr.json'
import srCyrl from '../locales/sr-Cyrl.json'
import { locales, type Locale } from '@matko/course/locale'

const resources = {
  en: {
    translation: en,
  },
  sr: {
    translation: sr,
  },
  'sr-Cyrl': {
    translation: srCyrl,
  },
} as const

// The language list is shared with the other apps (@matko/course, SLJ-187).
export { isLocale, locales, type Locale } from '@matko/course/locale'

export function detectLocale(): Locale {
  if (typeof navigator === 'undefined') {
    return 'en'
  }

  const preferredLocales = navigator.languages?.length
    ? navigator.languages
    : [navigator.language]

  for (const locale of preferredLocales) {
    const normalizedLocale = locale.toLowerCase()

    if (
      normalizedLocale.startsWith('sr-cyrl') ||
      normalizedLocale.startsWith('sr_rs@cyrillic')
    ) {
      return 'sr-Cyrl'
    }

    if (normalizedLocale.startsWith('sr')) {
      return 'sr'
    }

    if (normalizedLocale.startsWith('en')) {
      return 'en'
    }
  }

  return 'en'
}

void i18n.use(initReactI18next).init({
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
  lng: 'en',
  resources,
  supportedLngs: locales,
})

export { i18n }
