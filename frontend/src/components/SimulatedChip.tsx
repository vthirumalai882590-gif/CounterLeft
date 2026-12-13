import { useI18n } from '../lib/i18n/I18nProvider'
import { InfoIcon } from './Icons'

export function SimulatedChip({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n()
  return (
    <span
      title={t('label.simulatedHint')}
      className={
        'inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 font-semibold tracking-wide text-amber-900 uppercase ' +
        (compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs')
      }
    >
      <InfoIcon className="size-3 shrink-0 text-amber-700" />
      {t('label.simulated')}
    </span>
  )
}
