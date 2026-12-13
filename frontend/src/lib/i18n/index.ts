import { en, type Dict, type DictKey } from './en'
import { hi } from './hi'
import { ta } from './ta'
import { tanglish } from './tanglish'

export type Locale = 'en' | 'ta' | 'hi' | 'tanglish'

export const LOCALES: Locale[] = ['en', 'ta', 'hi', 'tanglish']

export const LOCALE_LABELS: Record<Locale, string> = {
  en: 'English',
  ta: 'தமிழ்',
  hi: 'हिन्दी',
  tanglish: 'Tanglish',
}

export const dictionaries: Record<Locale, Dict> = { en, ta, hi, tanglish }

export function translate(locale: Locale, key: DictKey): string {
  return dictionaries[locale][key] ?? dictionaries.en[key] ?? key
}

export type { Dict, DictKey }
