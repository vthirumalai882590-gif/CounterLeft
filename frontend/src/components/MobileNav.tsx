import { NavLink } from 'react-router-dom'

import { DocumentCheckIcon, MapPinIcon, RefreshIcon, SparklesIcon } from './Icons'
import { useI18n } from '../lib/i18n/I18nProvider'

export function MobileNav() {
  const { t } = useI18n()
  const items = [
    { to: '/', label: t('step.serviceShort'), Icon: SparklesIcon, end: true },
    { to: '/documents', label: t('step.documentsShort'), Icon: DocumentCheckIcon, end: false },
    { to: '/centres', label: t('step.centresShort'), Icon: MapPinIcon, end: false },
    { to: '/recheck', label: t('step.recheckShort'), Icon: RefreshIcon, end: false },
  ]

  return (
    <nav
      aria-label="Mobile step navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
    >
      <div className="grid grid-cols-4 gap-1 px-2 py-1.5">
        {items.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              'flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-semibold transition ' +
              (isActive
                ? 'bg-emerald-50 text-emerald-800'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900')
            }
          >
            <Icon className="size-5 shrink-0" />
            <span className="truncate">{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
