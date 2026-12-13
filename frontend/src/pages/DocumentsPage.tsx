import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'

import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  CheckIcon,
  ChevronDownIcon,
  DocumentCheckIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FileTextIcon,
  InfoIcon,
  LockIcon,
  ShareIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StopCircleIcon,
  VolumeIcon,
} from '../components/Icons'
import { api, type ChecklistItem, type CitizenProfile, type DocumentCatalogEntry, type EvaluationResult } from '../lib/api'
import {
  CERT_META,
  formatShareableChecklistText,
  getDocumentGuidance,
  humanFrequency,
  humanGroupTitle,
  humanProfileValue,
  PROFILE_QUESTIONS,
} from '../lib/humanize'
import { useI18n } from '../lib/i18n/I18nProvider'
import { computeDocumentReadiness } from '../lib/readiness'
import { speakText, stopSpeaking } from '../lib/speech'
import { useToast } from '../lib/toast'
import { useWorkspace } from '../lib/workspace'

const EMPTY_RESULTS: EvaluationResult[] = []

function DocumentRow({
  item,
  doc,
  held,
  onToggle,
}: {
  item: ChecklistItem
  doc?: DocumentCatalogEntry
  held: boolean
  onToggle: () => void
}) {
  const { locale, t } = useI18n()
  const [expanded, setExpanded] = useState(false)
  const guidance = getDocumentGuidance(item.document_id)
  const freq = humanFrequency(item.frequency)
  const labelName = locale === 'ta' ? item.name_ta : item.name_en

  return (
    <div
      className={
        'rounded-xl border transition-all ' +
        (held
          ? 'border-emerald-300 bg-emerald-50/45'
          : 'border-slate-200 bg-white hover:border-slate-300')
      }
    >
      <div className="flex items-start justify-between gap-3 p-4">
        <label className="flex min-h-12 flex-1 cursor-pointer items-start gap-3.5">
          <input
            type="checkbox"
            checked={held}
            onChange={onToggle}
            aria-label={`Mark ${item.name_en} as held`}
            className="mt-1 size-6 shrink-0 cursor-pointer rounded border-slate-300 accent-emerald-700"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-semibold text-slate-900">{labelName}</span>
              {freq ? (
                <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                  {freq}
                </span>
              ) : null}
              {item.is_identity ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600">
                  <LockIcon className="size-3" /> Carry photocopy only
                </span>
              ) : null}
            </div>

            <p className="mt-1 text-sm text-slate-600">
              {item.note_en
                ? locale === 'ta' && item.note_ta
                  ? item.note_ta
                  : item.note_en
                : locale === 'ta'
                  ? guidance.whyNeeded.ta
                  : guidance.whyNeeded.en}
            </p>
          </div>
        </label>

        <span
          className={
            'shrink-0 rounded-full px-3 py-1 text-xs font-bold ' +
            (held
              ? 'border border-emerald-200 bg-emerald-100 text-emerald-900'
              : item.level === 'conditional'
                ? 'border border-amber-200 bg-amber-50 text-amber-900'
                : 'border border-slate-200 bg-slate-100 text-slate-700')
          }
        >
          {held ? 'Have it (Self-confirmed)' : item.level === 'conditional' ? 'Situational' : 'Needed'}
        </span>
      </div>

      {/* Expandable instructions + source details */}
      <div className="border-t border-slate-100 px-4 py-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline sm:text-sm"
        >
          <ChevronDownIcon className={`size-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
          <span>{expanded ? 'Hide instructions & official source' : `How to get & ${t('checklist.citations')}`}</span>
        </button>

        {expanded ? (
          <div className="mt-2.5 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-700">
            <div>
              <p className="font-semibold text-slate-900">How to obtain if missing</p>
              <p className="mt-0.5">{locale === 'ta' ? guidance.howToGet.ta : guidance.howToGet.en}</p>
              <p className="mt-1 text-xs font-medium text-slate-600">
                Format: {doc?.format_note || guidance.formatTip}
              </p>
            </div>
            {item.citations.length > 0 ? (
              <div className="border-t border-slate-200 pt-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Official Guideline Reference
                </p>
                <ul className="mt-1 space-y-1 text-xs">
                  {item.citations.map((cit) => (
                    <li key={cit.source_id}>
                      <a
                        href={cit.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
                      >
                        {cit.title} <ExternalLinkIcon className="size-3" />
                      </a>
                      <span className="block text-slate-600">
                        {cit.publisher}
                        {cit.section_ref ? ` · ${cit.section_ref}` : ''}
                        {cit.retrieved_on ? ` · Checked ${cit.retrieved_on}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function DocumentsPage() {
  const { locale, t } = useI18n()
  const navigate = useNavigate()
  const { notify } = useToast()
  const {
    certificateTypes,
    profile,
    updateProfileField,
    toggleDocumentHeld,
    allowDraft,
    setAllowDraft,
    feasibilityInput,
    setFeasibilityInput,
    familyAssisted,
    familyRelation,
    familyConsentConfirmed,
    setChecklistStats,
  } = useWorkspace()

  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    mandatory: true,
    alternative: true,
    conditional: true,
    uncertain: true,
  })
  const [aiGuideText, setAiGuideText] = useState<string | null>(null)
  const [speaking, setSpeaking] = useState(false)

  const docsQuery = useQuery({
    queryKey: ['documents'],
    queryFn: api.documents,
  })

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

  const feasibilityQuery = useQuery({
    queryKey: ['checklist-feasibility', certificateTypes, profile, feasibilityInput, allowDraft],
    queryFn: () =>
      api.feasibility({
        certificate_types: certificateTypes,
        profile,
        feasibility: feasibilityInput,
        allow_draft: allowDraft,
      }),
    enabled: certificateTypes.length > 0,
  })

  const explainMutation = useMutation({
    mutationFn: (results: EvaluationResult[]) => api.explainChecklist({ locale, results }),
    onSuccess: (data) => {
      setAiGuideText(data.explanation)
    },
  })

  const results = previewQuery.data?.results ?? EMPTY_RESULTS
  const readiness = useMemo(
    () => computeDocumentReadiness(results, profile.documents_held),
    [profile.documents_held, results],
  )

  useEffect(() => {
    setChecklistStats({
      ready: readiness.readyUnits,
      total: readiness.totalUnits,
      isFullyReady: readiness.isFullyReady,
      missingCount: readiness.missingDocs.length,
      unsatisfiedGroupsCount: readiness.unsatisfiedGroups.length,
      unresolvedCount: readiness.unresolvedQuestions.length,
      hasDraftRules: readiness.hasDraftRules,
    })
  }, [readiness, setChecklistStats])

  const catalogDocs = docsQuery.data?.documents ?? []
  const docById = useMemo(
    () => Object.fromEntries(catalogDocs.map((d) => [d.id, d])) as Record<string, DocumentCatalogEntry>,
    [catalogDocs],
  )

  // Dynamic relevant circumstance questions only (no irrelevant disabled fields!)
  const visibleQuestions = useMemo(() => {
    const unresolvedSet = new Set(readiness.unresolvedQuestions.map((q) => q.field))
    return PROFILE_QUESTIONS.filter((q) => {
      if (q.relevantTo && !q.relevantTo.some((c) => certificateTypes.includes(c))) {
        return false
      }
      // Income band only affects salaried/daily-wage/self-employed/unemployed/retired rules
      if (
        q.key === 'income_band' &&
        profile.occupation &&
        ['agriculture', 'student'].includes(profile.occupation) &&
        !profile.income_band &&
        !unresolvedSet.has('income_band')
      ) {
        return false
      }
      return true
    }).map((q) => ({
      ...q,
      needsResolution: unresolvedSet.has(q.key),
    }))
  }, [certificateTypes, profile.income_band, profile.occupation, readiness.unresolvedQuestions])

  function handleReadChecklistAloud() {
    if (speaking) {
      stopSpeaking()
      setSpeaking(false)
      return
    }
    const summaryText =
      aiGuideText ??
      `You have marked ${readiness.readyUnits} out of ${readiness.totalUnits} required document items. ${
        readiness.missingDocs.length > 0
          ? `Missing items include ${readiness.missingDocs.map((d) => d.name_en).join(', ')}.`
          : 'All standalone items are marked.'
      } ${
        readiness.unresolvedQuestions.length > 0
          ? `${readiness.unresolvedQuestions.length} profile questions still need confirmation.`
          : ''
      }`
    setSpeaking(true)
    speakText(summaryText, locale, () => setSpeaking(false))
  }

  function handleDownloadChecklist() {
    const text = formatShareableChecklistText({
      locale,
      results,
      documentsHeld: profile.documents_held,
      familyAssisted,
      familyRelationLabel: familyRelation.replace(/_/g, ' '),
      familyConsentConfirmed,
    })
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `counterslot-checklist-${certificateTypes.join('-')}.txt`
    a.click()
    URL.revokeObjectURL(url)
    notify('Checklist downloaded (.txt)')
  }

  function handleCopyShareChecklist() {
    if (familyAssisted && !familyConsentConfirmed) {
      notify('Confirm applicant consent above before sharing a Family-Assisted checklist.', 'warning')
      return
    }
    const text = formatShareableChecklistText({
      locale,
      results,
      documentsHeld: profile.documents_held,
      familyAssisted,
      familyRelationLabel: familyRelation.replace(/_/g, ' '),
      familyConsentConfirmed,
    })
    navigator.clipboard?.writeText(text)
    notify('Checklist copied to clipboard (zero PII included)')
  }

  const toggleSection = (key: string) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }))

  return (
    <div className="space-y-6 panel-enter">
      {/* Page Title Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
            {t('step.documents')}
          </h1>
          <p className="mt-1 text-base text-slate-600">
            Answer only relevant questions for{' '}
            <strong className="font-semibold text-slate-900">
              {certificateTypes.map((c) => CERT_META[c][locale] ?? CERT_META[c].en).join(' + ')}
            </strong>{' '}
            and tick documents you already hold.
          </p>
        </div>

        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs sm:text-sm">
          <input
            type="checkbox"
            checked={allowDraft}
            onChange={(e) => setAllowDraft(e.target.checked)}
            className="size-4 accent-emerald-700"
          />
          <span>{t('checklist.draftToggle')}</span>
        </label>
      </div>

      {/* Main 12-Col Layout with Sticky Readiness Panel */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 space-y-6 lg:col-span-8">
          {/* Dynamic Conditional Circumstance Questions */}
          <section aria-labelledby="circumstances-heading" className="civic-surface rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 id="circumstances-heading" className="text-lg font-bold text-slate-900">
                  {t('profile.heading')}
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  Showing only questions needed for your selected certificate(s).
                </p>
              </div>
              {readiness.unresolvedQuestions.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-900">
                  <AlertTriangleIcon className="size-3.5" />
                  {readiness.unresolvedQuestions.length} unanswered
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-900">
                  <CheckCircleIcon className="size-3.5" />
                  Profile confirmed
                </span>
              )}
            </div>

            <div className="mt-5 space-y-5">
              {visibleQuestions.map((field) => {
                const currentVal = (profile[field.key] as string | null) ?? ''
                return (
                  <div
                    key={field.key}
                    id={`question-${field.key}`}
                    className={
                      'rounded-xl border p-4 transition-colors ' +
                      (field.needsResolution
                        ? 'border-amber-300 bg-amber-50/45'
                        : 'border-slate-200 bg-slate-50/60')
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900 sm:text-base">
                        {field.label[locale]}
                      </p>
                      {field.needsResolution ? (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                          Clarification needed
                        </span>
                      ) : currentVal ? (
                        <span className="text-xs font-semibold text-emerald-800">
                          Selected: {humanProfileValue(field.key, currentVal, locale)}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">{field.helper[locale]}</p>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {field.options.map((opt) => {
                        const selected = currentVal === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              updateProfileField(
                                field.key,
                                (selected ? null : opt.value) as CitizenProfile[typeof field.key],
                              )
                            }
                            aria-pressed={selected}
                            className={
                              'touch-btn rounded-xl border px-3.5 py-2 text-sm font-medium ' +
                              (selected
                                ? 'border-emerald-700 bg-emerald-700 text-white shadow-2xs'
                                : 'border-slate-200 bg-white text-slate-800 hover:border-emerald-500/60 hover:bg-emerald-50/50')
                            }
                          >
                            {selected ? '✓ ' : ''}
                            {locale === 'ta' ? opt.ta : opt.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Categorized Document Checklists per Certificate */}
          <section aria-labelledby="checklist-heading" className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="checklist-heading" className="text-xl font-bold text-slate-900">
                  {t('checklist.heading')}
                </h2>
                <p className="text-sm text-slate-600">{t('profile.privacyNote')}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadChecklist}
                  className="touch-btn inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <DownloadIcon className="size-4" />
                  <span>Save (.txt)</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyShareChecklist}
                  className="touch-btn inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <ShareIcon className="size-4" />
                  <span>Share</span>
                </button>
              </div>
            </div>

            {previewQuery.isPending ? (
              <div className="space-y-3" aria-busy="true">
                <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
                <div className="h-44 animate-pulse rounded-2xl bg-slate-200" />
                <div className="h-36 animate-pulse rounded-2xl bg-slate-200" />
              </div>
            ) : null}

            {previewQuery.isError ? (
              <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-900">
                <p className="font-bold">Could not load document rules</p>
                <p className="mt-1">{previewQuery.error.message}</p>
                <button
                  type="button"
                  onClick={() => previewQuery.refetch()}
                  className="mt-3 rounded-xl bg-red-700 px-4 py-2 text-xs font-bold text-white"
                >
                  Retry
                </button>
              </div>
            ) : null}

            {results.map((res) => {
              const mandatoryItems = res.requirements.filter(
                (r) => r.group_id === null && r.level === 'mandatory',
              )
              const conditionalItems = res.requirements.filter(
                (r) => r.group_id === null && r.level === 'conditional',
              )
              const activeGroups = res.groups.filter((g) => g.required_members.length > 0)

              return (
                <article
                  key={res.certificate_type}
                  className="civic-surface space-y-5 rounded-2xl p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">
                        {CERT_META[res.certificate_type][locale] ?? CERT_META[res.certificate_type].en}
                      </h3>
                      <p className="text-sm text-slate-600">
                        Official fee: ₹{CERT_META[res.certificate_type].feeInr} · Typical processing:{' '}
                        {CERT_META[res.certificate_type].timeline[locale]}
                      </p>
                    </div>

                    <span
                      className={
                        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ' +
                        (res.disclosures.verified_rules
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          : 'border-amber-200 bg-amber-50 text-amber-900')
                      }
                    >
                      {res.disclosures.verified_rules ? (
                        <ShieldCheckIcon className="size-3.5" />
                      ) : (
                        <InfoIcon className="size-3.5" />
                      )}
                      <span>
                        {res.disclosures.verified_rules
                          ? 'Department Verified Guidelines'
                          : 'Draft TN Guidelines · Confirm at Centre'}
                      </span>
                    </span>
                  </div>

                  {res.status !== 'ok' ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                      <p className="font-semibold">{res.message ?? t('checklist.noVerified')}</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* 1. Mandatory Documents */}
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                        <button
                          type="button"
                          onClick={() => toggleSection('mandatory')}
                          aria-expanded={openSections.mandatory}
                          className="flex w-full items-center justify-between gap-2 text-left"
                        >
                          <span className="flex items-center gap-2 text-base font-bold text-slate-900">
                            <ShieldCheckIcon className="size-5 text-emerald-700" />
                            <span>
                              {t('checklist.mandatory')} ({mandatoryItems.length})
                            </span>
                          </span>
                          <ChevronDownIcon
                            className={`size-5 text-slate-500 transition-transform ${
                              openSections.mandatory ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {openSections.mandatory ? (
                          <div className="mt-3 space-y-2.5">
                            {mandatoryItems.map((item) => (
                              <DocumentRow
                                key={item.document_id}
                                item={item}
                                doc={docById[item.document_id]}
                                held={profile.documents_held.includes(item.document_id)}
                                onToggle={() => toggleDocumentHeld(item.document_id)}
                              />
                            ))}
                          </div>
                        ) : null}
                      </div>

                      {/* 2. Alternative Proof Groups */}
                      {activeGroups.length > 0 ? (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                          <button
                            type="button"
                            onClick={() => toggleSection('alternative')}
                            aria-expanded={openSections.alternative}
                            className="flex w-full items-center justify-between gap-2 text-left"
                          >
                            <span className="flex items-center gap-2 text-base font-bold text-slate-900">
                              <DocumentCheckIcon className="size-5 text-emerald-700" />
                              <span>
                                {t('checklist.alternatives')} ({activeGroups.length})
                              </span>
                            </span>
                            <ChevronDownIcon
                              className={`size-5 text-slate-500 transition-transform ${
                                openSections.alternative ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {openSections.alternative ? (
                            <div className="mt-3 space-y-3">
                              {activeGroups.map((grp) => {
                                const members = res.requirements.filter((r) => r.group_id === grp.group_id)
                                if (members.length === 0) return null
                                const satisfied =
                                  grp.satisfied_by_profile ||
                                  members.some((m) => profile.documents_held.includes(m.document_id))

                                return (
                                  <div
                                    key={grp.group_id}
                                    className={
                                      'rounded-xl border p-4 ' +
                                      (satisfied
                                        ? 'border-emerald-300 bg-white'
                                        : 'border-amber-200 bg-white')
                                    }
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div>
                                        <p className="text-base font-bold text-slate-900">
                                          {humanGroupTitle(grp.group_id, locale)}
                                        </p>
                                        <p className="text-xs text-slate-600 sm:text-sm">
                                          Selecting any 1 option below satisfies this proof group.
                                        </p>
                                      </div>
                                      <span
                                        className={
                                          'inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ' +
                                          (satisfied
                                            ? 'border border-emerald-200 bg-emerald-100 text-emerald-900'
                                            : 'border border-amber-200 bg-amber-50 text-amber-900')
                                        }
                                      >
                                        {satisfied ? (
                                          <>
                                            <CheckIcon className="size-3.5" />
                                            <span>1 of 1 Group Satisfied</span>
                                          </>
                                        ) : (
                                          <span>Pick any 1</span>
                                        )}
                                      </span>
                                    </div>

                                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                      {members.map((m) => {
                                        const held = profile.documents_held.includes(m.document_id)
                                        const guidance = getDocumentGuidance(m.document_id)
                                        return (
                                          <button
                                            key={m.document_id}
                                            type="button"
                                            onClick={() => toggleDocumentHeld(m.document_id)}
                                            aria-pressed={held}
                                            className={
                                              'touch-btn flex items-start gap-3 rounded-xl border p-3 text-left transition-all ' +
                                              (held
                                                ? 'border-emerald-700 bg-emerald-700 text-white shadow-2xs'
                                                : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-emerald-500/60 hover:bg-emerald-50/40')
                                            }
                                          >
                                            <span
                                              className={
                                                'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border ' +
                                                (held
                                                  ? 'border-white bg-white text-emerald-800'
                                                  : 'border-slate-300 bg-white')
                                              }
                                            >
                                              {held ? <CheckIcon className="size-3.5" /> : null}
                                            </span>
                                            <div className="min-w-0">
                                              <span className="block text-sm font-bold">
                                                {locale === 'ta' ? m.name_ta : m.name_en}
                                              </span>
                                              <span
                                                className={
                                                  'mt-0.5 block text-xs ' +
                                                  (held ? 'text-emerald-100' : 'text-slate-600')
                                                }
                                              >
                                                {m.note_en
                                                  ? locale === 'ta' && m.note_ta
                                                    ? m.note_ta
                                                    : m.note_en
                                                  : locale === 'ta'
                                                    ? guidance.howToGet.ta
                                                    : guidance.howToGet.en}
                                              </span>
                                            </div>
                                          </button>
                                        )
                                      })}
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      {/* 3. Conditional & Unresolved Clarification Documents */}
                      {conditionalItems.length > 0 || res.uncertain_requirements.length > 0 ? (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                          <button
                            type="button"
                            onClick={() => toggleSection('conditional')}
                            aria-expanded={openSections.conditional}
                            className="flex w-full items-center justify-between gap-2 text-left"
                          >
                            <span className="flex items-center gap-2 text-base font-bold text-slate-900">
                              <FileTextIcon className="size-5 text-emerald-700" />
                              <span>
                                {t('checklist.conditional')} (
                                {conditionalItems.length + res.uncertain_requirements.length})
                              </span>
                            </span>
                            <ChevronDownIcon
                              className={`size-5 text-slate-500 transition-transform ${
                                openSections.conditional ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {openSections.conditional ? (
                            <div className="mt-3 space-y-2.5">
                              {conditionalItems.map((item) => (
                                <DocumentRow
                                  key={item.document_id}
                                  item={item}
                                  doc={docById[item.document_id]}
                                  held={profile.documents_held.includes(item.document_id)}
                                  onToggle={() => toggleDocumentHeld(item.document_id)}
                                />
                              ))}

                              {res.uncertain_requirements.map((u) => {
                                const doc = docById[u.document_id]
                                return (
                                  <div
                                    key={u.document_id}
                                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-amber-300 bg-amber-50/60 p-4 text-sm"
                                  >
                                    <div>
                                      <p className="font-bold text-slate-900">
                                        {locale === 'ta' ? u.name_ta : (doc?.name_en ?? u.name_en)}
                                      </p>
                                      <p className="mt-0.5 text-xs text-amber-900">
                                        May apply once you answer:{' '}
                                        {u.unresolved_fields
                                          .map((f) => PROFILE_QUESTIONS.find((q) => q.key === f)?.label[locale] ?? f)
                                          .join(', ')}
                                      </p>
                                    </div>
                                    <a
                                      href={`#question-${u.unresolved_fields[0] ?? 'applicant_type'}`}
                                      className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-100"
                                    >
                                      Answer above
                                    </a>
                                  </div>
                                )
                              })}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  )}
                </article>
              )
            })}

            {/* Online vs Assisted e-Sevai Feasibility Check */}
            <section className="civic-surface rounded-2xl p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <ShieldCheckIcon className="size-5 text-emerald-700" />
                {t('feasibility.heading')}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Even when eligible online, VAO / RI field verification may require your original papers.
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ['has_can_number', 'Have CAN registration on TN e-Sevai?'],
                    ['has_aadhaar_mobile_otp', 'Mobile linked with Aadhaar for OTP?'],
                    ['can_scan_upload_docs', 'Can scan documents (< 200 KB PDF)?'],
                    ['has_digital_payment', 'UPI or Netbanking ready (₹60 fee)?'],
                  ] as const
                ).map(([field, label]) => {
                  const val = feasibilityInput[field]
                  return (
                    <div
                      key={field}
                      className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                    >
                      <span className="text-sm font-semibold text-slate-800">{label}</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { v: true, txt: 'Yes' },
                          { v: false, txt: 'No' },
                          { v: null, txt: 'Not sure' },
                        ].map((opt) => (
                          <button
                            key={String(opt.v)}
                            type="button"
                            onClick={() =>
                              setFeasibilityInput((prev) => ({ ...prev, [field]: opt.v }))
                            }
                            aria-pressed={val === opt.v}
                            className={
                              'min-h-10 rounded-lg border text-xs font-bold transition ' +
                              (val === opt.v
                                ? 'border-emerald-700 bg-emerald-700 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100')
                            }
                          >
                            {opt.txt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>

              {feasibilityQuery.data ? (
                <div
                  className={
                    'mt-4 rounded-xl border p-4 text-sm ' +
                    (feasibilityQuery.data.verdict === 'online_eligible'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                      : 'border-amber-200 bg-amber-50 text-amber-950')
                  }
                >
                  <p className="font-bold">
                    {feasibilityQuery.data.verdict === 'online_eligible'
                      ? 'Eligible for Self-Service Online Filing'
                      : feasibilityQuery.data.verdict === 'assisted_centre_recommended'
                        ? 'Assisted e-Sevai Centre Visit Recommended'
                        : feasibilityQuery.data.verdict === 'prepare_documents_first'
                          ? 'Prepare Missing Documents First'
                          : 'Answer Online Readiness Options Above'}
                  </p>
                  <p className="mt-1">
                    {locale === 'ta'
                      ? feasibilityQuery.data.next_step_ta
                      : feasibilityQuery.data.next_step_en}
                  </p>
                  {feasibilityQuery.data.verdict === 'online_eligible' ? (
                    <a
                      href={feasibilityQuery.data.portal_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2.5 inline-flex items-center gap-1.5 font-bold text-emerald-800 hover:underline"
                    >
                      Open TN e-Sevai Official Portal <ExternalLinkIcon className="size-4" />
                    </a>
                  ) : null}
                </div>
              ) : null}
            </section>
          </section>
        </div>

        {/* Sticky Document Readiness & Guide Rail */}
        <aside className="min-w-0 space-y-5 lg:sticky lg:top-20 lg:col-span-4">
          <section aria-label="Document readiness summary" className="civic-surface rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">Document Readiness</h2>
              <span className="tabular-nums text-lg font-bold text-emerald-800">
                {readiness.readyUnits} / {readiness.totalUnits}
              </span>
            </div>

            <div
              role="progressbar"
              aria-valuenow={readiness.progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Document readiness progress"
              className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100"
            >
              <div
                className={
                  'h-full rounded-full transition-[width] duration-300 ease-out ' +
                  (readiness.isFullyReady ? 'bg-emerald-600' : 'bg-emerald-700')
                }
                style={{ width: `${readiness.progressPct}%` }}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
              <span className="tabular-nums text-slate-700">{readiness.progressPct}% prepared</span>
              <span
                className={
                  readiness.isFullyReady ? 'text-emerald-800' : 'text-amber-800'
                }
              >
                {readiness.isFullyReady
                  ? 'All required docs confirmed'
                  : 'Action still needed'}
              </span>
            </div>

            {/* Distinct verification disclosure */}
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
              <strong className="font-semibold text-slate-900">Self-confirmed vs Official Check:</strong>{' '}
              Ticks record what you plan to carry. Official document validity is always checked in person by the e-Sevai operator / VAO.
            </div>

            {/* Missing Docs / Unsatisfied Groups / Unresolved Questions */}
            {!readiness.isFullyReady ? (
              <div className="mt-4 space-y-3 text-sm">
                {readiness.unresolvedQuestions.length > 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950">
                    <p className="font-bold">
                      {readiness.unresolvedQuestions.length} profile question(s) open
                    </p>
                    <p className="mt-0.5 text-xs">
                      Answer highlighted questions so no hidden document is missed.
                    </p>
                  </div>
                ) : null}

                {readiness.missingDocs.length > 0 ? (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                      Still missing ({readiness.missingDocs.length})
                    </p>
                    <ul className="mt-1.5 space-y-1 text-sm text-slate-800">
                      {readiness.missingDocs.slice(0, 4).map((d) => (
                        <li key={d.id} className="flex items-center gap-1.5">
                          <span className="size-1.5 rounded-full bg-amber-600" />
                          <span>{locale === 'ta' ? d.name_ta : d.name_en}</span>
                        </li>
                      ))}
                      {readiness.missingDocs.length > 4 ? (
                        <li className="text-xs text-slate-500">
                          +{readiness.missingDocs.length - 4} more above
                        </li>
                      ) : null}
                    </ul>
                  </div>
                ) : null}

                {readiness.unsatisfiedGroups.length > 0 ? (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                      Choose 1 proof from each group
                    </p>
                    <ul className="mt-1.5 space-y-1 text-sm text-slate-800">
                      {readiness.unsatisfiedGroups.map((g) => (
                        <li key={`${g.certificateType}:${g.groupId}`} className="flex items-center gap-1.5">
                          <span className="size-1.5 rounded-full bg-amber-600" />
                          <span>{humanGroupTitle(g.groupId, locale)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-950">
                <p className="font-bold">Checklist Ready!</p>
                <p className="mt-0.5 text-xs sm:text-sm">
                  Every required document and proof group is confirmed. Next, choose a participating centre.
                </p>
              </div>
            )}

            {/* Plain-language guide + Voice */}
            <div className="mt-5 border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">{t('checklist.aiGuide')}</h3>
                <button
                  type="button"
                  onClick={handleReadChecklistAloud}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  {speaking ? (
                    <>
                      <StopCircleIcon className="size-3.5" />
                      <span>{t('intake.stopReading')}</span>
                    </>
                  ) : (
                    <>
                      <VolumeIcon className="size-3.5" />
                      <span>{t('intake.readAloud')}</span>
                    </>
                  )}
                </button>
              </div>

              {aiGuideText ? (
                <p className="mt-2.5 text-sm leading-relaxed text-slate-700">{aiGuideText}</p>
              ) : (
                <p className="mt-2 text-xs text-slate-600">
                  Get a plain-language explanation of these exact checklist documents and the VAO → RI → Tahsildar process.
                </p>
              )}

              <button
                type="button"
                disabled={results.length === 0 || explainMutation.isPending}
                onClick={() => explainMutation.mutate(results)}
                className="touch-btn mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-700 bg-white px-4 py-2 text-sm font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
              >
                <SparklesIcon className="size-4" />
                <span>{explainMutation.isPending ? 'Preparing summary...' : t('checklist.refreshGuide')}</span>
              </button>
            </div>

            {/* Step 2 CTA */}
            <button
              type="button"
              onClick={() => navigate('/centres')}
              className="touch-btn-lg mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3.5 text-base font-bold text-white shadow-sm hover:bg-emerald-800"
            >
              <span>{t('feasibility.ctaCentres')}</span>
              <ArrowRightIcon className="size-5" />
            </button>
          </section>
        </aside>
      </div>

      {/* Consistent Back & Continue Workflow Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="touch-btn inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          <ArrowLeftIcon className="size-4" />
          <span>{t('common.back')}: {t('step.service')}</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/centres')}
          className="touch-btn-lg inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-6 py-3 text-base font-bold text-white shadow-sm hover:bg-emerald-800"
        >
          <span>{t('common.continue')}: {t('step.centres')}</span>
          <ArrowRightIcon className="size-5" />
        </button>
      </div>
    </div>
  )
}
