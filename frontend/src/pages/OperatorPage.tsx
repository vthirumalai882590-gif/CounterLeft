import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'

import { HealthPanel } from '../components/HealthPanel'
import {
  ArrowLeftIcon,
  FingerprintIcon,
  LockIcon,
  PrinterIcon,
  SlidersIcon,
  UsersIcon,
  WifiIcon,
} from '../components/Icons'
import { SimulatedChip } from '../components/SimulatedChip'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n/I18nProvider'
import { safeStorage } from '../lib/storage'
import { useToast } from '../lib/toast'

const TOKEN_KEY = 'counterslot.operatorToken'

export function OperatorPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { notify } = useToast()

  const [tokenInput, setTokenInput] = useState('')
  const [operatorToken, setOperatorToken] = useState<string | null>(() =>
    safeStorage.get(TOKEN_KEY),
  )
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({})

  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: api.health,
  })

  const overviewQuery = useQuery({
    queryKey: ['operator-overview', operatorToken],
    queryFn: () => api.operatorOverview(operatorToken!),
    enabled: Boolean(operatorToken),
    refetchInterval: 15_000,
  })

  const updateCentreMutation = useMutation({
    mutationFn: (args: { centreId: string; payload: Record<string, unknown> }) =>
      api.operatorUpdateCentre(operatorToken!, args.centreId, args.payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['operator-overview'] })
      queryClient.invalidateQueries({ queryKey: ['centres-recommend'] })
      queryClient.invalidateQueries({ queryKey: ['centres-list'] })
      queryClient.invalidateQueries({ queryKey: ['live-recheck'] })
      notify('Centre status updated')
    },
  })

  const scenarioMutation = useMutation({
    mutationFn: (preset: string) => api.operatorScenario(operatorToken!, preset),
    onSuccess: (_data, preset) => {
      queryClient.invalidateQueries({ queryKey: ['operator-overview'] })
      queryClient.invalidateQueries({ queryKey: ['centres-recommend'] })
      queryClient.invalidateQueries({ queryKey: ['centres-list'] })
      queryClient.invalidateQueries({ queryKey: ['live-recheck'] })
      notify(`Applied demo scenario: ${preset.replace(/_/g, ' ')}`)
    },
  })

  const replyMutation = useMutation({
    mutationFn: (args: { id: number; text: string }) =>
      api.operatorReplyEnquiry(operatorToken!, args.id, args.text),
    onSuccess: (_d, vars) => {
      setReplyDrafts((prev) => ({ ...prev, [vars.id]: '' }))
      queryClient.invalidateQueries({ queryKey: ['operator-overview'] })
      queryClient.invalidateQueries({ queryKey: ['enquiries'] })
      notify('Reply sent to citizen tracker')
    },
  })

  const resolveMutation = useMutation({
    mutationFn: (reportId: number) => api.operatorResolveReport(operatorToken!, reportId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['operator-overview'] })
      queryClient.invalidateQueries({ queryKey: ['centres-recommend'] })
      notify('Citizen report marked resolved')
    },
  })

  function connect(token: string) {
    safeStorage.set(TOKEN_KEY, token)
    setOperatorToken(token)
  }

  function disconnect() {
    safeStorage.remove(TOKEN_KEY)
    setOperatorToken(null)
  }

  const overview = overviewQuery.data
  const authConfigured = healthQuery.data?.checks.operator_auth_configured ?? false

  return (
    <div className="space-y-6 panel-enter">
      {/* Separated Operator Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="touch-btn inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          <ArrowLeftIcon className="size-4" />
          <span>Return to {t('nav.citizenPortal')}</span>
        </button>
        <SimulatedChip />
      </div>

      {/* Authentication & Header Card */}
      <section className="civic-surface rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2.5 font-display text-2xl font-bold text-slate-900">
              <SlidersIcon className="size-6 text-emerald-700" />
              <span>{t('operator.heading')}</span>
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Authenticated control console for participating e-Sevai centre availability, equipment status, hybrid queue splits, and enquiries.
            </p>
          </div>
          <span
            className={
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ' +
              (overview
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-slate-100 text-slate-700')
            }
          >
            <LockIcon className="size-3.5" />
            <span>{overview ? 'Authenticated' : 'Locked'}</span>
          </span>
        </div>

        {!operatorToken || overviewQuery.isError ? (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs font-semibold text-slate-700 sm:text-sm">
                Operator Access Token
                <input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Enter operator token"
                  className="mt-1 block min-h-11 w-64 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                />
              </label>
              <button
                type="button"
                disabled={!tokenInput.trim()}
                onClick={() => connect(tokenInput.trim())}
                className="touch-btn rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                Sign In
              </button>
              {!authConfigured ? (
                <button
                  type="button"
                  onClick={() => connect('local-demo-operator')}
                  className="touch-btn rounded-xl border border-emerald-700 bg-white px-5 py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-50"
                >
                  {t('operator.connectDemo')}
                </button>
              ) : null}
            </div>
            {overviewQuery.isError ? (
              <p role="alert" className="mt-2.5 text-sm font-medium text-red-700">
                Authentication failed: {overviewQuery.error.message}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm">
            <span className="font-semibold text-emerald-950">
              Operator session active · Shared TN e-Sevai portal:{' '}
              <strong>{overview?.portal.status.toUpperCase() ?? '...'}</strong>
            </span>
            <button
              type="button"
              onClick={disconnect}
              className="min-h-10 rounded-xl border border-slate-300 bg-white px-4 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              Sign Out
            </button>
          </div>
        )}
      </section>

      {overview ? (
        <>
          {/* KPI Strip */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="civic-surface rounded-2xl p-4">
              <span className="block text-xs font-semibold text-slate-500">Operational Centres</span>
              <span className="mt-1 block tabular-nums text-2xl font-bold text-emerald-800">
                {overview.centres.filter((c) => c.operational_status === 'operational').length} /{' '}
                {overview.centres.length}
              </span>
            </div>
            <div className="civic-surface rounded-2xl p-4">
              <span className="block text-xs font-semibold text-slate-500">Unavailable / Unconfirmed</span>
              <span className="mt-1 block tabular-nums text-2xl font-bold text-amber-800">
                {overview.centres.filter((c) => c.operational_status !== 'operational').length}
              </span>
            </div>
            <div className="civic-surface rounded-2xl p-4">
              <span className="block text-xs font-semibold text-slate-500">Pending Enquiries</span>
              <span className="mt-1 block tabular-nums text-2xl font-bold text-slate-900">
                {overview.enquiries.filter((e) => e.status === 'pending').length}
              </span>
            </div>
            <div className="civic-surface rounded-2xl p-4">
              <span className="block text-xs font-semibold text-slate-500">Open Reports</span>
              <span className="mt-1 block tabular-nums text-2xl font-bold text-slate-900">
                {overview.reports.filter((r) => !r.resolved).length}
              </span>
            </div>
          </section>

          {/* Controlled Demo Scenario Triggers */}
          <section className="civic-surface rounded-2xl p-5 sm:p-6">
            <h2 className="text-base font-bold text-slate-900">
              Controlled Disruption &amp; Recovery Simulation
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Test Before You Leave alerts, shared TN portal outage suppression, and counter re-open transitions live.
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => scenarioMutation.mutate('santhome_disruption')}
                className="min-h-11 rounded-xl border border-red-300 bg-red-50 px-4 py-2 text-xs font-bold text-red-900 hover:bg-red-100 sm:text-sm"
              >
                Simulate Santhome Disruption
              </button>
              <button
                type="button"
                onClick={() => scenarioMutation.mutate('mylapore_reopen')}
                className="min-h-11 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 sm:text-sm"
              >
                Open Mylapore South Counter
              </button>
              <button
                type="button"
                onClick={() => scenarioMutation.mutate('portal_outage')}
                className="min-h-11 rounded-xl border border-red-300 bg-red-50 px-4 py-2 text-xs font-bold text-red-900 hover:bg-red-100 sm:text-sm"
              >
                Simulate Shared Portal Outage
              </button>
              <button
                type="button"
                onClick={() => scenarioMutation.mutate('portal_restore')}
                className="min-h-11 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 sm:text-sm"
              >
                Restore Shared Portal
              </button>
              <button
                type="button"
                onClick={() => scenarioMutation.mutate('reset')}
                className="min-h-11 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 sm:text-sm"
              >
                Reset All Demo Data
              </button>
            </div>
          </section>

          {/* Per-Centre Availability, Equipment & Queue Controls */}
          <section className="civic-surface rounded-2xl p-5 sm:p-6">
            <h2 className="text-base font-bold text-slate-900">
              Centre Management, Equipment &amp; Queue Controls
            </h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {overview.centres.map((c) => (
                <div key={c.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-900">{c.name_en}</span>
                      <span className="block text-xs text-slate-600">
                        {c.registration_code} · {c.taluk} Taluk · Checked {c.age_minutes}m ago
                      </span>
                    </div>
                    <span
                      className={
                        'rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ' +
                        (c.operational_status === 'operational'
                          ? 'bg-emerald-100 text-emerald-900'
                          : c.operational_status === 'unconfirmed'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-red-100 text-red-900')
                      }
                    >
                      {c.operational_status}
                    </span>
                  </div>

                  {/* Operational Toggle + Equipment Switches */}
                  <div className="mt-3.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateCentreMutation.mutate({
                          centreId: c.id,
                          payload: {
                            operational_status:
                              c.operational_status === 'operational' ? 'unavailable' : 'operational',
                            operator_available: c.operational_status !== 'operational',
                          },
                        })
                      }
                      className={
                        'min-h-10 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white ' +
                        (c.operational_status === 'operational'
                          ? 'bg-amber-700 hover:bg-amber-800'
                          : 'bg-emerald-700 hover:bg-emerald-800')
                      }
                    >
                      {c.operational_status === 'operational' ? 'Mark Unavailable' : 'Check In Open'}
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={c.equipment.operator_available}
                      onClick={() =>
                        updateCentreMutation.mutate({
                          centreId: c.id,
                          payload: { operator_available: !c.equipment.operator_available },
                        })
                      }
                      className={
                        'inline-flex min-h-10 items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ' +
                        (c.equipment.operator_available
                          ? 'border-emerald-200 bg-white text-emerald-900'
                          : 'border-red-200 bg-red-50 text-red-800')
                      }
                    >
                      <UsersIcon className="size-3.5" />
                      <span>Operator: {c.equipment.operator_available ? 'ON' : 'OFF'}</span>
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={c.equipment.biometric_ready}
                      onClick={() =>
                        updateCentreMutation.mutate({
                          centreId: c.id,
                          payload: { biometric_ready: !c.equipment.biometric_ready },
                        })
                      }
                      className={
                        'inline-flex min-h-10 items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ' +
                        (c.equipment.biometric_ready
                          ? 'border-emerald-200 bg-white text-emerald-900'
                          : 'border-red-200 bg-red-50 text-red-800')
                      }
                    >
                      <FingerprintIcon className="size-3.5" />
                      <span>Biometric: {c.equipment.biometric_ready ? 'OK' : 'OFF'}</span>
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={c.equipment.printer_ready}
                      onClick={() =>
                        updateCentreMutation.mutate({
                          centreId: c.id,
                          payload: { printer_ready: !c.equipment.printer_ready },
                        })
                      }
                      className={
                        'inline-flex min-h-10 items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ' +
                        (c.equipment.printer_ready
                          ? 'border-emerald-200 bg-white text-emerald-900'
                          : 'border-red-200 bg-red-50 text-red-800')
                      }
                    >
                      <PrinterIcon className="size-3.5" />
                      <span>Printer: {c.equipment.printer_ready ? 'OK' : 'OFF'}</span>
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={c.equipment.connectivity_ok}
                      onClick={() =>
                        updateCentreMutation.mutate({
                          centreId: c.id,
                          payload: { connectivity_ok: !c.equipment.connectivity_ok },
                        })
                      }
                      className={
                        'inline-flex min-h-10 items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ' +
                        (c.equipment.connectivity_ok
                          ? 'border-emerald-200 bg-white text-emerald-900'
                          : 'border-red-200 bg-red-50 text-red-800')
                      }
                    >
                      <WifiIcon className="size-3.5" />
                      <span>Internet: {c.equipment.connectivity_ok ? 'OK' : 'OFF'}</span>
                    </button>
                  </div>

                  {/* Queue Split & Counts */}
                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-700">Walk-in Queue:</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateCentreMutation.mutate({
                            centreId: c.id,
                            payload: { active_queue_walkin: Math.max(0, c.queue.walkin_count - 1) },
                          })
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-0.5 font-bold hover:bg-slate-100"
                      >
                        -1
                      </button>
                      <span className="tabular-nums font-bold text-slate-900">{c.queue.walkin_count}</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateCentreMutation.mutate({
                            centreId: c.id,
                            payload: { active_queue_walkin: c.queue.walkin_count + 1 },
                          })
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-0.5 font-bold hover:bg-slate-100"
                      >
                        +1
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-700">Appt Queue:</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateCentreMutation.mutate({
                            centreId: c.id,
                            payload: {
                              active_queue_appointment: Math.max(0, c.queue.appointment_count - 1),
                            },
                          })
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-0.5 font-bold hover:bg-slate-100"
                      >
                        -1
                      </button>
                      <span className="tabular-nums font-bold text-slate-900">
                        {c.queue.appointment_count}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateCentreMutation.mutate({
                            centreId: c.id,
                            payload: { active_queue_appointment: c.queue.appointment_count + 1 },
                          })
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-0.5 font-bold hover:bg-slate-100"
                      >
                        +1
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Enquiries & Reports */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="civic-surface rounded-2xl p-5 sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Advance Citizen Enquiries ({overview.enquiries.length})
              </h2>
              <div className="mt-3 space-y-3">
                {overview.enquiries.length === 0 ? (
                  <p className="text-sm text-slate-500">No advance enquiries yet.</p>
                ) : (
                  overview.enquiries.map((enq) => (
                    <div key={enq.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:text-sm">
                      <div className="flex justify-between font-bold text-slate-900">
                        <span>{enq.centre_name_en}</span>
                        <span>{enq.status}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-slate-700">{enq.message_text}</p>
                      {enq.operator_reply ? (
                        <p className="mt-2 font-semibold text-emerald-800">
                          Replied: {enq.operator_reply}
                        </p>
                      ) : (
                        <div className="mt-3 flex gap-2">
                          <input
                            type="text"
                            value={replyDrafts[enq.id] ?? ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [enq.id]: e.target.value }))
                            }
                            placeholder="Reply (no PII)..."
                            className="min-h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              replyMutation.mutate({
                                id: enq.id,
                                text: replyDrafts[enq.id] || 'Counter open, official fee Rs 60.',
                              })
                            }
                            className="min-h-10 rounded-xl bg-emerald-700 px-4 py-1.5 font-bold text-white"
                          >
                            Reply
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="civic-surface rounded-2xl p-5 sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Citizen Reports &amp; Overcharging Flags ({overview.reports.length})
              </h2>
              <div className="mt-3 space-y-2.5">
                {overview.reports.length === 0 ? (
                  <p className="text-sm text-slate-500">No reports submitted yet.</p>
                ) : (
                  overview.reports.map((rep) => (
                    <div key={rep.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          {rep.centre_name_en} · {rep.report_type.replace(/_/g, ' ')}
                        </span>
                        {rep.resolved ? (
                          <span className="font-bold text-emerald-800">Resolved</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => resolveMutation.mutate(rep.id)}
                            className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-800 hover:bg-slate-100"
                          >
                            Mark Resolved
                          </button>
                        )}
                      </div>
                      {rep.quoted_fee_inr ? (
                        <p className="mt-1 tabular-nums font-semibold text-red-700">
                          Quoted ₹{rep.quoted_fee_inr} vs official ₹{rep.official_fee_inr ?? 60}
                        </p>
                      ) : null}
                      {rep.notes ? <p className="mt-0.5 text-slate-600">{rep.notes}</p> : null}
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </>
      ) : null}

      <HealthPanel />
    </div>
  )
}
