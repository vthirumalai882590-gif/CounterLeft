import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'

import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  ClockIcon,
  ExternalLinkIcon,
  MapPinIcon,
  MessageIcon,
  XCircleIcon,
} from '../components/Icons'
import { InteractiveMap } from '../components/InteractiveMap'
import { SimulatedChip } from '../components/SimulatedChip'
import { api, type CentreInfo } from '../lib/api'
import { useI18n } from '../lib/i18n/I18nProvider'
import { LOCALITY_PRESETS, useWorkspace } from '../lib/workspace'

function statusBadge(status: CentreInfo['operational_status']) {
  if (status === 'operational') return 'bg-[#E6F4F1] text-[#0B4F4A] border-[#BCE3DA]'
  if (status === 'unconfirmed') return 'bg-amber-100 text-amber-900 border-amber-200'
  return 'bg-red-100 text-red-900 border-red-200'
}

export function CentresPage() {
  const { locale, t } = useI18n()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const {
    certificateTypes,
    locality,
    setLocality,
    selectedCentreId,
    setSelectedCentreId,
    ensureSession,
    checklistStats,
  } = useWorkspace()

  const [queueMode, setQueueMode] = useState<'appointment' | 'walkin'>('appointment')
  const [actionTab, setActionTab] = useState<'book' | 'whatsapp' | 'feedback'>('book')

  const [slotHhmm, setSlotHhmm] = useState('10:30')
  const [bookingNote, setBookingNote] = useState('')
  const [bookingResult, setBookingResult] = useState<string | null>(null)

  const [waTopic, setWaTopic] = useState('Confirm operator availability and official ₹60 charge')
  const [waDeadline, setWaDeadline] = useState<'today' | 'this_week' | 'flexible'>('this_week')
  const [waDraft, setWaDraft] = useState<{ message: string; shareUrl: string } | null>(null)
  const [enquirySentMsg, setEnquirySentMsg] = useState<string | null>(null)

  const [reportType, setReportType] = useState<'status_confirm' | 'disruption' | 'overcharging' | 'unsuccessful_visit'>('overcharging')
  const [quotedFee, setQuotedFee] = useState('150')
  const [reportNotes, setReportNotes] = useState('')
  const [reportDone, setReportDone] = useState<string | null>(null)

  const recQuery = useQuery({
    queryKey: ['centres-recommend', certificateTypes, locality, queueMode],
    queryFn: () =>
      api.recommendCentres({
        certificate_types: certificateTypes,
        lat: locality.lat,
        lng: locality.lng,
        citizen_taluk: locality.taluk,
        queue_mode: queueMode,
      }),
    refetchInterval: 20_000,
  })

  const centres = recQuery.data?.centres ?? []
  const portal = recQuery.data?.portal
  const selectedCentre = centres.find((c) => c.id === selectedCentreId) ?? centres[0]

  useEffect(() => {
    if (selectedCentre && selectedCentre.id !== selectedCentreId) {
      setSelectedCentreId(selectedCentre.id)
    }
  }, [selectedCentre, selectedCentreId, setSelectedCentreId])

  const activeCert = certificateTypes[0] ?? 'income'

  const bookMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCentre) throw new Error('Select a centre')
      const token = await ensureSession()
      return api.createAppointment(
        {
          centre_id: selectedCentre.id,
          certificate_type: activeCert,
          queue_mode: queueMode,
          slot_hhmm: slotHhmm,
          travel_minutes: selectedCentre.estimated_travel_minutes,
          prep_buffer_minutes: 15,
          followup_note: bookingNote.trim() || undefined,
        },
        token,
      )
    },
    onSuccess: (data) => {
      setBookingResult(`Reserved ${data.reference_code} (${data.queue_mode}) at ${data.centre_name_en}.`)
      setBookingNote('')
      queryClient.invalidateQueries({ queryKey: ['centres-recommend'] })
    },
  })

  const prepareWaMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCentre) throw new Error('Select a centre')
      return api.prepareWhatsApp({
        centre_id: selectedCentre.id,
        certificate_type: activeCert,
        locale,
        ready_count: checklistStats.ready,
        total_count: checklistStats.total,
        deadline_window: waDeadline,
        visit_window: slotHhmm,
        question_topic: waTopic,
      })
    },
    onSuccess: (data) => {
      setWaDraft({ message: data.message_text, shareUrl: data.wa_me_share_url })
    },
  })

  const sendEnquiryMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCentre || !waDraft) throw new Error('Generate message first')
      const token = await ensureSession()
      return api.createEnquiry(
        {
          centre_id: selectedCentre.id,
          certificate_type: activeCert,
          ready_count: checklistStats.ready,
          total_count: checklistStats.total,
          deadline_window: waDeadline,
          message_text: waDraft.message,
        },
        token,
      )
    },
    onSuccess: (data) => {
      setEnquirySentMsg(`Advance enquiry #${data.id} sent to simulated operator inbox.`)
    },
  })

  const feedbackMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCentre) throw new Error('Select a centre')
      return api.submitFeedback({
        centre_id: selectedCentre.id,
        report_type: reportType,
        certificate_type: activeCert,
        quoted_fee_inr: reportType === 'overcharging' ? Number(quotedFee) || 0 : undefined,
        notes: reportNotes.trim() || undefined,
      })
    },
    onSuccess: () => {
      setReportDone('Report recorded with citizen_reported provenance.')
      setReportNotes('')
      queryClient.invalidateQueries({ queryKey: ['centres-recommend'] })
    },
  })

  return (
    <div className="space-y-6">
      {/* Shared portal status banner */}
      {portal ? (
        <div
          className={
            'flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-3.5 text-sm ' +
            (portal.status === 'outage'
              ? 'border-red-300 bg-red-50 text-red-950'
              : portal.status === 'degraded'
                ? 'border-amber-300 bg-amber-50 text-amber-950'
                : 'border-[#BCE3DA] bg-[#E6F4F1] text-[#0B4F4A]')
          }
        >
          <div className="flex items-center gap-2.5">
            {portal.status === 'operational' ? (
              <CheckCircleIcon className="size-5 text-[#0B4F4A]" />
            ) : (
              <AlertTriangleIcon className="size-5 text-red-700" />
            )}
            <div>
              <p className="font-semibold">
                {portal.portal_name}: {portal.status.toUpperCase()}
              </p>
              <p className="text-xs opacity-90">
                {locale === 'ta' ? portal.note_ta : portal.note_en} · Updated {portal.age_minutes} min ago ({portal.source_type})
              </p>
            </div>
          </div>
          <SimulatedChip />
        </div>
      ) : null}

      {/* Header & Controls */}
      <section className="civic-surface rounded-2xl p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 font-display text-xl font-bold text-slate-900 sm:text-2xl">
              <MapPinIcon className="size-5 text-[#0B4F4A]" />
              {t('centres.heading')}
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Ranked by live check-in freshness, taluk jurisdiction, hybrid queue wait, and official ₹60 fee transparency.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs font-semibold text-slate-700">
              {t('centres.locality')}
              <select
                value={locality.taluk}
                onChange={(e) => {
                  const found = LOCALITY_PRESETS.find((p) => p.taluk === e.target.value)
                  if (found) setLocality(found)
                }}
                className="mt-1 block rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] px-3 py-1.5 text-sm font-medium text-slate-900"
              >
                {LOCALITY_PRESETS.map((p) => (
                  <option key={p.taluk} value={p.taluk}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>

            <div>
              <span className="block text-xs font-semibold text-slate-700">
                {t('centres.queueMode')}
              </span>
              <div className="mt-1 inline-flex rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] p-0.5">
                {(['appointment', 'walkin'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setQueueMode(m)}
                    className={
                      'rounded-md px-3 py-1 text-xs font-semibold transition ' +
                      (queueMode === m ? 'bg-[#0B4F4A] text-white' : 'text-slate-700')
                    }
                  >
                    {m === 'appointment' ? t('centres.appointment') : t('centres.walkin')}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Split Map + Action Desk | Ranked Directory */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 space-y-5 lg:sticky lg:top-32 lg:col-span-6">
          <InteractiveMap
            centres={centres}
            citizenLat={locality.lat}
            citizenLng={locality.lng}
            citizenLabel={locality.label}
            selectedId={selectedCentre?.id ?? ''}
            onSelect={setSelectedCentreId}
          />

          {/* Tabbed Inspector Desk for Selected Centre */}
          {selectedCentre ? (
            <section className="civic-surface overflow-hidden rounded-2xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECE8DE] bg-[#FAF9F5] px-5 py-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{selectedCentre.name_en}</p>
                  <p className="text-xs text-slate-600">{selectedCentre.registration_code} · {selectedCentre.taluk} Taluk</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/recheck')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B4F4A] hover:underline"
                >
                  Before You Leave <ArrowRightIcon className="size-3.5" />
                </button>
              </div>

              <div className="flex border-b border-[#ECE8DE] bg-white px-3 pt-2 text-xs font-semibold">
                {(
                  [
                    ['book', t('centres.bookSlot')],
                    ['whatsapp', 'WhatsApp & Enquiry'],
                    ['feedback', 'Report Issue / Fee'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActionTab(key)}
                    className={
                      'border-b-2 px-3 py-2 transition ' +
                      (actionTab === key
                        ? 'border-[#0B4F4A] text-[#0B4F4A]'
                        : 'border-transparent text-slate-600 hover:text-slate-900')
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="p-5">
                {actionTab === 'book' ? (
                  <div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="text-xs font-medium text-slate-700">
                        Visit slot (IST)
                        <input
                          type="time"
                          value={slotHhmm}
                          onChange={(e) => setSlotHhmm(e.target.value)}
                          className="mt-1 block w-full rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] px-3 py-1.5 text-sm"
                        />
                      </label>
                      <label className="text-xs font-medium text-slate-700">
                        Personal note (no ID/phone numbers)
                        <input
                          type="text"
                          value={bookingNote}
                          onChange={(e) => setBookingNote(e.target.value)}
                          placeholder="e.g., bringing ration card + photo"
                          className="mt-1 block w-full rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] px-3 py-1.5 text-sm"
                        />
                      </label>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={bookMutation.isPending}
                        onClick={() => bookMutation.mutate()}
                        className="rounded-lg bg-[#0B4F4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#09443F] disabled:opacity-50"
                      >
                        {bookMutation.isPending ? 'Reserving...' : t('centres.bookSlot')}
                      </button>
                      {bookingResult ? (
                        <span className="text-xs font-medium text-[#0B4F4A]">{bookingResult}</span>
                      ) : null}
                      {bookMutation.isError ? (
                        <span className="text-xs text-red-700">{bookMutation.error.message}</span>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {actionTab === 'whatsapp' ? (
                  <div>
                    <p className="flex items-center gap-1.5 text-xs text-slate-600">
                      <MessageIcon className="size-3.5 text-[#0B4F4A]" />
                      Excludes Aadhaar, OTPs, passwords, and phone numbers. Never auto-sends.
                    </p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <label className="text-xs font-medium text-slate-700 sm:col-span-2">
                        Enquiry topic
                        <input
                          type="text"
                          value={waTopic}
                          onChange={(e) => setWaTopic(e.target.value)}
                          className="mt-1 block w-full rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] px-3 py-1.5 text-sm"
                        />
                      </label>
                      <label className="text-xs font-medium text-slate-700">
                        Deadline
                        <select
                          value={waDeadline}
                          onChange={(e) => setWaDeadline(e.target.value as typeof waDeadline)}
                          className="mt-1 block w-full rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] px-2.5 py-1.5 text-sm"
                        >
                          <option value="today">Today</option>
                          <option value="this_week">This week</option>
                          <option value="flexible">Flexible</option>
                        </select>
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => prepareWaMutation.mutate()}
                      className="mt-3 rounded-lg border border-[#0B4F4A] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B4F4A] hover:bg-[#E6F4F1]"
                    >
                      Build structured message
                    </button>
                    {waDraft ? (
                      <div className="mt-3 rounded-xl border border-[#DFDBD0] bg-[#F6F4EE] p-3 text-xs">
                        <pre className="whitespace-pre-wrap font-sans text-slate-800">{waDraft.message}</pre>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => navigator.clipboard?.writeText(waDraft.message)}
                            className="rounded-md border border-[#DFDBD0] bg-white px-2.5 py-1 font-medium text-slate-800"
                          >
                            Copy text
                          </button>
                          <a
                            href={waDraft.shareUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-[#DFDBD0] bg-white px-2.5 py-1 font-medium text-[#0B4F4A]"
                          >
                            Open WhatsApp <ExternalLinkIcon className="size-3" />
                          </a>
                          <button
                            type="button"
                            onClick={() => sendEnquiryMutation.mutate()}
                            className="rounded-md bg-[#0B4F4A] px-3 py-1 font-semibold text-white"
                          >
                            Send to operator inbox
                          </button>
                        </div>
                        {enquirySentMsg ? (
                          <p className="mt-2 font-medium text-[#0B4F4A]">{enquirySentMsg}</p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {actionTab === 'feedback' ? (
                  <div>
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={reportType}
                        onChange={(e) => setReportType(e.target.value as typeof reportType)}
                        className="rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] px-2.5 py-1.5 text-xs"
                      >
                        <option value="status_confirm">Confirm counter is open</option>
                        <option value="disruption">Report disruption / closed</option>
                        <option value="overcharging">Report fee above ₹60</option>
                        <option value="unsuccessful_visit">Report unsuccessful visit</option>
                      </select>
                      {reportType === 'overcharging' ? (
                        <input
                          type="number"
                          value={quotedFee}
                          onChange={(e) => setQuotedFee(e.target.value)}
                          placeholder="Quoted ₹"
                          className="w-24 rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] px-2.5 py-1.5 text-xs tabular-nums"
                        />
                      ) : null}
                      <input
                        type="text"
                        value={reportNotes}
                        onChange={(e) => setReportNotes(e.target.value)}
                        placeholder="Short observation (no IDs/phones)"
                        className="min-w-44 flex-1 rounded-lg border border-[#DFDBD0] bg-[#F6F4EE] px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => feedbackMutation.mutate()}
                        className="rounded-lg bg-[#0B4F4A] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Submit report
                      </button>
                    </div>
                    {reportDone ? <p className="mt-2 text-xs font-medium text-[#0B4F4A]">{reportDone}</p> : null}
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>

        {/* Ranked Directory */}
        <div className="min-w-0 space-y-3 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              {t('centres.listHeading')} ({centres.length})
            </h2>
            <span className="text-xs text-slate-600">Sorted by readiness &amp; distance</span>
          </div>

          {recQuery.isPending ? (
            <div className="space-y-3">
              <div className="h-36 animate-pulse rounded-2xl bg-[#ECE8DE]" />
              <div className="h-36 animate-pulse rounded-2xl bg-[#ECE8DE]" />
            </div>
          ) : null}

          {centres.map((centre) => {
            const isSelected = centre.id === selectedCentre?.id
            const wait =
              queueMode === 'walkin'
                ? centre.queue.walkin_wait_minutes
                : centre.queue.appointment_wait_minutes
            const quoted = centre.centre_fees_inr[activeCert] ?? 60
            const official = centre.official_fees_inr[activeCert] ?? 60

            return (
              <article
                key={centre.id}
                onClick={() => setSelectedCentreId(centre.id)}
                className={
                  'civic-surface cursor-pointer rounded-2xl p-4 transition ' +
                  (isSelected
                    ? 'border-[#0B4F4A] ring-2 ring-[#0B4F4A]/15'
                    : 'hover:border-stone-400')
                }
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {locale === 'ta' ? centre.name_ta : centre.name_en}
                      </h3>
                      <SimulatedChip />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {locale === 'ta' ? centre.address_ta : centre.address_en}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${statusBadge(
                      centre.operational_status,
                    )}`}
                  >
                    {centre.operational_status}
                  </span>
                </div>

                {/* Provenance row */}
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-[#F6F4EE] px-3 py-1.5 text-xs text-slate-700">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <ClockIcon className="size-3.5 text-slate-500" />
                    {centre.age_minutes} min ago
                  </span>
                  <span>
                    Source: <strong>{centre.status_source}</strong>
                  </span>
                  <span className="tabular-nums">
                    {centre.distance_km} km (~{centre.estimated_travel_minutes} min)
                  </span>
                  <span>
                    {centre.operating_hours.open}–{centre.operating_hours.close}
                  </span>
                </div>

                {/* Metrics */}
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <div className="rounded-lg bg-[#FAF9F5] px-2.5 py-2">
                    <span className="block text-[11px] text-slate-500">Est. wait</span>
                    <span className="tabular-nums font-semibold text-slate-900">~{wait} min</span>
                  </div>
                  <div className="rounded-lg bg-[#FAF9F5] px-2.5 py-2">
                    <span className="block text-[11px] text-slate-500">Queue split</span>
                    <span className="tabular-nums font-semibold text-slate-900">
                      {centre.queue.appointment_capacity_pct}% / {centre.queue.walkin_capacity_pct}%
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#FAF9F5] px-2.5 py-2">
                    <span className="block text-[11px] text-slate-500">Fee vs Official</span>
                    <span
                      className={
                        'tabular-nums font-semibold ' +
                        (quoted > official ? 'text-red-700' : 'text-[#0B4F4A]')
                      }
                    >
                      ₹{quoted} (₹{official})
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#FAF9F5] px-2.5 py-2">
                    <span className="block text-[11px] text-slate-500">Govt SLA</span>
                    <span className="font-semibold text-slate-900">
                      {centre.govt_processing_days[activeCert] ?? '7-15 days'}
                    </span>
                  </div>
                </div>

                {/* Hybrid queue allocation bar & equipment signals */}
                <div className="mt-3 space-y-2 rounded-lg bg-[#FAF9F5] p-2.5 text-xs">
                  <div className="flex items-center justify-between text-[11px] text-slate-600">
                    <span>Hybrid Queue Capacity</span>
                    <span className="tabular-nums font-medium text-slate-800">
                      {centre.queue.appointment_capacity_pct}% Appt ({centre.queue.appointment_count}) · {centre.queue.walkin_capacity_pct}% Walk-in ({centre.queue.walkin_count})
                    </span>
                  </div>
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#E2DDD2]">
                    <div
                      className="bg-[#0A4A44]"
                      style={{ width: `${centre.queue.appointment_capacity_pct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
                    {(
                      [
                        ['Operator', centre.equipment.operator_available],
                        ['Biometric', centre.equipment.biometric_ready],
                        ['Printer', centre.equipment.printer_ready],
                        ['Internet', centre.equipment.connectivity_ok],
                      ] as const
                    ).map(([label, ok]) => (
                      <span
                        key={label}
                        className={
                          'rounded-md px-2 py-0.5 font-medium ' +
                          (ok
                            ? 'bg-white text-slate-700 ring-1 ring-[#E2DDD2]'
                            : 'bg-red-50 text-red-800 ring-1 ring-red-200')
                        }
                      >
                        {label}: {ok ? 'OK' : 'Issue'}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Reasons & blockers */}
                <div className="mt-3 space-y-1 text-xs">
                  {centre.reasons?.map((r) => (
                    <p key={r} className="flex items-center gap-1.5 text-[#0B4F4A]">
                      <CheckCircleIcon className="size-3.5 shrink-0" />
                      {r}
                    </p>
                  ))}
                  {centre.blockers?.map((b) => (
                    <p key={b} className="flex items-center gap-1.5 text-red-800">
                      <XCircleIcon className="size-3.5 shrink-0" />
                      {b}
                    </p>
                  ))}
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </div>
  )
}
