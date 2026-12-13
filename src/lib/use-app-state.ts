import { createContext, useContext } from 'react'

import type { Locale } from '@/lib/i18n'
import type { Category, Persona, Theme, UserRole } from '@/lib/preferences'

type AppStateContextValue = {
  category: Category | null
  isLoaded: boolean
  isOnboarded: boolean
  locale: Locale
  nickname: string
  persona: Persona | null
  // Reads the open profile's preferences again (a profile opened from the
  // launcher, without a reload).
  reloadPreferences: () => Promise<void>
  role: UserRole | null
  submittedName: string
  theme: Theme
  setCategory: (category: Category) => void
  setLocale: (locale: Locale) => void
  setNickname: (nickname: string) => void
  setPersona: (persona: Persona) => void
  setRole: (role: UserRole) => void
  setTheme: (theme: Theme) => void
  submitNickname: (nickname: string) => void
}

const AppStateContext = createContext<AppStateContextValue | null>(null)

function useAppState() {
  const context = useContext(AppStateContext)

  if (!context) {
    throw new Error('useAppState must be used within AppStateProvider')
  }

  return context
}

export { AppStateContext, useAppState }
export type { AppStateContextValue }
