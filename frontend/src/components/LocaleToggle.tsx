import { LOCALE_LABELS, LOCALES } from '../lib/i18n'
import { useI18n } from '../lib/i18n/I18nProvider'

export function LocaleToggle() {
  const { locale, setLocale, t } = useI18n()
  return (
    <div
      className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] p-0.5"
      aria-label={t('locale.label')}
      role="group"
    >
      {LOCALES.map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => setLocale(code)}
          aria-pressed={locale === code}
          className={
            'rounded-md px-2.5 py-1 text-xs font-medium transition ' +
            (locale === code
              ? 'bg-[#0B4F4A] text-white shadow-xs'
              : 'text-slate-700 hover:bg-white')
          }
        >
          {LOCALE_LABELS[code]}
        </button>
      ))}
    </div>
  )
}
