import { useI18n } from '../lib/i18n/I18nProvider'
import { SimulatedChip } from './SimulatedChip'

export function ProvenanceBanner() {
  const { t } = useI18n()
  return (
    <div
      role="note"
      className="border-b border-amber-200/90 bg-amber-50 px-4 py-1.5 text-xs text-amber-950"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 sm:px-2">
        <SimulatedChip />
        <p className="flex-1 leading-snug">{t('banner.disclaimer')}</p>
      </div>
    </div>
  )
}
