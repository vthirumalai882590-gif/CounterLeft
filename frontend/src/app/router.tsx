import { useState } from 'react'
import { createBrowserRouter, Link, Outlet, useLocation } from 'react-router-dom'

import { CitizenStepper } from '../components/CitizenStepper'
import {
  CounterSlotBrandMark,
  ExternalLinkIcon,
  EyeIcon,
  InfoIcon,
  LockIcon,
  UsersIcon,
} from '../components/Icons'
import { LocaleToggle } from '../components/LocaleToggle'
import { MobileNav } from '../components/MobileNav'
import { SimulatedChip } from '../components/SimulatedChip'
import { useI18n } from '../lib/i18n/I18nProvider'
import { useWorkspace } from '../lib/workspace'
import { CentresPage } from '../pages/CentresPage'
import { ChecklistPage } from '../pages/ChecklistPage'
import { DocumentsPage } from '../pages/DocumentsPage'
import { OperatorPage } from '../pages/OperatorPage'
import { RecheckPage } from '../pages/RecheckPage'

export function Layout() {
  const { t } = useI18n()
  const { pathname } = useLocation()
  const {
    easyMode,
    setEasyMode,
    familyAssisted,
    setFamilyAssisted,
    highContrast,
    setHighContrast,
  } = useWorkspace()

  const [disclosureOpen, setDisclosureOpen] = useState(false)
  const isOperatorRoute = pathname.startsWith('/operator')

  return (
    <div
      className={`flex min-h-screen flex-col overflow-x-hidden ${
        easyMode ? 'easy-mode' : ''
      } ${highContrast ? 'high-contrast' : ''}`}
    >
      {/* Keyboard Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-emerald-700 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Compact Sticky Single-Tier Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/" className="flex min-w-0 items-center gap-3">
              <CounterSlotBrandMark className="size-10 shrink-0" />
              <div className="min-w-0">
                <span className="block font-display text-lg font-bold tracking-tight text-slate-900">
                  {t('app.name')}
                </span>
                <span className="hidden truncate text-xs text-slate-600 lg:block">
                  {t('app.tagline')}
                </span>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => setDisclosureOpen((v) => !v)}
              aria-expanded={disclosureOpen}
              className="hidden sm:inline-flex"
              title="View independent prototype disclosure"
            >
              <SimulatedChip compact />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isOperatorRoute ? (
              <>
                <button
                  type="button"
                  onClick={() => setEasyMode(!easyMode)}
                  aria-pressed={easyMode}
                  className={
                    'min-h-10 rounded-xl border px-3 py-1.5 text-xs font-semibold transition sm:text-sm ' +
                    (easyMode
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100')
                  }
                >
                  {t('mode.easyView')}
                </button>

                <button
                  type="button"
                  onClick={() => setFamilyAssisted(!familyAssisted)}
                  aria-pressed={familyAssisted}
                  className={
                    'inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition sm:text-sm ' +
                    (familyAssisted
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100')
                  }
                >
                  <UsersIcon className="size-4" />
                  <span className="hidden sm:inline">{t('mode.familyAssisted')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setHighContrast(!highContrast)}
                  aria-pressed={highContrast}
                  title={t('mode.highContrast')}
                  aria-label={t('mode.highContrast')}
                  className={
                    'inline-flex min-h-10 items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ' +
                    (highContrast
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100')
                  }
                >
                  <EyeIcon className="size-4" />
                  <span className="hidden xl:inline">{t('mode.highContrast')}</span>
                </button>
              </>
            ) : null}

            <LocaleToggle />

            {!isOperatorRoute ? (
              <Link
                to="/operator"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:text-sm"
              >
                <LockIcon className="size-3.5 text-slate-500" />
                <span className="hidden md:inline">{t('nav.operator')}</span>
                <span className="md:hidden">Operator</span>
              </Link>
            ) : null}
          </div>
        </div>

        {/* Optional expandable single disclosure strip (collapsed by default to save viewport height) */}
        {disclosureOpen ? (
          <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-950 sm:px-6">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
              <p className="flex items-center gap-2">
                <InfoIcon className="size-4 shrink-0 text-amber-700" />
                <span>{t('banner.disclaimer')}</span>
              </p>
              <button
                type="button"
                onClick={() => setDisclosureOpen(false)}
                className="font-bold underline"
              >
                Hide
              </button>
            </div>
          </div>
        ) : null}
      </header>

      <main
        id="main-content"
        className={`mx-auto w-full min-w-0 max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 ${
          isOperatorRoute ? '' : 'pb-24 md:pb-10'
        }`}
      >
        {!isOperatorRoute ? (
          <div className="mb-6">
            <CitizenStepper />
          </div>
        ) : null}
        <Outlet />
      </main>

      <footer className="mt-auto border-t border-slate-200 bg-white pb-20 md:pb-0">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-4 sm:px-6 sm:text-sm">
          <div>
            <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900">
              <CounterSlotBrandMark className="size-6" />
              <span>CounterSlot AI</span>
            </div>
            <p className="mt-2 leading-relaxed">
              Citizen document readiness and live counter verification for Tamil Nadu Income, Community, and Nativity certificates.
            </p>
          </div>

          <div>
            <p className="font-bold text-slate-900">Covered Certificates</p>
            <ul className="mt-2 space-y-1">
              <li>Income Certificate</li>
              <li>Community Certificate</li>
              <li>Nativity Certificate</li>
            </ul>
          </div>

          <div>
            <p className="font-bold text-slate-900">Trust &amp; Simulation Disclosures</p>
            <ul className="mt-2 space-y-1 leading-relaxed">
              <li>{t('footer.limits')}</li>
              <li>{t('banner.disclaimer')}</li>
            </ul>
          </div>

          <div>
            <p className="font-bold text-slate-900">Official Tamil Nadu Portals</p>
            <ul className="mt-2 space-y-1.5">
              <li>
                <a
                  href="https://www.tnesevai.tn.gov.in/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
                >
                  TN e-Sevai Citizen Portal <ExternalLinkIcon className="size-3.5" />
                </a>
              </li>
              <li>
                <a
                  href="https://tnedistrict.tn.gov.in/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
                >
                  TN e-District Status Tracker <ExternalLinkIcon className="size-3.5" />
                </a>
              </li>
              <li>
                <Link
                  to="/operator"
                  className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:underline"
                >
                  Participating Operator Login
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </footer>

      {!isOperatorRoute ? <MobileNav /> : null}
    </div>
  )
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <ChecklistPage /> },
      { path: 'documents', element: <DocumentsPage /> },
      { path: 'centres', element: <CentresPage /> },
      { path: 'recheck', element: <RecheckPage /> },
      { path: 'operator', element: <OperatorPage /> },
      { path: '*', element: <ChecklistPage /> },
    ],
  },
])
