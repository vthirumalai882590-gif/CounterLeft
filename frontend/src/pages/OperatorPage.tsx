import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { HealthPanel } from '../components/HealthPanel'
import { SlidersIcon } from '../components/Icons'
import { SimulatedChip } from '../components/SimulatedChip'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n/I18nProvider'
import { safeStorage } from '../lib/storage'

const TOKEN_KEY = 'counterslot.operatorToken'

export function OperatorPage() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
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
    },
  })

  const scenarioMutation = useMutation({
    mutationFn: (preset: string) => api.operatorScenario(operatorToken!, preset),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['operator-overview'] })
      queryClient.invalidateQueries({ queryKey: ['centres-recommend'] })
      queryClient.invalidateQueries({ queryKey: ['centres-list'] })
    },
  })

  const replyMutation = useMutation({
    mutationFn: (args: { id: number; text: string }) =>
      api.operatorReplyEnquiry(operatorToken!, args.id, args.text),
    onSuccess: (_d, vars) => {
      setReplyDrafts((prev) => ({ ...prev, [vars.id]: '' }))
      queryClient.invalidateQueries({ queryKey: ['operator-overview'] })
      queryClient.invalidateQueries({ queryKey: ['enquiries'] })
    },
  })

  const resolveMutation = useMutation({
    mutationFn: (reportId: number) => api.operatorResolveReport(operatorToken!, reportId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['operator-overview'] })
      queryClient.invalidateQueries({ queryKey: ['centres-recommend'] })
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
    <div className="space-y-6">
      <section className="civic-surface rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 font-display text-xl font-bold text-slate-900">
              <SlidersIcon className="size-5 text-[#0B4F4A]" />
              {t('operator.heading')}
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Manage SIMULATED centre availability, hardware checks, hybrid queue capacity, citizen advance enquiries, and controlled disruption demos.
            </p>
          </div>
          <SimulatedChip />
        </div>

        {!operatorToken || overviewQuery.isError ? (
          <div className="mt-4 rounded-xl border border-[#DFDBD0] bg-[#FAF9F5] p-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs font-semibold text-slate-700">
                Operator Token (OPERATOR_TOKEN)
                <input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Enter local operator token"
                  className="mt-1 block w-64 rounded-lg border border-[#DFDBD0] bg-white px-3 py-2 text-sm"
                />
              </label>
              <button
                type="button"
                disabled={!tokenInput.trim()}
                onClick={() => connect(tokenInput.trim())}
                className="rounded-lg bg-[#0B4F4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#09443F] disabled:opacity-50"
              >
                Connect
              </button>
              {!authConfigured ? (
                <button
                  type="button"
                  onClick={() => connect('local-demo-operator')}
                  className="rounded-lg border border-[#0B4F4A] bg-white px-4 py-2 text-xs font-semibold text-[#0B4F4A] hover:bg-[#E6F4F1]"
                >
                  {t('operator.connectDemo')}
                </button>
              ) : null}
            </div>
            {overviewQuery.isError ? (
              <p className="mt-2 text-xs text-red-700">Auth failed: {overviewQuery.error.message}</p>
            ) : null}
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BCE3DA] bg-[#E6F4F1] px-4 py-2.5 text-xs">
            <span className="font-medium text-[#0B4F4A]">
              Connected to operator controls · Shared portal: <strong>{overview?.portal.status.toUpperCase() ?? '...'}</strong>
            </span>
            <button
              type="button"
              onClick={disconnect}
              className="rounded-md border border-[#DFDBD0] bg-white px-3 py-1 font-medium text-slate-700 hover:bg-[#F6F4EE]"
            >
              Disconnect
            </button>
          </div>
        )}
      </section>

      {overview ? (
        <>
          {/* KPI Summary Strip */}
          <section className="grid grid-cols-2 divide-y divide-[#E2DDD2] rounded-2xl border border-[#E2DDD2] bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-4">
              <span className="block text-xs font-medium text-slate-600">Operational centres</span>
              <span className="mt-1 block tabular-nums font-display text-2xl font-bold text-[#0A4A44]">
                {overview.centres.filter((c) => c.operational_status === 'operational').length} / {overview.centres.length}
              </span>
            </div>
            <div className="p-4">
              <span className="block text-xs font-medium text-slate-600">Disrupted / unconfirmed</span>
              <span className="mt-1 block tabular-nums font-display text-2xl font-bold text-amber-800">
                {overview.centres.filter((c) => c.operational_status !== 'operational').length}
              </span>
            </div>
            <div className="p-4">
              <span className="block text-xs font-medium text-slate-600">Pending enquiries</span>
              <span className="mt-1 block tabular-nums font-display text-2xl font-bold text-slate-900">
                {overview.enquiries.filter((e) => e.status === 'pending').length}
              </span>
            </div>
            <div className="p-4">
              <span className="block text-xs font-medium text-slate-600">Open citizen reports</span>
              <span className="mt-1 block tabular-nums font-display text-2xl font-bold text-slate-900">
                {overview.reports.filter((r) => !r.resolved).length}
              </span>
            </div>
          </section>

          {/* Demo Scenarios */}
          <section className="civic-surface rounded-2xl p-6">
            <h2 className="text-sm font-semibold text-slate-900">
              Controlled Hackathon Demo Scenarios
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Instant state transitions for testing Before You Leave alerts, shared portal outage suppression, and live check-ins.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => scenarioMutation.mutate('santhome_disruption')}
                className="rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-900 hover:bg-red-100"
              >
                Simulate Santhome disruption
              </button>
              <button
                type="button"
                onClick={() => scenarioMutation.mutate('mylapore_reopen')}
                className="rounded-lg border border-[#BCE3DA] bg-[#E6F4F1] px-3 py-1.5 text-xs font-semibold text-[#0B4F4A] hover:bg-[#D5ECE6]"
              >
                Flip Mylapore South Open (Demo Step 7)
              </button>
              <button
                type="button"
                onClick={() => scenarioMutation.mutate('portal_outage')}
                className="rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-900 hover:bg-red-100"
              >
                Simulate Shared TN e-Sevai Portal Outage
              </button>
              <button
                type="button"
                onClick={() => scenarioMutation.mutate('portal_restore')}
                className="rounded-lg border border-[#BCE3DA] bg-[#E6F4F1] px-3 py-1.5 text-xs font-semibold text-[#0B4F4A] hover:bg-[#D5ECE6]"
              >
                Restore Portal
              </button>
              <button
                type="button"
                onClick={() => scenarioMutation.mutate('reset')}
                className="rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-[#ECE8DE]"
              >
                Reset all simulated data
              </button>
            </div>
          </section>

          {/* Participating Centres Grid */}
          <section className="civic-surface rounded-2xl p-6">
            <h2 className="text-sm font-semibold text-slate-900">
              Centre Availability, Equipment &amp; Queue Split Controls
            </h2>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {overview.centres.map((c) => (
                <div key={c.id} className="rounded-xl border border-[#DFDBD0] bg-[#FAF9F5] p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{c.name_en}</span>
                    <span className="tabular-nums font-medium text-slate-600">
                      {c.operational_status.toUpperCase()} · {c.age_minutes}m ago
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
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
                        'rounded-lg px-3 py-1 font-semibold text-white ' +
                        (c.operational_status === 'operational'
                          ? 'bg-amber-700 hover:bg-amber-800'
                          : 'bg-[#0B4F4A] hover:bg-[#09443F]')
                      }
                    >
                      {c.operational_status === 'operational' ? 'Mark unavailable' : 'Check in Open'}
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
                        'rounded-lg border px-2.5 py-1 font-medium transition ' +
                        (c.equipment.biometric_ready
                          ? 'border-[#BCE3DA] bg-[#E7F4F1] text-[#0A4A44]'
                          : 'border-red-200 bg-red-50 text-red-800')
                      }
                    >
                      Biometric: {c.equipment.biometric_ready ? 'OK' : 'OFF'}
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
                        'rounded-lg border px-2.5 py-1 font-medium transition ' +
                        (c.equipment.printer_ready
                          ? 'border-[#BCE3DA] bg-[#E7F4F1] text-[#0A4A44]'
                          : 'border-red-200 bg-red-50 text-red-800')
                      }
                    >
                      Printer: {c.equipment.printer_ready ? 'OK' : 'OFF'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        updateCentreMutation.mutate({
                          centreId: c.id,
                          payload: { active_queue_walkin: c.queue.walkin_count + 2 },
                        })
                      }
                      className="rounded-lg border border-[#DFDBD0] bg-white px-2.5 py-1 font-medium text-slate-800 tabular-nums"
                    >
                      Walk-in ({c.queue.walkin_count}) +2
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Enquiries & Feedback Inbox */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="civic-surface rounded-2xl p-6">
              <h2 className="text-sm font-semibold text-slate-900">
                Advance Citizen Enquiries ({overview.enquiries.length})
              </h2>
              <div className="mt-3 space-y-3">
                {overview.enquiries.length === 0 ? (
                  <p className="text-xs text-slate-500">No advance enquiries yet.</p>
                ) : (
                  overview.enquiries.map((enq) => (
                    <div key={enq.id} className="rounded-xl border border-[#DFDBD0] bg-[#FAF9F5] p-3.5 text-xs">
                      <div className="flex justify-between font-semibold text-slate-900">
                        <span>{enq.centre_name_en}</span>
                        <span>{enq.status}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-slate-700">{enq.message_text}</p>
                      {enq.operator_reply ? (
                        <p className="mt-1.5 font-medium text-[#0B4F4A]">Replied: {enq.operator_reply}</p>
                      ) : (
                        <div className="mt-2 flex gap-2">
                          <input
                            type="text"
                            value={replyDrafts[enq.id] ?? ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [enq.id]: e.target.value }))
                            }
                            placeholder="Reply (no PII)..."
                            className="flex-1 rounded-lg border border-[#DFDBD0] bg-white px-2.5 py-1"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              replyMutation.mutate({
                                id: enq.id,
                                text: replyDrafts[enq.id] || 'Counter open, fee Rs 60.',
                              })
                            }
                            className="rounded-lg bg-[#0B4F4A] px-3 py-1 font-semibold text-white"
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

            <section className="civic-surface rounded-2xl p-6">
              <h2 className="text-sm font-semibold text-slate-900">
                Citizen Reports &amp; Overcharging Flags ({overview.reports.length})
              </h2>
              <div className="mt-3 space-y-2.5">
                {overview.reports.length === 0 ? (
                  <p className="text-xs text-slate-500">No reports submitted yet.</p>
                ) : (
                  overview.reports.map((rep) => (
                    <div key={rep.id} className="rounded-xl border border-[#DFDBD0] bg-[#FAF9F5] p-3.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {rep.centre_name_en} · {rep.report_type}
                        </span>
                        {rep.resolved ? (
                          <span className="font-semibold text-[#0B4F4A]">Resolved</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => resolveMutation.mutate(rep.id)}
                            className="rounded-md border border-[#DFDBD0] bg-white px-2.5 py-0.5 font-medium text-slate-800 hover:bg-[#ECE8DE]"
                          >
                            Resolve
                          </button>
                        )}
                      </div>
                      {rep.quoted_fee_inr ? (
                        <p className="mt-1 tabular-nums text-red-800">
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
