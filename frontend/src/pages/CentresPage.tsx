import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'

import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ClockIcon,
  ExternalLinkIcon,
  FilterIcon,
  FingerprintIcon,
  ListIcon,
  MapPinIcon,
  MessageIcon,
  PrinterIcon,
  ShieldCheckIcon,
  UsersIcon,
  WifiIcon,
  XCircleIcon,
  XIcon,
} from '../components/Icons'
import { InteractiveMap } from '../components/InteractiveMap'
import { SimulatedChip } from '../components/SimulatedChip'
import { api, type CentreInfo } from '../lib/api'
import { humanStatusSource } from '../lib/humanize'
import { useI18n } from '../lib/i18n/I18nProvider'
import { getDisplayStatus } from '../lib/readiness'
import { useToast } from '../lib/toast'
import { LOCALITY_PRESETS, useWorkspace } from '../lib/workspace'

function statusDisplayMeta(centre: CentreInfo) {
  const kind = getDisplayStatus(centre)
  if (kind === 'confirmed') {
    return {
      kind,
      label: 'Confirmed Open',
      badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-900',
      Icon: CheckCircleIcon,
    }
  }
  if (kind === 'outdated') {
    return {
      kind,
      label: 'Outdated Status',
      badgeClass: 'border-amber-300 bg-amber-50 text-amber-950',
      Icon: ClockIcon,
    }
  }
  if (kind === 'unconfirmed') {
    return {
      kind,
      label: 'Unconfirmed',
      badgeClass: 'border-amber-200 bg-amber-50 text-amber-900',
      Icon: AlertTriangleIcon,
    }
  }
  return {
    kind,
    label: 'Unavailable',
    badgeClass: 'border-red-200 bg-red-50 text-red-900',
    Icon: XCircleIcon,
  }
}

