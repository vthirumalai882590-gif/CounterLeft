import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  ExternalLinkIcon,
  RefreshIcon,
  XCircleIcon,
} from '../components/Icons'
import { SimulatedChip } from '../components/SimulatedChip'
import { api, type AppointmentRecord, type CertificateType } from '../lib/api'
import { useI18n } from '../lib/i18n/I18nProvider'
import { useWorkspace } from '../lib/workspace'

const STAGES: { value: AppointmentRecord['application_stage']; label: string }[] = [
  { value: 'planned', label: 'Planned' },
  { value: 'submitted_at_centre', label: 'Submitted' },
  { value: 'vao_verification', label: 'VAO check' },
  { value: 'ri_review', label: 'RI / Tahsildar' },
  { value: 'ready_for_download', label: 'Ready' },
]

export function RecheckPage() {
  const { locale, t } = useI18n()
  const queryClient = useQueryClient()
  const {
    certificateTypes,
    locality,
    selectedCentreId,
    setSelectedCentreId,
    sessionToken,
    ensureSession,
  } = useWorkspace()

  const [centreId, setCentreId] = useState(selectedCentreId)
  const [certType, setCertType] = useState<CertificateType>(certificateTypes[0] ?? 'income')
  const [queueMode, setQueueMode] = useState<'appointment' | 'walkin'>('appointment')
  const [departureMode, setDepartureMode] = useState<'now' | 'slot'>('slot')
  const [plannedHhmm, setPlannedHhmm] = useState('10:30')
  const [departureInMinutes, setDepartureInMinutes] = useState(10)
  const [prepBufferMinutes, setPrepBufferMinutes] = useState(15)
  const [activeAppointmentId, setActiveAppointmentId] = useState<number | undefined>(undefined)

  const centresQuery = useQuery({
    queryKey: ['centres-list', locality],
    queryFn: () =>
      api.listCentres({
        lat: locality.lat,
        lng: locality.lng,
        citizen_taluk: locality.taluk,
      }),
  })

  const appointmentsQuery = useQuery({
    queryKey: ['appointments', sessionToken],
    queryFn: () => api.listAppointments(sessionToken!),
    enabled: Boolean(sessionToken),
  })

  const enquiriesQuery = useQuery({
    queryKey: ['enquiries', sessionToken],
    queryFn: () => api.listEnquiries(sessionToken!),
    enabled: Boolean(sessionToken),
    refetchInterval: 15_000,
  })

  const recheckMutation = useMutation({
    mutationFn: () =>
      api.recheck(
        {
          centre_id: centreId,
          certificate_type: certType,
          departure_in_minutes: departureInMinutes,
          prep_buffer_minutes: prepBufferMinutes,
          queue_mode: queueMode,
          planned_visit_hhmm: departureMode === 'slot' ? plannedHhmm : null,
          lat: locality.lat,
          lng: locality.lng,
          citizen_taluk: locality.taluk,
          appointment_id: activeAppointmentId,
        },
        sessionToken,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] })
    },
  })

  const updateApptMutation = useMutation({
    mutationFn: async (args: {
      id: number
      centre_id?: string
      application_stage?: AppointmentRecord['application_stage']
      reminder_date?: string
    }) => {
      const token = await ensureSession()
      return api.updateAppointment(args.id, args, token)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] })
    },
  })

  const centres = centresQuery.data?.centres ?? []
  const recheckData = recheckMutation.data

  function verdictBannerStyle(verdict: string) {
    if (verdict === 'go_ahead') return 'border-[#BCE3DA] bg-[#E6F4F1] text-[#0B4F4A]'
    if (verdict === 'call_before_travelling') return 'border-amber-300 bg-amber-50 text-amber-950'
    return 'border-red-300 bg-red-50 text-red-950'
  }

  return (
    <div className="space-y-8">
      {/* Decision Desk */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <section className="civic-surface min-w-0 rounded-2xl p-6 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECE8DE] pb-4">
            <h1 className="flex items-center gap-2 font-display text-xl font-bold text-slate-900">
              <RefreshIcon className="size-5 text-[#0B4F4A]" />
              {t('recheck.heading')}
            </h1>
            <SimulatedChip />
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Reassesses operator check-in freshness, biometric/printer status, queue vs hours, and shared TN e-Sevai portal status right before departure.
          </p>

          <div className="mt-4 space-y-3.5">
            <label className="block text-xs font-semibold text-slate-700">
              Centre to check
              <select
                value={centreId}
                onChange={(e) => {
                  setCentreId(e.target.value)
                  setSelectedCentreId(e.target.value)
                  setActiveAppointmentId(undefined)
                }}
                className="mt-1 block w-full rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] px-3 py-2 text-sm font-medium text-slate-900"
              >
                {centres.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name_en} ({c.operational_status})
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-slate-700">
                Certificate
                <select
                  value={certType}
                  onChange={(e) => setCertType(e.target.value as CertificateType)}
                  className="mt-1 block w-full rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] px-3 py-2 text-sm"
                >
                  <option value="income">Income</option>
                  <option value="community">Community</option>
                  <option value="nativity">Nativity</option>
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Queue mode
                <select
                  value={queueMode}
                  onChange={(e) => setQueueMode(e.target.value as typeof queueMode)}
                  className="mt-1 block w-full rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] px-3 py-2 text-sm"
                >
                  <option value="appointment">Appointment</option>
                  <option value="walkin">Walk-in</option>
                </select>
              </label>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700">Departure timing</span>
              <div className="mt-1 inline-flex w-full rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setDepartureMode('slot')}
                  className={
                    'flex-1 rounded-md px-3 py-1.5 font-semibold ' +
                    (departureMode === 'slot' ? 'bg-[#0B4F4A] text-white' : 'text-slate-700')
                  }
                >
                  Planned slot
                </button>
                <button
                  type="button"
                  onClick={() => setDepartureMode('now')}
                  className={
                    'flex-1 rounded-md px-3 py-1.5 font-semibold ' +
                    (departureMode === 'now' ? 'bg-[#0B4F4A] text-white' : 'text-slate-700')
                  }
                >
                  Leaving now
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {departureMode === 'slot' ? (
                <label className="text-xs font-semibold text-slate-700">
                  Planned arrival (IST)
                  <input
                    type="time"
                    value={plannedHhmm}
                    onChange={(e) => setPlannedHhmm(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] px-3 py-1.5 text-sm"
                  />
                </label>
              ) : (
                <label className="text-xs font-semibold text-slate-700">
                  Leaving in (min)
                  <input
                    type="number"
                    min={0}
                    max={240}
                    value={departureInMinutes}
                    onChange={(e) => setDepartureInMinutes(Number(e.target.value) || 0)}
                    className="mt-1 block w-full rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] px-3 py-1.5 text-sm tabular-nums"
                  />
                </label>
              )}

              <label className="text-xs font-semibold text-slate-700">
                Prep buffer (min)
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={prepBufferMinutes}
                  onChange={(e) => setPrepBufferMinutes(Number(e.target.value) || 0)}
                  className="mt-1 block w-full rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] px-3 py-1.5 text-sm tabular-nums"
                />
              </label>
            </div>

            <button
              type="button"
              disabled={!centreId || recheckMutation.isPending}
              onClick={() => recheckMutation.mutate()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B4F4A] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#09443F] disabled:opacity-50"
            >
              <RefreshIcon className="size-4" />
              {recheckMutation.isPending ? 'Checking...' : t('recheck.run')}
            </button>
          </div>
        </section>

        {/* Result Panel */}
        <section className="civic-surface min-w-0 rounded-2xl p-6 lg:col-span-7">
          {!recheckData ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#DFDBD0] bg-[#FAF9F5] px-6 py-14 text-center">
              <RefreshIcon className="size-8 text-[#0B4F4A]" />
              <p className="mt-3 font-display text-base font-semibold text-slate-900">
                Ready to verify your departure window
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-600">
                Select any centre (for example, Mylapore South closed vs Santhome verified open) and run &ldquo;{t('recheck.run')}&rdquo; to inspect live blockers and verified alternatives.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className={`rounded-xl border p-4 ${verdictBannerStyle(recheckData.verdict)}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {recheckData.verdict === 'go_ahead' ? (
                      <CheckCircleIcon className="size-5 text-[#0B4F4A]" />
                    ) : recheckData.verdict === 'call_before_travelling' ? (
                      <AlertTriangleIcon className="size-5 text-amber-700" />
                    ) : (
                      <XCircleIcon className="size-5 text-red-700" />
                    )}
                    <span className="font-display text-lg font-bold uppercase">
                      {recheckData.verdict.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-900 ring-1 ring-[#DFDBD0]">
                    {recheckData.recommended_cta}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <ClockIcon className="size-3.5" />
                    Travel {recheckData.timing.travel_minutes} min + Wait {recheckData.timing.estimated_wait_minutes} min
                  </span>
                  <span>
                    Source: <strong>{recheckData.centre.status_source}</strong> ({recheckData.centre.age_minutes} min ago)
                  </span>
                </div>

                {/* Visual Trip Timeline */}
                <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-white/80 p-2.5 text-[11px] text-slate-800 ring-1 ring-black/5">
                  <div>
                    <span className="block text-slate-500">Est. Arrival</span>
                    <span className="tabular-nums font-semibold">
                      {recheckData.timing.estimated_arrival_iso.slice(11, 16)} IST
                    </span>
                  </div>
                  <div>
                    <span className="block text-slate-500">Counter Wait</span>
                    <span className="tabular-nums font-semibold">
                      ~{recheckData.timing.estimated_wait_minutes} min
                    </span>
                  </div>
                  <div>
                    <span className="block text-slate-500">Est. Finish</span>
                    <span className="tabular-nums font-semibold">
                      {recheckData.timing.estimated_finish_iso.slice(11, 16)} IST
                    </span>
                  </div>
                </div>

                {recheckData.blockers.length > 0 ? (
                  <ul className="mt-3 space-y-1 text-xs font-medium">
                    {recheckData.blockers.map((b) => (
                      <li key={b} className="flex items-start gap-1.5">
                        <XCircleIcon className="mt-0.5 size-3.5 shrink-0" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}

                {recheckData.cautions.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-xs font-medium">
                    {recheckData.cautions.map((c) => (
                      <li key={c} className="flex items-start gap-1.5">
                        <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" />
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              {/* Individual check ledger */}
              <div className="grid gap-2 sm:grid-cols-2">
                {recheckData.findings.map((f) => (
                  <div key={f.check} className="rounded-lg border border-[#ECE8DE] bg-[#FAF9F5] px-3 py-2 text-xs">
                    <div className="flex items-center justify-between font-semibold text-slate-900">
                      <span className="uppercase">{f.check.replace(/_/g, ' ')}</span>
                      <span
                        className={
                          f.status === 'ok'
                            ? 'text-[#0B4F4A]'
                            : f.status === 'caution'
                              ? 'text-amber-800'
                              : 'text-red-700'
                        }
                      >
                        {f.status.toUpperCase()}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-600">{f.detail}</p>
                  </div>
                ))}
              </div>

              {recheckData.suppress_redirection ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-950">
                  <p className="font-semibold">
                    Shared TN e-Sevai portal outage detected — alternative centres are NOT recommended right now.
                  </p>
                  <p className="mt-1">
                    Travelling to another centre will still hit the same portal outage. Wait until portal status recovers.
                  </p>
                </div>
              ) : recheckData.alternatives.length > 0 ? (
                <div className="rounded-xl border border-[#DFDBD0] bg-[#F6F4EE] p-4">
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                    Confirmed open, in-jurisdiction alternatives
                  </h2>
                  <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                    {recheckData.alternatives.map((alt) => (
                      <div key={alt.id} className="rounded-xl border border-[#DFDBD0] bg-white p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {locale === 'ta' ? alt.name_ta : alt.name_en}
                          </span>
                          <span className="rounded-full bg-[#E6F4F1] px-2 py-0.5 font-semibold text-[#0B4F4A]">
                            {alt.age_minutes}m ago
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600">
                          {alt.distance_km} km · Wait ~{alt.queue.appointment_wait_minutes} min · {alt.status_source}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setCentreId(alt.id)
                            setSelectedCentreId(alt.id)
                            if (activeAppointmentId) {
                              updateApptMutation.mutate({ id: activeAppointmentId, centre_id: alt.id })
                            }
                          }}
                          className="mt-2.5 rounded-lg bg-[#0B4F4A] px-3 py-1.5 font-semibold text-white hover:bg-[#09443F]"
                        >
                          {activeAppointmentId ? 'Reschedule here' : 'Switch to this centre'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </section>
      </div>

      {/* Visits, Enquiries & Follow-up Tracker */}
      <section className="civic-surface rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECE8DE] pb-4">
          <h2 className="font-display text-lg font-bold text-slate-900">{t('recheck.visitsHeading')}</h2>
          <a
            href="https://tnedistrict.tn.gov.in/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B4F4A] hover:underline"
          >
            Official TN e-District tracker <ExternalLinkIcon className="size-3.5" />
          </a>
        </div>

        {!sessionToken ? (
          <p className="mt-4 text-xs text-slate-600">
            Reserve a slot or send an advance enquiry on the Centres page to track your anonymous visit reference (<code className="font-mono font-semibold text-slate-800">CS-2026-...</code>) and operator replies here.
          </p>
        ) : (
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Appointments &amp; Follow-up Progress
              </h3>
              <div className="mt-3 space-y-3">
                {(appointmentsQuery.data?.appointments ?? []).length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#DFDBD0] p-4 text-xs text-slate-500">
                    No appointments booked yet in this anonymous session.
                  </p>
                ) : (
                  appointmentsQuery.data?.appointments.map((appt) => {
                    const stageIndex = STAGES.findIndex((s) => s.value === appt.application_stage)
                    return (
                      <div key={appt.id} className="rounded-xl border border-[#DFDBD0] bg-[#FAF9F5] p-4 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-sm font-bold text-slate-900">{appt.reference_code}</span>
                          <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-slate-800 ring-1 ring-[#DFDBD0]">
                            {appt.status}
                          </span>
                        </div>
                        <p className="mt-1 font-medium text-slate-800">
                          {appt.centre_name_en} · {appt.certificate_type} ({appt.slot_hhmm} IST)
                        </p>
                        {appt.followup_note ? (
                          <p className="mt-0.5 text-slate-600">Note: {appt.followup_note}</p>
                        ) : null}

                        {/* Visual stage stepper */}
                        <div className="mt-3 grid grid-cols-5 gap-1">
                          {STAGES.map((st, idx) => (
                            <div key={st.value} className="text-center">
                              <div
                                className={
                                  'h-1.5 rounded-full ' +
                                  (idx <= stageIndex ? 'bg-[#0B4F4A]' : 'bg-[#DFDBD0]')
                                }
                              />
                              <span className="mt-1 block text-[10px] text-slate-600">{st.label}</span>
                            </div>
                          ))}
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <select
                            value={appt.application_stage}
                            onChange={(e) =>
                              updateApptMutation.mutate({
                                id: appt.id,
                                application_stage: e.target.value as AppointmentRecord['application_stage'],
                              })
                            }
                            className="rounded-lg border border-[#DFDBD0] bg-white px-2.5 py-1 text-xs"
                          >
                            {STAGES.map((st) => (
                              <option key={st.value} value={st.value}>
                                {st.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              setCentreId(appt.centre_id)
                              setCertType(appt.certificate_type)
                              setQueueMode(appt.queue_mode)
                              setPlannedHhmm(appt.slot_hhmm)
                              setActiveAppointmentId(appt.id)
                            }}
                            className="rounded-lg border border-[#0B4F4A] bg-white px-3 py-1 font-semibold text-[#0B4F4A] hover:bg-[#E6F4F1]"
                          >
                            Load into Recheck
                          </button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Advance Enquiries &amp; Operator Replies
              </h3>
              <div className="mt-3 space-y-3">
                {(enquiriesQuery.data?.enquiries ?? []).length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#DFDBD0] p-4 text-xs text-slate-500">
                    No advance enquiries sent yet.
                  </p>
                ) : (
                  enquiriesQuery.data?.enquiries.map((enq) => (
                    <div key={enq.id} className="rounded-xl border border-[#DFDBD0] bg-[#FAF9F5] p-4 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{enq.centre_name_en}</span>
                        <span
                          className={
                            'rounded-full px-2.5 py-0.5 font-semibold ' +
                            (enq.status === 'replied'
                              ? 'bg-[#E6F4F1] text-[#0B4F4A]'
                              : 'bg-amber-100 text-amber-900')
                          }
                        >
                          {enq.status}
                        </span>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap text-slate-700">{enq.message_text}</p>
                      {enq.operator_reply ? (
                        <p className="mt-2 rounded-lg border border-[#BCE3DA] bg-[#E6F4F1] px-3 py-2 font-medium text-[#0B4F4A]">
                          Operator reply: {enq.operator_reply}
                        </p>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
