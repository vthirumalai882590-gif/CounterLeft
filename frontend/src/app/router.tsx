import { createBrowserRouter, Link, NavLink, Outlet } from 'react-router-dom'

import {
  CounterSlotBrandMark,
  DocumentCheckIcon,
  ExternalLinkIcon,
  MapPinIcon,
  RefreshIcon,
  SlidersIcon,
  UsersIcon,
} from '../components/Icons'
import { LocaleToggle } from '../components/LocaleToggle'
import { ProvenanceBanner } from '../components/ProvenanceBanner'
import { useI18n } from '../lib/i18n/I18nProvider'
import { useWorkspace } from '../lib/workspace'
import { CentresPage } from '../pages/CentresPage'
import { ChecklistPage } from '../pages/ChecklistPage'
import { OperatorPage } from '../pages/OperatorPage'
import { RecheckPage } from '../pages/RecheckPage'

function Layout() {
  const { t } = useI18n()
  const { easyMode, setEasyMode, familyAssisted, setFamilyAssisted } = useWorkspace()

  const links: { to: string; label: string; Icon: typeof DocumentCheckIcon }[] = [
    { to: '/', label: t('nav.checklist'), Icon: DocumentCheckIcon },
    { to: '/centres', label: t('nav.centres'), Icon: MapPinIcon },
    { to: '/recheck', label: t('nav.recheck'), Icon: RefreshIcon },
    { to: '/operator', label: t('nav.operator'), Icon: SlidersIcon },
  ]

  return (
    <div className={`flex min-h-full flex-col overflow-x-hidden ${easyMode ? 'easy-mode' : ''}`}>
      <ProvenanceBanner />

      <header className="sticky top-0 z-30 border-b border-[#E2DDD2] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-3">
            <CounterSlotBrandMark className="size-9 shrink-0" />
            <div className="flex min-w-0 flex-col">
              <span className="font-display text-lg font-bold tracking-tight text-slate-900">
                {t('app.name')}
              </span>
              <span className="hidden truncate text-xs text-slate-600 md:block">{t('app.tagline')}</span>
            </div>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEasyMode(!easyMode)}
              aria-pressed={easyMode}
              className={
                'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ' +
                (easyMode
                  ? 'border-[#0A4A44] bg-[#E7F4F1] text-[#0A4A44]'
                  : 'border-[#E2DDD2] bg-[#F7F5EF] text-slate-700 hover:bg-[#EFECE4]')
              }
            >
              {t('mode.easyView')}
            </button>
            <button
              type="button"
              onClick={() => setFamilyAssisted(!familyAssisted)}
              aria-pressed={familyAssisted}
              className={
                'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ' +
                (familyAssisted
                  ? 'border-[#0A4A44] bg-[#E7F4F1] text-[#0A4A44]'
                  : 'border-[#E2DDD2] bg-[#F7F5EF] text-slate-700 hover:bg-[#EFECE4]')
              }
            >
              <UsersIcon className="size-3.5" />
              <span className="hidden sm:inline">{t('mode.familyAssisted')}</span>
            </button>
            <LocaleToggle />
          </div>
        </div>

        <nav className="border-t border-[#ECE8DE] bg-[#FAF9F5]">
          <div className="mx-auto grid max-w-7xl grid-cols-2 gap-1.5 px-4 py-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2 sm:px-6">
            {links.map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:justify-start sm:px-3.5 sm:text-sm ' +
                  (isActive
                    ? 'bg-[#E7F4F1] text-[#0A4A44] ring-1 ring-[#BCE3DA]'
                    : 'text-slate-600 hover:bg-[#EFECE4] hover:text-slate-900')
                }
              >
                <Icon className="size-4 shrink-0" />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      </header>

      <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-9">
        <Outlet />
      </main>

      <footer className="mt-14 border-t border-[#E2DDD2] bg-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
          <div>
            <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900">
              <CounterSlotBrandMark className="size-6" />
              <span>CounterSlot AI</span>
            </div>
            <p className="mt-2.5 leading-relaxed">
              Citizen readiness, multilingual guidance, and counter status verification for Tamil Nadu revenue certificates.
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-900">Covered Certificates</p>
            <ul className="mt-2.5 space-y-1.5">
              <li>Income Certificate (REV-103)</li>
              <li>Community Certificate (REV-101)</li>
              <li>Nativity Certificate (REV-102)</li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-slate-900">Trust &amp; Privacy Guardrails</p>
            <ul className="mt-2.5 space-y-1.5 leading-relaxed">
              <li>{t('footer.limits')}</li>
              <li>AI never invents document rules; Adaption AI only prefills editable fields.</li>
              <li>All participating centre &amp; portal states are labelled SIMULATED.</li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-slate-900">Official Tamil Nadu Portals</p>
            <ul className="mt-2.5 space-y-2">
              <li>
                <a
                  href="https://www.tnesevai.tn.gov.in/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#0A4A44] hover:underline"
                >
                  TN e-Sevai Citizen Portal <ExternalLinkIcon className="size-3" />
                </a>
              </li>
              <li>
                <a
                  href="https://tnedistrict.tn.gov.in/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#0A4A44] hover:underline"
                >
                  TN e-District Tracking Portal <ExternalLinkIcon className="size-3" />
                </a>
              </li>
              <li>
                <a
                  href="https://salem.nic.in/service-category/e-sevai-services/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#0A4A44] hover:underline"
                >
                  e-Sevai Services Directory <ExternalLinkIcon className="size-3" />
                </a>
              </li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  )
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <ChecklistPage /> },
      { path: 'centres', element: <CentresPage /> },
      { path: 'recheck', element: <RecheckPage /> },
      { path: 'operator', element: <OperatorPage /> },
      { path: '*', element: <ChecklistPage /> },
    ],
  },
])
