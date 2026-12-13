import { useQuery } from '@tanstack/react-query'

import { api } from '../lib/api'
import { useI18n } from '../lib/i18n/I18nProvider'

export function HealthPanel() {
  const { t } = useI18n()
  const { data, isPending, isError } = useQuery({
    queryKey: ['health'],
    queryFn: api.health,
    retry: 1,
    refetchInterval: 30_000,
  })

  const state = isPending
    ? t('health.checking')
    : isError
      ? t('health.unreachable')
      : t('health.connected')
  const dot = isPending ? 'bg-slate-400' : isError ? 'bg-red-600' : 'bg-emerald-700'

  return (
    <section className="civic-surface rounded-2xl p-5 sm:p-6">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800">
        <span className={`size-2.5 rounded-full ${dot}`} aria-hidden="true" />
        <span>
          {t('health.title')}: {state}
        </span>
      </h2>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-slate-600 sm:grid-cols-3">
        <div>
          <dt className="text-xs text-slate-500">{t('health.llm')}</dt>
          <dd className="font-semibold text-slate-900">
            {data?.checks.llm_configured ? `${t('health.yes')} (${data.checks.llm_model})` : t('health.no')}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{t('health.rulesets')}</dt>
          <dd className="tabular-nums font-semibold text-slate-900">
            {data ? `${data.checks.rulesets_loaded} (verified: ${data.checks.rules_verified})` : '-'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{t('health.database')}</dt>
          <dd className="font-semibold text-slate-900">{data?.checks.database ?? '-'}</dd>
        </div>
      </dl>
      {data ? (
        <p className="mt-3 text-xs text-slate-500">
          {data.service} v{data.version} · {data.environment} · {data.checked_at}
        </p>
      ) : null}
    </section>
  )
}
