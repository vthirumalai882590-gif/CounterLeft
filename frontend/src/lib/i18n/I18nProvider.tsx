import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import { LOCALES, translate, type DictKey, type Locale } from './index'
import { safeStorage } from '../storage'

const STORAGE_KEY = 'counterslot.locale'

interface I18nValue {
  locale: Locale
  setLocale: (next: Locale) => void
  t: (key: DictKey) => string
}

const I18nContext = createContext<I18nValue | null>(null)

function initialLocale(): Locale {
  const stored = safeStorage.get(STORAGE_KEY)
  return LOCALES.includes(stored as Locale) ? (stored as Locale) : 'en'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale)

  useEffect(() => {
    safeStorage.set(STORAGE_KEY, locale)
    document.documentElement.lang = locale === 'ta' ? 'ta' : locale === 'hi' ? 'hi' : 'en'
  }, [locale])

  const setLocale = useCallback((next: Locale) => setLocaleState(next), [])
  const t = useCallback((key: DictKey) => translate(locale, key), [locale])

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const context = useContext(I18nContext)
  if (!context) throw new Error('useI18n must be used inside I18nProvider')
  return context
}