export function CentresPage() {
  const { locale, t } = useI18n()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { notify } = useToast()
  const {
    certificateTypes,
    locality,
    setLocality,
    selectedCentreId,
    setSelectedCentreId,
    queueMode,
    setQueueMode,
    plannedVisitHhmm,
    setPlannedVisitHhmm,
    ensureSession,
    checklistStats,
  } = useWorkspace()

  const activeCert = certificateTypes[0] ?? 'income'

  // Filters & view controls
  const [mobileView, setMobileView] = useState<'list' | 'map'>('list')
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false)
  const [maxDistanceKm, setMaxDistanceKm] = useState<'all' | '2' | '5' | '10'>('all')
  const [maxWaitMin, setMaxWaitMin] = useState<'all' | '15' | '30'>('all')
  const [openOnly, setOpenOnly] = useState(false)
  const [eligibleOnly, setEligibleOnly] = useState(false)
  const [officialFeeOnly, setOfficialFeeOnly] = useState(false)
  const [sortBy, setSortBy] = useState<'recommended' | 'distance' | 'wait'>('recommended')
  const [expandedDetails, setExpandedDetails] = useState<Record<string, boolean>>({})
  const [hoveredCentreId, setHoveredCentreId] = useState<string | null>(null)

  // Selected action desk state
  const [actionTab, setActionTab] = useState<'book' | 'whatsapp' | 'feedback'>('book')
  const [bookingNote, setBookingNote] = useState('')
  const [bookingResult, setBookingResult] = useState<string | null>(null)
  const [waTopic, setWaTopic] = useState('Confirm operator availability and official ₹60 charge')
  const [waDeadline, setWaDeadline] = useState<'today' | 'this_week' | 'flexible'>('this_week')
  const [waDraft, setWaDraft] = useState<{ message: string; shareUrl: string } | null>(null)
  const [enquirySentMsg, setEnquirySentMsg] = useState<string | null>(null)
  const [reportType, setReportType] = useState<
    'status_confirm' | 'disruption' | 'overcharging' | 'unsuccessful_visit'
  >('overcharging')
  const [quotedFee, setQuotedFee] = useState('150')
  const [reportNotes, setReportNotes] = useState('')
  const [reportError, setReportError] = useState<string | null>(null)
  const [reportDone, setReportDone] = useState<string | null>(null)

  // Card DOM refs to synchronize map pin clicks with list scroll
  const cardRefs = useRef<Record<string, HTMLElement | null>>({})
  const dragStartY = useRef<number | null>(null)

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

  const rawCentres = recQuery.data?.centres ?? []
  const portal = recQuery.data?.portal

  const filteredCentres = useMemo(() => {
    const out = rawCentres.filter((c) => {
      if (maxDistanceKm !== 'all' && c.distance_km > Number(maxDistanceKm)) return false
      const wait =
        queueMode === 'walkin' ? c.queue.walkin_wait_minutes : c.queue.appointment_wait_minutes
      if (maxWaitMin !== 'all' && wait > Number(maxWaitMin)) return false
      if (openOnly && c.operational_status !== 'operational') return false
      if (eligibleOnly) {
        if (!c.in_jurisdiction) return false
        if (!certificateTypes.every((svc) => c.supported_services.includes(svc))) return false
      }
      if (officialFeeOnly && c.overcharge_flagged) return false
      return true
    })

    if (sortBy === 'distance') {
      return [...out].sort((a, b) => a.distance_km - b.distance_km)
    }
    if (sortBy === 'wait') {
      return [...out].sort((a, b) => {
        const wa =
          queueMode === 'walkin' ? a.queue.walkin_wait_minutes : a.queue.appointment_wait_minutes
        const wb =
          queueMode === 'walkin' ? b.queue.walkin_wait_minutes : b.queue.appointment_wait_minutes
        return wa - wb
      })
    }
    return out
  }, [
    certificateTypes,
    eligibleOnly,
    maxDistanceKm,
    maxWaitMin,
    officialFeeOnly,
    openOnly,
    queueMode,
    rawCentres,
    sortBy,
  ])

  const selectedCentre =
    filteredCentres.find((c) => c.id === selectedCentreId) ??
    rawCentres.find((c) => c.id === selectedCentreId) ??
    filteredCentres[0] ??
    rawCentres[0]

  useEffect(() => {
    if (selectedCentre && selectedCentre.id !== selectedCentreId) {
      setSelectedCentreId(selectedCentre.id)
    }
  }, [selectedCentre, selectedCentreId, setSelectedCentreId])

  function handleSelectFromMap(id: string) {
    setSelectedCentreId(id)
    const card = cardRefs.current[id]
    if (card && typeof card.scrollIntoView === 'function') {
      card.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileSheetOpen(true)
    }
  }

  function resetFilters() {
    setMaxDistanceKm('all')
    setMaxWaitMin('all')
    setOpenOnly(false)
    setEligibleOnly(false)
    setOfficialFeeOnly(false)
    setSortBy('recommended')
  }

  const bookMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCentre) throw new Error('Select a centre')
      const token = await ensureSession()
      return api.createAppointment(
        {
          centre_id: selectedCentre.id,
          certificate_type: activeCert,
          queue_mode: queueMode,
          slot_hhmm: plannedVisitHhmm,
          travel_minutes: selectedCentre.estimated_travel_minutes,
          prep_buffer_minutes: 15,
          followup_note: bookingNote.trim() || undefined,
        },
        token,
      )
    },
    onSuccess: (data) => {
      const msg = `Reserved ${data.reference_code} (${data.queue_mode}) at ${data.centre_name_en}.`
      setBookingResult(msg)
      setBookingNote('')
      notify(`Slot reserved: ${data.reference_code}`)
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
        visit_window: plannedVisitHhmm,
        question_topic: waTopic,
      })
    },
    onSuccess: (data) => {
      setWaDraft({ message: data.message_text, shareUrl: data.wa_me_share_url })
    },
  })

  const sendEnquiryMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCentre || !waDraft) throw new Error('Build message preview first')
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
      setEnquirySentMsg(`Advance enquiry #${data.id} sent to operator inbox.`)
      notify('Advance enquiry sent to simulated operator inbox')
    },
  })

  const feedbackMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCentre) throw new Error('Select a centre')
      const feeNum = Number(quotedFee)
      if (reportType === 'overcharging' && (!Number.isFinite(feeNum) || feeNum <= 60)) {
        throw new Error('Enter a quoted fee above ₹60 to report overcharging.')
      }
      return api.submitFeedback({
        centre_id: selectedCentre.id,
        report_type: reportType,
        certificate_type: activeCert,
        quoted_fee_inr: reportType === 'overcharging' ? feeNum : undefined,
        notes: reportNotes.trim() || undefined,
      })
    },
    onSuccess: () => {
      setReportError(null)
      setReportDone('Report recorded transparently with citizen report tag.')
      setReportNotes('')
      notify('Centre report recorded')
      queryClient.invalidateQueries({ queryKey: ['centres-recommend'] })
    },
    onError: (err) => {
      setReportError(err.message)
    },
  })

  function renderActionPanel(centre: CentreInfo) {
    return (
      <section className="civic-surface overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900 sm:text-base">
              {locale === 'ta' ? centre.name_ta : centre.name_en}
            </p>
            <p className="text-xs text-slate-600">
              {centre.taluk} Taluk · Official ₹{centre.official_fees_inr[activeCert] ?? 60}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setMobileSheetOpen(false)
              navigate('/recheck')
            }}
            className="touch-btn inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 sm:text-sm"
          >
            <span>Before You Leave</span>
            <ArrowRightIcon className="size-4" />
          </button>
        </div>

        <div role="tablist" aria-label="Centre actions" className="flex border-b border-slate-200 bg-white px-2 pt-2 text-xs font-bold sm:text-sm">
          {(
            [
              ['book', t('centres.bookSlot')],
              ['whatsapp', 'WhatsApp / Ask'],
              ['feedback', 'Report Issue'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={actionTab === key}
              onClick={() => setActionTab(key)}
              className={
                'min-h-11 border-b-2 px-3 py-2 transition ' +
                (actionTab === key
                  ? 'border-emerald-700 text-emerald-800'
                  : 'border-transparent text-slate-600 hover:text-slate-900')
              }
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-4 sm:p-5">
          {actionTab === 'book' ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-700 sm:text-sm">
                  Preferred arrival (IST)
                  <input
                    type="time"
                    value={plannedVisitHhmm}
                    onChange={(e) => setPlannedVisitHhmm(e.target.value)}
                    className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700 sm:text-sm">
                  Note (no ID / phone numbers)
                  <input
                    type="text"
                    value={bookingNote}
                    onChange={(e) => setBookingNote(e.target.value)}
                    placeholder="e.g., ration card + photo ready"
                    className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={bookMutation.isPending}
                  onClick={() => bookMutation.mutate()}
                  className="touch-btn rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {bookMutation.isPending ? 'Reserving...' : t('centres.bookSlot')}
                </button>
                {bookingResult ? (
                  <span className="text-xs font-semibold text-emerald-800 sm:text-sm">
                    {bookingResult}
                  </span>
                ) : null}
                {bookMutation.isError ? (
                  <span role="alert" className="text-xs font-semibold text-red-700">
                    {bookMutation.error.message}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          {actionTab === 'whatsapp' ? (
            <div className="space-y-3">
              <p className="flex items-center gap-1.5 text-xs text-slate-600 sm:text-sm">
                <MessageIcon className="size-4 shrink-0 text-emerald-700" />
                <span>PII-safe template: excludes Aadhaar, OTPs, and phone numbers. Never auto-sends.</span>
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
                  Enquiry topic
                  <input
                    type="text"
                    value={waTopic}
                    onChange={(e) => setWaTopic(e.target.value)}
                    className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Urgency
                  <select
                    value={waDeadline}
                    onChange={(e) => setWaDeadline(e.target.value as typeof waDeadline)}
                    className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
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
                className="touch-btn rounded-xl border border-emerald-700 bg-white px-4 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50 sm:text-sm"
              >
                Preview structured message
              </button>

              {waDraft ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs sm:text-sm">
                  <pre className="whitespace-pre-wrap font-sans text-slate-800">{waDraft.message}</pre>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(waDraft.message)
                        notify('WhatsApp message copied')
                      }}
                      className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800"
                    >
                      Copy text
                    </button>
                    <a
                      href={waDraft.shareUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-emerald-800"
                    >
                      Open WhatsApp <ExternalLinkIcon className="size-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => sendEnquiryMutation.mutate()}
                      className="min-h-10 rounded-lg bg-emerald-700 px-3.5 py-1.5 font-bold text-white"
                    >
                      Send to operator inbox
                    </button>
                  </div>
                  {enquirySentMsg ? (
                    <p className="mt-2 font-semibold text-emerald-800">{enquirySentMsg}</p>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {actionTab === 'feedback' ? (
            <div className="space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <select
                  value={reportType}
                  onChange={(e) => {
                    setReportType(e.target.value as typeof reportType)
                    setReportError(null)
                  }}
                  aria-label="Issue type"
                  className="min-h-11 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium"
                >
                  <option value="status_confirm">Confirm counter is open</option>
                  <option value="disruption">Report disruption / closed</option>
                  <option value="overcharging">Report fee above ₹60</option>
                  <option value="unsuccessful_visit">Report unsuccessful visit</option>
                </select>
                {reportType === 'overcharging' ? (
                  <input
                    type="number"
                    min={61}
                    value={quotedFee}
                    onChange={(e) => {
                      setQuotedFee(e.target.value)
                      setReportError(null)
                    }}
                    placeholder="Quoted ₹"
                    aria-label="Quoted fee in rupees"
                    className="min-h-11 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm tabular-nums"
                  />
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={reportNotes}
                  onChange={(e) => setReportNotes(e.target.value)}
                  placeholder="Short note (no IDs/phones)"
                  className="min-h-11 min-w-44 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => feedbackMutation.mutate()}
                  className="touch-btn rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white"
                >
                  Submit report
                </button>
              </div>
              {reportError ? (
                <p role="alert" className="text-xs font-semibold text-red-700">
                  {reportError}
                </p>
              ) : null}
              {reportDone ? <p className="text-xs font-semibold text-emerald-800">{reportDone}</p> : null}
            </div>
          ) : null}
        </div>
      </section>
    )
  }

  return (
    <div className="space-y-5 panel-enter">
      {/* Compact Shared Portal Alert — Prominent ONLY when Degraded / Outage */}
      {portal && portal.status !== 'operational' ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-300 bg-red-50 px-5 py-4 text-sm text-red-950"
        >
          <div className="flex items-start gap-3">
            <AlertTriangleIcon className="mt-0.5 size-5 shrink-0 text-red-700" />
            <div>
              <p className="font-bold">
                Shared TN e-Sevai Portal {portal.status === 'outage' ? 'Outage' : 'Slowdown'}
              </p>
              <p className="mt-0.5 text-xs sm:text-sm">
                {locale === 'ta' ? portal.note_ta : portal.note_en} · Updated {portal.age_minutes} min ago
              </p>
            </div>
          </div>
          <SimulatedChip compact />
        </div>
      ) : null}

      {/* Page Heading + Locality + Queue Mode + Filter Toolbar */}
      <section className="civic-surface rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
                {t('centres.heading')}
              </h1>
              <SimulatedChip compact />
            </div>
            <p className="mt-1 text-sm text-slate-600">
              In-jurisdiction centres covering <strong className="text-slate-900">{locality.taluk}</strong> rank first when open and hardware ready.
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
                className="mt-1 block min-h-11 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900"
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
              <div className="mt-1 inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
                {(['appointment', 'walkin'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setQueueMode(m)}
                    className={
                      'min-h-9 rounded-lg px-3 py-1 text-xs font-bold transition sm:text-sm ' +
                      (queueMode === m ? 'bg-emerald-700 text-white shadow-2xs' : 'text-slate-700')
                    }
                  >
                    {m === 'appointment' ? t('centres.appointment') : t('centres.walkin')}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Filter Row */}
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs sm:text-sm">
          <span className="inline-flex items-center gap-1 font-bold text-slate-700">
            <FilterIcon className="size-3.5 text-emerald-700" />
            Filters:
          </span>

          <select
            value={maxDistanceKm}
            onChange={(e) => setMaxDistanceKm(e.target.value as typeof maxDistanceKm)}
            aria-label="Filter by distance"
            className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-800"
          >
            <option value="all">Any distance</option>
            <option value="2">Within 2 km</option>
            <option value="5">Within 5 km</option>
            <option value="10">Within 10 km</option>
          </select>

          <select
            value={maxWaitMin}
            onChange={(e) => setMaxWaitMin(e.target.value as typeof maxWaitMin)}
            aria-label="Filter by wait time"
            className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-800"
          >
            <option value="all">Any wait time</option>
            <option value="15">Wait under 15 min</option>
            <option value="30">Wait under 30 min</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort centres"
            className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-800"
          >
            <option value="recommended">Sort: Recommended</option>
            <option value="distance">Sort: Nearest</option>
            <option value="wait">Sort: Shortest wait</option>
          </select>

          <button
            type="button"
            onClick={() => setOpenOnly((v) => !v)}
            aria-pressed={openOnly}
            className={
              'min-h-10 rounded-xl border px-3 py-1.5 font-semibold transition ' +
              (openOnly
                ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50')
            }
          >
            Open Only
          </button>

          <button
            type="button"
            onClick={() => setEligibleOnly((v) => !v)}
            aria-pressed={eligibleOnly}
            className={
              'min-h-10 rounded-xl border px-3 py-1.5 font-semibold transition ' +
              (eligibleOnly
                ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50')
            }
          >
            In-Jurisdiction Only
          </button>

          <button
            type="button"
            onClick={() => setOfficialFeeOnly((v) => !v)}
            aria-pressed={officialFeeOnly}
            className={
              'min-h-10 rounded-xl border px-3 py-1.5 font-semibold transition ' +
              (officialFeeOnly
                ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50')
            }
          >
            Official ₹60 Fee Only
          </button>
        </div>
      </section>

      {/* Mobile Map / List Switcher */}
      <div className="flex items-center justify-between gap-2 lg:hidden">
        <span className="text-sm font-semibold text-slate-700">
          Showing {filteredCentres.length} centres
        </span>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setMobileView('list')}
            aria-pressed={mobileView === 'list'}
            className={
              'inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-bold ' +
              (mobileView === 'list' ? 'bg-emerald-700 text-white' : 'text-slate-700')
            }
          >
            <ListIcon className="size-4" />
            <span>List</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileView('map')}
            aria-pressed={mobileView === 'map'}
            className={
              'inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-bold ' +
              (mobileView === 'map' ? 'bg-emerald-700 text-white' : 'text-slate-700')
            }
          >
            <MapPinIcon className="size-4" />
            <span>Map</span>
          </button>
        </div>
      </div>

      {/* Responsive Split-Screen: Sticky Left Map + Action Panel | Scrollable Right Cards */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Sticky Map + Desktop Inspector */}
        <div
          className={
            'min-w-0 space-y-4 lg:sticky lg:top-20 lg:col-span-6 ' +
            (mobileView === 'map' ? 'block' : 'hidden lg:block')
          }
        >
          <InteractiveMap
            centres={rawCentres}
            citizenLat={locality.lat}
            citizenLng={locality.lng}
            citizenLabel={locality.label}
            selectedId={selectedCentre?.id ?? ''}
            highlightedId={hoveredCentreId}
            onSelect={handleSelectFromMap}
          />

          <div className="hidden lg:block">
            {selectedCentre ? renderActionPanel(selectedCentre) : null}
          </div>
        </div>

        {/* Right: Independently Scrollable Centre Listings */}
        <div
          className={
            'min-w-0 space-y-3.5 lg:col-span-6 lg:max-h-[calc(100vh-10.5rem)] lg:overflow-y-auto lg:pr-1 ' +
            (mobileView === 'list' ? 'block' : 'hidden lg:block')
          }
        >
          <div className="flex items-center justify-between px-1">
            <h2 className="text-base font-bold text-slate-900">
              {t('centres.listHeading')} ({filteredCentres.length})
            </h2>
            {portal?.status === 'operational' ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                <span className="size-2 rounded-full bg-emerald-600" />
                Portal operating normally
              </span>
            ) : null}
          </div>

          {recQuery.isPending ? (
            <div className="space-y-3" aria-busy="true">
              <div className="h-44 animate-pulse rounded-2xl bg-slate-200" />
              <div className="h-44 animate-pulse rounded-2xl bg-slate-200" />
            </div>
          ) : null}

          {!recQuery.isPending && filteredCentres.length === 0 ? (
            <div className="civic-surface rounded-2xl p-6 text-center">
              <p className="text-base font-bold text-slate-900">No centres match all selected filters</p>
              <p className="mt-1 text-sm text-slate-600">
                Try relaxing the distance, fee, or wait-time filter to view nearby participating centres.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="touch-btn mt-4 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white"
              >
                Reset all filters
              </button>
            </div>
          ) : null}

          {filteredCentres.map((centre) => {
            const isSelected = centre.id === selectedCentre?.id
            const wait =
              queueMode === 'walkin'
                ? centre.queue.walkin_wait_minutes
                : centre.queue.appointment_wait_minutes
            const quoted = centre.centre_fees_inr[activeCert] ?? 60
            const official = centre.official_fees_inr[activeCert] ?? 60
            const st = statusDisplayMeta(centre)
            const StIcon = st.Icon
            const isExpanded = Boolean(expandedDetails[centre.id])

            return (
              <article
                key={centre.id}
                ref={(el) => {
                  cardRefs.current[centre.id] = el
                }}
                onMouseEnter={() => setHoveredCentreId(centre.id)}
                onMouseLeave={() => setHoveredCentreId(null)}
                className={
                  'civic-surface rounded-2xl p-4 transition-all sm:p-5 ' +
                  (isSelected
                    ? 'border-emerald-700 ring-2 ring-emerald-700/15'
                    : 'hover:border-slate-300')
                }
              >
                {/* Essential Header */}
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900 sm:text-lg">
                        {locale === 'ta' ? centre.name_ta : centre.name_en}
                      </h3>
                      {centre.recommended ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-xs font-bold text-white">
                          <ShieldCheckIcon className="size-3.5" /> Recommended
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                      {locale === 'ta' ? centre.address_ta : centre.address_en}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold ${st.badgeClass}`}
                  >
                    <StIcon className="size-3.5 shrink-0" />
                    <span>{st.label}</span>
                  </span>
                </div>

                {/* Mandatory Jurisdiction Warning OR Recommended Explanation */}
                {!centre.in_jurisdiction ? (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-900 sm:text-sm">
                    <XCircleIcon className="size-4 shrink-0 text-red-700" />
                    <span>
                      Outside {locality.taluk} jurisdiction — serves {centre.jurisdiction_taluks.join(', ')} only. Excluded from recommendations.
                    </span>
                  </div>
                ) : centre.recommended && centre.recommendation_summary ? (
                  <p className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-950 sm:text-sm">
                    {centre.recommendation_summary}
                  </p>
                ) : centre.blockers && centre.blockers.length > 0 ? (
                  <p className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950 sm:text-sm">
                    {centre.blockers[0]}
                  </p>
                ) : null}

                {/* 4 Scannable Core Metrics */}
                <div className="mt-3.5 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4 sm:text-sm">
                  <div className="rounded-xl bg-slate-50 px-3 py-2">
                    <span className="block text-[11px] font-medium text-slate-500">Distance &amp; Travel</span>
                    <span className="tabular-nums font-bold text-slate-900">
                      {centre.distance_km} km (~{centre.estimated_travel_minutes}m)
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-50 px-3 py-2">
                    <span className="block text-[11px] font-medium text-slate-500">Est. Wait</span>
                    <span className="tabular-nums font-bold text-slate-900">~{wait} min</span>
                  </div>
                  <div className="rounded-xl bg-slate-50 px-3 py-2">
                    <span className="block text-[11px] font-medium text-slate-500">Fee Charged</span>
                    <span
                      className={
                        'tabular-nums font-bold ' +
                        (quoted > official ? 'text-red-700' : 'text-emerald-800')
                      }
                    >
                      ₹{quoted} {quoted > official ? `(Official ₹${official})` : '✓ Official'}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-50 px-3 py-2">
                    <span className="block text-[11px] font-medium text-slate-500">Last Updated</span>
                    <span className="tabular-nums font-bold text-slate-900">
                      {centre.age_minutes}m ago
                    </span>
                    <span className="block truncate text-[11px] text-slate-500">
                      {humanStatusSource(centre.status_source, locale)}
                    </span>
                  </div>
                </div>

                {/* Primary Actions */}
                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCentreId(centre.id)
                      navigate('/recheck')
                    }}
                    className="touch-btn inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
                  >
                    <span>Select &amp; Check Departure</span>
                    <ArrowRightIcon className="size-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCentreId(centre.id)
                      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                        setMobileSheetOpen(true)
                      }
                    }}
                    className="touch-btn rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    {isSelected ? 'Selected · Actions' : 'Book / Message'}
                  </button>
                </div>

                {/* Expandable Equipment, Queue Distribution, Hours & Verification Details */}
                <div className="mt-3 border-t border-slate-100 pt-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedDetails((prev) => ({ ...prev, [centre.id]: !isExpanded }))
                    }
                    aria-expanded={isExpanded}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline sm:text-sm"
                  >
                    <ChevronDownIcon
                      className={`size-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                    />
                    <span>
                      {isExpanded
                        ? 'Hide equipment, queue & hours'
                        : 'View hours, equipment, queue split & verification details'}
                    </span>
                  </button>

                  {isExpanded ? (
                    <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 sm:text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <strong>Open Hours:</strong> {centre.operating_hours.open}–{centre.operating_hours.close}{' '}
                          (Lunch {centre.operating_hours.lunch_start}–{centre.operating_hours.lunch_end})
                        </span>
                        <span>
                          <strong>Govt Processing:</strong> {centre.govt_processing_days[activeCert] ?? '7–15 days'}
                        </span>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span>Hybrid Queue Capacity</span>
                          <span className="tabular-nums">
                            {centre.queue.appointment_capacity_pct}% Appt ({centre.queue.appointment_count}) ·{' '}
                            {centre.queue.walkin_capacity_pct}% Walk-in ({centre.queue.walkin_count})
                          </span>
                        </div>
                        <div className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="bg-emerald-700"
                            style={{ width: `${centre.queue.appointment_capacity_pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            ['Operator', centre.equipment.operator_available, UsersIcon],
                            ['Biometric', centre.equipment.biometric_ready, FingerprintIcon],
                            ['Printer', centre.equipment.printer_ready, PrinterIcon],
                            ['Internet', centre.equipment.connectivity_ok, WifiIcon],
                          ] as const
                        ).map(([label, ok, EqIcon]) => (
                          <span
                            key={label}
                            className={
                              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ' +
                              (ok
                                ? 'border-emerald-200 bg-white text-emerald-900'
                                : 'border-red-200 bg-red-50 text-red-800')
                            }
                          >
                            <EqIcon className="size-3.5" />
                            <span>
                              {label}: {ok ? 'Ready' : 'Issue'}
                            </span>
                          </span>
                        ))}
                      </div>

                      <p className="text-xs text-slate-600">
                        <strong>Centre ID:</strong> {centre.registration_code} · <strong>Verified by:</strong>{' '}
                        {centre.onboarded_by} · <strong>Supported:</strong> {centre.supported_services.join(', ')}
                      </p>

                      {centre.last_disruption_reason ? (
                        <p className="font-medium text-amber-900">
                          Note: {centre.last_disruption_reason}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </article>
            )
          })}
        </div>
      </div>

      {/* Mobile Swipeable Bottom Details Panel */}
      {mobileSheetOpen && selectedCentre ? (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-900/45 backdrop-blur-[1px] lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Selected centre details and booking"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileSheetOpen(false)
          }}
        >
          <div
            className="max-h-[85vh] w-full overflow-y-auto rounded-t-3xl bg-white pb-6 shadow-2xl panel-enter"
            style={{ touchAction: 'pan-y' }}
            onTouchStart={(e) => {
              dragStartY.current = e.touches[0]?.clientY ?? null
            }}
            onTouchEnd={(e) => {
              const start = dragStartY.current
              const end = e.changedTouches[0]?.clientY
              if (start !== null && end !== undefined && end - start > 65) {
                setMobileSheetOpen(false)
              }
              dragStartY.current = null
            }}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 pt-3 pb-2">
              <div className="mx-auto h-1.5 w-12 rounded-full bg-slate-300" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Close centre panel"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <XIcon className="size-5" />
              </button>
            </div>
            <div className="p-3">{renderActionPanel(selectedCentre)}</div>
          </div>
        </div>
      ) : null}

      {/* Back & Continue Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
        <button
          type="button"
          onClick={() => navigate('/documents')}
          className="touch-btn inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          <ArrowLeftIcon className="size-4" />
          <span>{t('common.back')}: {t('step.documents')}</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/recheck')}
          className="touch-btn-lg inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-6 py-3 text-base font-bold text-white shadow-sm hover:bg-emerald-800"
        >
          <span>{t('common.continue')}: {t('step.recheck')}</span>
          <ArrowRightIcon className="size-5" />
        </button>
      </div>
    </div>
  )
}
