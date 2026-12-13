import { describe, expect, it } from 'vitest'

import { en } from './en'
import { LOCALES, dictionaries, translate } from './index'

describe('i18n', () => {
  it('has no missing or extra keys in any locale', () => {
    const reference = Object.keys(en).sort()
    for (const locale of LOCALES) {
      expect(Object.keys(dictionaries[locale]).sort(), locale).toEqual(reference)
    }
  })

  it('has no empty strings', () => {
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(dictionaries[locale])) {
        expect(value.trim().length, `${locale}:${key}`).toBeGreaterThan(0)
      }
    }
  })

  it('always ships the disclaimer and the simulated label', () => {
    for (const locale of LOCALES) {
      expect(translate(locale, 'banner.disclaimer')).toMatch(/simulat|உருவகப்படுத்த|सिम्युलेटेड/i)
      expect(translate(locale, 'label.simulated').length).toBeGreaterThan(0)
    }
  })

  it('never claims official government status in the disclaimer', () => {
    for (const locale of LOCALES) {
      expect(translate(locale, 'banner.disclaimer')).toMatch(
        /not an official|அதிகாரப்பூர்வ சேவை அல்ல|official service illa|आधिकारिक सेवा नहीं है/i,
      )
    }
  })
})
