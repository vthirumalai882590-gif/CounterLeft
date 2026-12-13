import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'

import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CalendarIcon,
  CheckCircleIcon,
  DocumentCheckIcon,
  ExternalLinkIcon,
  MapPinIcon,
  RefreshIcon,
  ShieldCheckIcon,
  XCircleIcon,
} from '../components/Icons'
import { SimulatedChip } from '../components/SimulatedChip'
import { api, type AppointmentRecord, type CertificateType } from '../lib/api'
import { CERT_META, humanStatusSource } from '../lib/humanize'
import { useI18n } from '../lib/i18n/I18nProvider'
import { computeDocumentReadiness, computeUnifiedDecision } from '../lib/readiness'
import { useToast } from '../lib/toast'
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
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { notify } = useToast()

  const {
    certificateTypes,
    profile,
    allowDraft,
    locality,
    selectedCentreId,
    setSelectedCentreId,
    queueMode,
    setQueueMode,
    plannedVisitHhmm,
    setPlannedVisitHhmm,
    plannedDay,
    setPlannedDay,
    departureMode,
    setDepartureMode,
    departureInMinutes,
    setDepartureInMinutes,
    prepBufferMinutes,
    setPrepBufferMinutes,
    sessionToken,
    ensureSession,
  } = useWorkspace()

  const [certType, setCertType] = useState<CertificateType>(certificateTypes[0] ?? 'income')
  const [activeAppointmentId, setActiveAppointmentId] = useState<number | undefined>(undefined)

  useEffect(() => {
    if (!certificateTypes.includes(certType) && certificateTypes.length > 0) {
      setCertType(certificateTypes[0])
    }
  }, [certType, certificateTypes])

  // Always keep fresh document evaluation in sync for unified readiness
  const previewQuery = useQuery({
    queryKey: ['checklist-preview', certificateTypes, profile, allowDraft],
    queryFn: () =>
      api.previewChecklist({
        certificate_types: certificateTypes,
        profile,
        allow_draft: allowDraft,
      }),
    enabled: certificateTypes.length > 0,
  })

  const readiness = useMemo(
    () => computeDocumentReadiness(previewQuery.data?.results ?? [], profile.documents_held),
    [previewQuery.data?.results, profile.documents_held],
  )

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

  const recheckQuery = useQuery({
    queryKey: [
      'live-recheck',
      selectedCentreId,
      certType,
      queueMode,
      departureMode,
      plannedVisitHhmm,
      plannedDay,
      departureInMinutes,
      prepBufferMinutes,
      locality.taluk,
      readiness.isFullyReady,
      readiness.missingDocs.length,
      readiness.unsatisfiedGroups.length,
      readiness.unresolvedQuestions.length,
      readiness.hasDraftRules,
      activeAppointmentId,
    ],
    queryFn: () =>
      api.recheck(
        {
          centre_id: selectedCentreId,
          certificate_type: certType,
          departure_in_minutes: departureInMinutes,
          prep_buffer_minutes: prepBufferMinutes,
          queue_mode: queueMode,
          planned_visit_hhmm: departureMode === 'slot' ? plannedVisitHhmm : null,
          planned_day: departureMode === 'slot' ? plannedDay : null,
          docs_ready: previewQuery.isSuccess ? readiness.isFullyReady : null,
          missing_docs_count: readiness.missingDocs.length,
          unsatisfied_groups_count: readiness.unsatisfiedGroups.length,
          unresolved_questions_count: readiness.unresolvedQuestions.length,
          rules_verified: !readiness.hasDraftRules,
          lat: locality.lat,
          lng: locality.lng,
          citizen_taluk: locality.taluk,
          appointment_id: activeAppointmentId,
        },
        sessionToken,
      ),
    enabled: Boolean(selectedCentreId) && !previewQuery.isPending,
    refetchInterval: 25_000,
  })

  const updateApptMutation = useMutation({
    mutationFn: async (args: {
      id: number
      centre_id?: string
      slot_hhmm?: string
      application_stage?: AppointmentRecord['application_stage']
    }) => {
      const token = await ensureSession()
      return api.updateAppointment(args.id, args, token)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] })
      notify('Visit booking updated')
    },
  })

  const centres = centresQuery.data?.centres ?? []
  const selectedCentre =
    recheckQuery.data?.centre ?? centres.find((c) => c.id === selectedCentreId) ?? centres[0]
  const recheckData = recheckQuery.data

  const decision = useMemo(
    () =>
      computeUnifiedDecision({
        readiness,
        recheck: recheckData,
        centre: selectedCentre,
        portal: recheckData?.portal,
        certificateType: certType,
        queueMode,
        plannedHhmm: plannedVisitHhmm,
        plannedDay,
        departureMode,
        departureInMinutes,
        prepBufferMinutes,
      }),
    [
      certType,
      departureInMinutes,
      departureMode,
      plannedDay,
      plannedVisitHhmm,
      prepBufferMinutes,
      queueMode,
      readiness,
      recheckData,
      selectedCentre,
    ],
  )

  function cardTheme(code: typeof decision.code) {
    if (code === 'ready_to_leave') {
      return {
        wrap: 'border-emerald-300 bg-emerald-50 text-emerald-950',
        badge: 'bg-emerald-700 text-white',
        Icon: CheckCircleIcon,
      }
    }
    if (code === 'confirm_centre_availability') {
      return {
        wrap: 'border-amber-300 bg-amber-50 text-amber-950',
        badge: 'bg-amber-700 text-white',
        Icon: AlertTriangleIcon,
      }
    }
    if (code === 'prepare_documents_first') {
      return {
        wrap: 'border-amber-300 bg-amber-50 text-amber-950',
        badge: 'bg-amber-800 text-white',
        Icon: DocumentCheckIcon,
      }
    }
    if (code === 'reschedule_visit') {
      return {
        wrap: 'border-red-300 bg-red-50 text-red-950',
        badge: 'bg-red-700 text-white',
        Icon: CalendarIcon,
      }
    }
    return {
      wrap: 'border-red-300 bg-red-50 text-red-950',
      badge: 'bg-red-700 text-white',
      Icon: XCircleIcon,
    }
  }

  const theme = cardTheme(decision.code)
  const DecisionIcon = theme.Icon
  const estimatedFee =
    recheckData?.estimated_fee_inr ?? selectedCentre?.centre_fees_inr[certType] ?? 60
  const officialFee =
    recheckData?.official_fee_inr ?? selectedCentre?.official_fees_inr[certType] ?? 60

  return (
    <div className="space-y-7 panel-enter">
      {/* Unified Heading */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
              {t('recheck.heading')}
            </h1>
            <SimulatedChip compact />
          </div>
          <p className="mt-1 text-sm text-slate-600 sm:text-base">
            Combines your document checklist, unanswered questions, centre availability, operating hours, travel time, and portal status.
          </p>
        </div>

        <button
          type="button"
          onClick={() => recheckQuery.refetch()}
          disabled={recheckQuery.isFetching}
          className="touch-btn inline-flex items-center gap-2 rounded-xl border border-emerald-700 bg-white px-4 py-2 text-sm font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-60"
        >
          <RefreshIcon className={`size-4 ${recheckQuery.isFetching ? 'animate-spin' : ''}`} />
          <span>{t('recheck.run')}</span>
        </button>
      </div>

      {/* Main Unified Assessment Grid */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Visit & Schedule Inputs */}
        <section className="civic-surface min-w-0 space-y-4 rounded-2xl p-5 sm:p-6 lg:col-span-5">
          <h2 className="text-lg font-bold text-slate-900">Your Planned Visit Details</h2>

          <label className="block text-xs font-semibold text-slate-700 sm:text-sm">
            Selected e-Sevai Centre
            <select
              value={selectedCentreId}
              onChange={(e) => {
                setSelectedCentreId(e.target.value)
                setActiveAppointmentId(undefined)
              }}
              className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900"
            >
              {centres.map((c) => (
                <option key={c.id} value={c.id}>
                  {locale === 'ta' ? c.name_ta : c.name_en} ({c.operational_status})
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-semibold text-slate-700 sm:text-sm">
              Certificate
              <select
                value={certType}
                onChange={(e) => setCertType(e.target.value as CertificateType)}
                className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900"
              >
                <option value="income">Income Certificate</option>
                <option value="community">Community Certificate</option>
                <option value="nativity">Nativity Certificate</option>
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate-700 sm:text-sm">
              Queue Type
              <select
                value={queueMode}
                onChange={(e) => setQueueMode(e.target.value as typeof queueMode)}
                className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900"
              >
                <option value="appointment">Appointment</option>
                <option value="walkin">Walk-in</option>
              </select>
            </label>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 sm:text-sm">
              Departure Plan
            </span>
            <div className="mt-1 inline-flex w-full rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs sm:text-sm">
              <button
                type="button"
                onClick={() => setDepartureMode('slot')}
                className={
                  'min-h-10 flex-1 rounded-lg px-3 py-1.5 font-bold transition ' +
                  (departureMode === 'slot' ? 'bg-emerald-700 text-white' : 'text-slate-700')
                }
              >
                Planned arrival slot
              </button>
              <button
                type="button"
                onClick={() => setDepartureMode('now')}
                className={
                  'min-h-10 flex-1 rounded-lg px-3 py-1.5 font-bold transition ' +
                  (departureMode === 'now' ? 'bg-emerald-700 text-white' : 'text-slate-700')
                }
              >
                Leave now
              </button>
            </div>
          </div>

          {departureMode === 'slot' ? (
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-slate-700 sm:text-sm">
                Visit Day
                <select
                  value={plannedDay}
                  onChange={(e) => setPlannedDay(e.target.value as 'today' | 'tomorrow')}
                  className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium"
                >
                  <option value="today">Today</option>
                  <option value="tomorrow">Tomorrow</option>
                </select>
              </label>

              <label className="text-xs font-semibold text-slate-700 sm:text-sm">
                Arrival Time (IST)
                <input
                  type="time"
                  value={plannedVisitHhmm}
                  onChange={(e) => setPlannedVisitHhmm(e.target.value)}
                  className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium tabular-nums"
                />
              </label>
            </div>
          ) : (
            <label className="block text-xs font-semibold text-slate-700 sm:text-sm">
              Leaving home in (minutes)
              <input
                type="number"
                min={0}
                max={240}
                value={departureInMinutes}
                onChange={(e) => setDepartureInMinutes(Number(e.target.value) || 0)}
                className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm tabular-nums"
              />
            </label>
          )}

          <label className="block text-xs font-semibold text-slate-700 sm:text-sm">
            Preparation buffer before travel (minutes)
            <input
              type="number"
              min={0}
              max={60}
              value={prepBufferMinutes}
              onChange={(e) => setPrepBufferMinutes(Number(e.target.value) || 0)}
              className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm tabular-nums"
            />
          </label>
        </section>

        {/* Right: Unified Decision Card + Interactive Visit Summary */}
        <div className="min-w-0 space-y-5 lg:col-span-7">
          {recheckQuery.isPending || previewQuery.isPending ? (
            <div className="civic-surface space-y-3 rounded-2xl p-6" aria-busy="true">
              <div className="h-24 animate-pulse rounded-xl bg-slate-200" />
              <div className="h-36 animate-pulse rounded-xl bg-slate-200" />
            </div>
          ) : (
            <>
              {/* Decision Card */}
              <section
                aria-live="polite"
                className={`rounded-2xl border p-5 sm:p-6 shadow-xs ${theme.wrap}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${theme.badge}`}>
                      <DecisionIcon className="size-6" />
                    </span>
                    <div>
                      <h2 className="font-display text-xl font-bold sm:text-2xl">
                        {decision.title}
                      </h2>
                      <p className="mt-1 text-sm leading-relaxed opacity-95">
                        {decision.subtitle}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Strict Simulation & Draft Rules Disclosure — never hides unconditional travel caveat */}
                <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-amber-950">
                    <AlertTriangleIcon className="size-3.5" />
                    Simulated Centre Data
                  </span>
                  {decision.hasDraftRules ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-white/90 px-3 py-1 text-amber-950">
                      <ShieldCheckIcon className="size-3.5" />
                      Draft Guidelines — Verify Originals at Counter
                    </span>
                  ) : null}
                </div>

                {/* Specific Reasons */}
                <ul className="mt-4 space-y-1.5 rounded-xl bg-white/80 p-3.5 text-sm text-slate-900">
                  {decision.reasons.map((r) => (
                    <li key={r} className="flex items-start gap-2">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-current" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>

                {/* Corrective Action CTA */}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {decision.correctiveRoute === 'documents' ? (
                    <button
                      type="button"
                      onClick={() => navigate('/documents')}
                      className="touch-btn rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
                    >
                      {decision.correctiveActionLabel}
                    </button>
                  ) : null}

                  {decision.correctiveRoute === 'centres' || decision.correctiveRoute === 'confirm' ? (
                    <button
                      type="button"
                      onClick={() => navigate('/centres')}
                      className="touch-btn rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
                    >
                      {decision.correctiveActionLabel}
                    </button>
                  ) : null}

                  {decision.correctiveRoute === 'reschedule' &&
                  !recheckData?.suppress_redirection &&
                  decision.suggestedRescheduleHHMM ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDepartureMode('slot')
                        setPlannedVisitHhmm(decision.suggestedRescheduleHHMM!)
                        if (decision.suggestedRescheduleDay) {
                          setPlannedDay(decision.suggestedRescheduleDay)
                        }
                        if (activeAppointmentId) {
                          updateApptMutation.mutate({
                            id: activeAppointmentId,
                            slot_hhmm: decision.suggestedRescheduleHHMM!,
                          })
                        }
                        notify(
                          `Rescheduled check to ${decision.suggestedRescheduleHHMM} (${
                            decision.suggestedRescheduleDay ?? 'today'
                          })`,
                        )
                      }}
                      className="touch-btn rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
                    >
                      {decision.correctiveActionLabel}
                    </button>
                  ) : null}
                </div>
              </section>

              {/* Interactive 8-Field Visit Summary */}
              <section className="civic-surface rounded-2xl p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <h2 className="text-lg font-bold text-slate-900">Interactive Visit Summary</h2>
                  {selectedCentre ? (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${selectedCentre.lat},${selectedCentre.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 hover:underline sm:text-sm"
                    >
                      Open Route Map <ExternalLinkIcon className="size-3.5" />
                    </a>
                  ) : null}
                </div>

                <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-xs font-semibold text-slate-500">Certificate</dt>
                    <dd className="mt-0.5 text-sm font-bold text-slate-900">
                      {CERT_META[certType][locale] ?? CERT_META[certType].en}
                    </dd>
                    <span className="block text-xs text-slate-600">{CERT_META[certType].timeline[locale]}</span>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-xs font-semibold text-slate-500">Required Documents</dt>
                    <dd
                      className={
                        'mt-0.5 tabular-nums text-sm font-bold ' +
                        (readiness.isFullyReady ? 'text-emerald-800' : 'text-amber-800')
                      }
                    >
                      {readiness.readyUnits} / {readiness.totalUnits} confirmed
                    </dd>
                    <span className="block text-xs text-slate-600">
                      {readiness.unresolvedQuestions.length > 0
                        ? `${readiness.unresolvedQuestions.length} open question(s)`
                        : readiness.isFullyReady
                          ? 'Checklist complete'
                          : 'Missing docs need check'}
                    </span>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-xs font-semibold text-slate-500">Centre Location</dt>
                    <dd className="mt-0.5 truncate text-sm font-bold text-slate-900">
                      {selectedCentre
                        ? (locale === 'ta' ? selectedCentre.name_ta : selectedCentre.name_en).replace(
                            ' (SIMULATED)',
                            '',
                          )
                        : '—'}
                    </dd>
                    <span className="block tabular-nums text-xs text-slate-600">
                      {selectedCentre ? `${selectedCentre.distance_km} km · ${selectedCentre.taluk}` : ''}
                    </span>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-xs font-semibold text-slate-500">Estimated Expenses</dt>
                    <dd
                      className={
                        'mt-0.5 tabular-nums text-sm font-bold ' +
                        (estimatedFee > officialFee ? 'text-red-700' : 'text-emerald-800')
                      }
                    >
                      ₹{estimatedFee}
                    </dd>
                    <span className="block text-xs text-slate-600">
                      Official charge: ₹{officialFee}
                    </span>
                  </div>

                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                    <dt className="text-xs font-semibold text-emerald-900">Recommended Departure</dt>
                    <dd className="mt-0.5 tabular-nums text-sm font-bold text-emerald-950">
                      {decision.recommendedDepartureHHMM}
                    </dd>
                    <span
                      className={
                        'block text-xs font-semibold ' +
                        (decision.cannotReachOnTime ? 'text-red-700' : 'text-emerald-800')
                      }
                    >
                      {decision.cannotReachOnTime
                        ? `Missed by ${Math.abs(decision.departureMarginMinutes)} min`
                        : departureMode === 'slot'
                          ? `${decision.departureMarginMinutes} min margin`
                          : 'Calculated from now'}
                    </span>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-xs font-semibold text-slate-500">Expected Arrival</dt>
                    <dd className="mt-0.5 tabular-nums text-sm font-bold text-slate-900">
                      {decision.expectedArrivalHHMM}
                    </dd>
                    <span className="block tabular-nums text-xs text-slate-600">
                      Travel {recheckData?.timing.travel_minutes ?? selectedCentre?.estimated_travel_minutes ?? '—'}m + Prep {prepBufferMinutes}m
                    </span>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-xs font-semibold text-slate-500">Counter Wait Duration</dt>
                    <dd className="mt-0.5 tabular-nums text-sm font-bold text-slate-900">
                      ~{recheckData?.timing.estimated_wait_minutes ?? '—'} min
                    </dd>
                    <span className="block text-xs text-slate-600">
                      {queueMode === 'walkin' ? 'Walk-in queue' : 'Appointment queue'}
                    </span>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-xs font-semibold text-slate-500">Estimated Completion</dt>
                    <dd className="mt-0.5 tabular-nums text-sm font-bold text-slate-900">
                      {decision.expectedFinishHHMM}
                    </dd>
                    <span className="block text-xs text-slate-600">
                      Inc. ~{recheckData?.timing.service_duration_minutes ?? 8}m at desk
                    </span>
                  </div>
                </dl>

                {/* Signal-by-Signal Transparency Checks */}
                {recheckData ? (
                  <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                    {recheckData.findings.map((f) => (
                      <div
                        key={f.check}
                        className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm"
                      >
                        <div>
                          <span className="block font-bold capitalize text-slate-900">
                            {f.check.replace(/_/g, ' ')}
                          </span>
                          <span className="text-slate-600">{f.detail}</span>
                        </div>
                        <span
                          className={
                            'shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ' +
                            (f.status === 'ok'
                              ? 'bg-emerald-50 text-emerald-800'
                              : f.status === 'caution'
                                ? 'bg-amber-50 text-amber-900'
                                : 'bg-red-50 text-red-800')
                          }
                        >
                          {f.status === 'ok' ? 'Passed' : f.status === 'caution' ? 'Caution' : 'Blocker'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}

                {/* Portal Outage Redirection Notice OR Suggested Confirmed Alternatives */}
                {recheckData?.suppress_redirection ? (
                  <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-950">
                    <p className="font-bold">
                      Shared portal is down across Tamil Nadu — do not switch to another centre right now.
                    </p>
                    <p className="mt-1">
                      Every e-Sevai centre relies on the same TN e-Sevai portal. Wait for portal status to turn operational before leaving.
                    </p>
                  </div>
                ) : recheckData && recheckData.alternatives.length > 0 ? (
                  <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <h3 className="text-sm font-bold text-slate-900">
                      Confirmed Open Alternatives in {locality.taluk} Jurisdiction
                    </h3>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {recheckData.alternatives.map((alt) => (
                        <div key={alt.id} className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs sm:text-sm">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">
                              {locale === 'ta' ? alt.name_ta : alt.name_en}
                            </span>
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                              {alt.age_minutes}m ago
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600">
                            {alt.distance_km} km · ~{alt.queue.appointment_wait_minutes}m wait ·{' '}
                            {humanStatusSource(alt.status_source, locale)}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCentreId(alt.id)
                              if (activeAppointmentId) {
                                updateApptMutation.mutate({
                                  id: activeAppointmentId,
                                  centre_id: alt.id,
                                })
                              }
                            }}
                            className="touch-btn mt-3 w-full rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 sm:text-sm"
                          >
                            {activeAppointmentId ? 'Reschedule to This Centre' : 'Switch to This Centre'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </section>
            </>
          )}
        </div>
      </div>

      {/* Saved Appointments, Replies & Application Follow-up */}
      <section className="civic-surface rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold text-slate-900">{t('recheck.visitsHeading')}</h2>
          <a
            href="https://tnedistrict.tn.gov.in/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-800 hover:underline"
          >
            Official TN e-District tracker <ExternalLinkIcon className="size-4" />
          </a>
        </div>

        {!sessionToken ? (
          <p className="mt-4 text-sm text-slate-600">
            Reserve a slot or send a PII-free enquiry on Step 3 (Centres) to track your anonymous visit code and operator replies here.
          </p>
        ) : (
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="text-sm font-bold text-slate-800">Saved Visits &amp; Application Progress</h3>
              <div className="mt-3 space-y-3">
                {(appointmentsQuery.data?.appointments ?? []).length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
                    No appointments booked in this session yet.
                  </p>
                ) : (
                  appointmentsQuery.data?.appointments.map((appt) => {
                    const stageIndex = STAGES.findIndex((s) => s.value === appt.application_stage)
                    return (
                      <div key={appt.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-bold text-slate-900">{appt.reference_code}</span>
                          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-bold text-slate-800">
                            {appt.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="mt-1 font-medium text-slate-800">
                          {appt.centre_name_en} · {appt.certificate_type} ({appt.slot_hhmm} IST)
                        </p>
                        {appt.followup_note ? (
                          <p className="mt-0.5 text-xs text-slate-600">Note: {appt.followup_note}</p>
                        ) : null}

                        <div className="mt-3 grid grid-cols-5 gap-1">
                          {STAGES.map((st, idx) => (
                            <div key={st.value} className="text-center">
                              <div
                                className={
                                  'h-1.5 rounded-full ' +
                                  (idx <= stageIndex ? 'bg-emerald-700' : 'bg-slate-200')
                                }
                              />
                              <span className="mt-1 block text-[11px] text-slate-600">{st.label}</span>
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
                            className="min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium"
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
                              setSelectedCentreId(appt.centre_id)
                              setCertType(appt.certificate_type)
                              setQueueMode(appt.queue_mode)
                              setDepartureMode('slot')
                              setPlannedVisitHhmm(appt.slot_hhmm)
                              setActiveAppointmentId(appt.id)
                            }}
                            className="min-h-10 rounded-lg border border-emerald-700 bg-white px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
                          >
                            Check this booking
                          </button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-slate-800">Advance Enquiries &amp; Operator Replies</h3>
              <div className="mt-3 space-y-3">
                {(enquiriesQuery.data?.enquiries ?? []).length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
                    No advance enquiries sent yet.
                  </p>
                ) : (
                  enquiriesQuery.data?.enquiries.map((enq) => (
                    <div key={enq.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{enq.centre_name_en}</span>
                        <span
                          className={
                            'rounded-full px-2.5 py-0.5 text-xs font-bold ' +
                            (enq.status === 'replied'
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-amber-100 text-amber-900')
                          }
                        >
                          {enq.status}
                        </span>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap text-xs text-slate-700">{enq.message_text}</p>
                      {enq.operator_reply ? (
                        <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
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

      {/* Back Button Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
        <button
          type="button"
          onClick={() => navigate('/centres')}
          className="touch-btn inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          <ArrowLeftIcon className="size-4" />
          <span>{t('common.back')}: {t('step.centres')}</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/')}
          className="touch-btn inline-flex items-center gap-2 rounded-xl border border-emerald-700 bg-emerald-50 px-5 py-3 text-sm font-bold text-emerald-900 hover:bg-emerald-100"
        >
          <MapPinIcon className="size-4" />
          <span>Start Another Certificate Check</span>
        </button>
      </div>
    </div>
  )
}
