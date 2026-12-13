import { LOCALE_LABELS, LOCALES } from '../lib/i18n'
import { useI18n } from '../lib/i18n/I18nProvider'

export function LocaleToggle() {
  const { locale, setLocale, t } = useI18n()
  return (
    <div
      className="inline-flex flex-wrap items-center gap-0.5 rounded-xl border border-slate-200 bg-slate-100 p-1"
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
            'min-h-9 rounded-lg px-2.5 py-1 text-xs font-semibold transition sm:text-sm ' +
            (locale === code
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'text-slate-700 hover:bg-white hover:text-slate-900')
          }
        >
          {LOCALE_LABELS[code]}
        </button>
      ))}
    </div>
  )
}
