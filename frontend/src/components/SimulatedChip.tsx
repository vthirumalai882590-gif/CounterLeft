import { useI18n } from '../lib/i18n/I18nProvider'

export function SimulatedChip() {
  const { t } = useI18n()
  return (
    <span
      title={t('label.simulatedHint')}
      className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold tracking-wide text-amber-800 uppercase"
    >
      {t('label.simulated')}
    </span>
  )
}
