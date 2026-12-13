import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'

import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  DocumentCheckIcon,
  ExternalLinkIcon,
  LockIcon,
  MicIcon,
  RefreshIcon,
  ShieldCheckIcon,
  SparklesIcon,
  VolumeIcon,
} from '../components/Icons'
import {
  api,
  type CertificateType,
  type ChecklistItem,
  type CitizenProfile,
  type DocumentCatalogEntry,
  type EvaluationResult,
  type FeasibilityInput,
  type IntakeExtractResponse,
} from '../lib/api'
import { useI18n } from '../lib/i18n/I18nProvider'
import { createSpeechRecognizer, isSpeechInputSupported, speakText, stopSpeaking } from '../lib/speech'
import { useWorkspace } from '../lib/workspace'

const EMPTY_RESULTS: EvaluationResult[] = []

const SAMPLE_PROMPTS = [
  {
    label: 'Tanglish · Income',
    text: 'enakku income certificate venum, daily wage worker, income rendayiram, ration card irukku',
  },
  {
    label: 'தமிழ் · Community',
    text: 'எனக்கு கல்வி உதவித்தொகைக்கு சாதிச் சான்றிதழ் வேண்டும், MBC பிரிவு, குடும்ப அட்டை உள்ளது',
  },
  {
    label: 'हिन्दी · Income',
    text: 'मुझे शिक्षा छात्रवृत्ति के लिए आय प्रमाणपत्र चाहिए, मैं छात्र हूँ और मेरे पास राशन कार्ड है',
  },
  {
    label: 'English · Nativity',
    text: 'I need a nativity certificate, born in Tamil Nadu, living here since birth with birth certificate and ration card',
  },
]

const ENUM_OPTIONS: {
  key: keyof Omit<CitizenProfile, 'documents_held'>
  label: string
  relevantTo?: CertificateType[]
  options: { value: string; label: string }[]
}[] = [
  {
    key: 'applicant_type',
    label: 'Who is applying?',
    options: [
      { value: 'self', label: 'Self' },
      { value: 'family_member', label: 'Family member' },
      { value: 'other', label: 'Other' },
    ],
  },
  {
    key: 'occupation',
    label: 'Occupation',
    relevantTo: ['income'],
    options: [
      { value: 'daily_wage', label: 'Daily wage' },
      { value: 'salaried_private', label: 'Salaried (private)' },
      { value: 'salaried_government', label: 'Salaried (govt)' },
      { value: 'self_employed', label: 'Self-employed' },
      { value: 'agriculture', label: 'Agriculture' },
      { value: 'student', label: 'Student' },
      { value: 'unemployed', label: 'Unemployed' },
      { value: 'retired', label: 'Retired' },
      { value: 'other', label: 'Other' },
    ],
  },
  {
    key: 'income_band',
    label: 'Annual income band',
    relevantTo: ['income'],
    options: [
      { value: 'below_1l', label: 'Below ₹1 lakh' },
      { value: 'band_1l_2_5l', label: '₹1L – ₹2.5L' },
      { value: 'band_2_5l_5l', label: '₹2.5L – ₹5L' },
      { value: 'above_5l', label: 'Above ₹5L' },
    ],
  },
  {
    key: 'community',
    label: 'Community category',
    relevantTo: ['community'],
    options: [
      { value: 'bc', label: 'BC' },
      { value: 'bcm', label: 'BCM' },
      { value: 'mbc', label: 'MBC' },
      { value: 'dnc', label: 'DNC' },
      { value: 'sc', label: 'SC' },
      { value: 'sca', label: 'SCA' },
      { value: 'st', label: 'ST' },
      { value: 'other', label: 'Other' },
    ],
  },
  {
    key: 'nativity_claim',
    label: 'Birth / nativity claim',
    relevantTo: ['nativity', 'community'],
    options: [
      { value: 'born_in_tamil_nadu', label: 'Born in Tamil Nadu' },
      { value: 'born_outside_tamil_nadu', label: 'Born outside TN' },
      { value: 'moved_to_tamil_nadu', label: 'Moved to TN' },
    ],
  },
  {
    key: 'residency_duration',
    label: 'Stay in Tamil Nadu',
    relevantTo: ['nativity'],
    options: [
      { value: 'since_birth', label: 'Since birth' },
      { value: 'over_10_years', label: 'Over 10 years' },
      { value: 'years_5_10', label: '5–10 years' },
      { value: 'under_5_years', label: 'Under 5 years' },
    ],
  },
  {
    key: 'purpose',
    label: 'Purpose',
    options: [
      { value: 'education', label: 'Education / scholarship' },
      { value: 'employment', label: 'Employment' },
      { value: 'welfare_scheme', label: 'Welfare scheme' },
      { value: 'bank_or_loan', label: 'Bank / loan' },
      { value: 'other', label: 'Other' },
    ],
  },
]

const CERT_LABELS: Record<CertificateType, { en: string; ta: string; code: string }> = {
  income: { en: 'Income Certificate', ta: 'வருமானச் சான்றிதழ்', code: 'REV-103' },
  community: { en: 'Community Certificate', ta: 'சாதிச் சான்றிதழ்', code: 'REV-101' },
  nativity: { en: 'Nativity Certificate', ta: 'இருப்பிடச் சான்றிதழ்', code: 'REV-102' },
}

const DOC_GROUPS: { title: string; ids: string[] }[] = [
  {
    title: 'Identity & Address',
    ids: ['aadhaar', 'ration_card', 'voter_id', 'photo', 'utility_bill', 'rental_agreement', 'self_declaration'],
  },
  {
    title: 'Income & Property',
    ids: ['salary_slip', 'employer_certificate', 'form_16', 'bank_statement', 'pan_card', 'patta', 'chitta', 'property_tax_receipt'],
  },
  {
    title: 'School, Birth & Lineage',
    ids: ['birth_certificate', 'school_certificate', 'transfer_certificate', 'bonafide_certificate', 'mark_sheet', 'parent_community_certificate', 'community_certificate', 'nativity_certificate', 'thumb_impression'],
  },
]

function CitationDrawer({ item }: { item: ChecklistItem }) {
  const [open, setOpen] = useState(false)
  const { t } = useI18n()
  return (
    <div className="mt-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="text-xs font-medium text-[#0A4A44] hover:underline"
      >
        {open ? 'Hide source citation' : `${t('checklist.citations')} (${item.citations.length})`}
      </button>
      {open ? (
        <div className="mt-2 rounded-lg border border-[#E2DDD2] bg-[#F7F5EF] p-3 text-xs text-slate-700">
          <p className="font-medium text-slate-900">
            Rule code: <span className="font-mono">{item.rule_codes.join(', ')}</span>
          </p>
          <ul className="mt-1.5 space-y-1.5">
            {item.citations.map((cit) => (
              <li key={cit.source_id}>
                <a
                  href={cit.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#0A4A44] hover:underline"
                >
                  {cit.title} <ExternalLinkIcon className="size-3" />
                </a>
                <p className="text-slate-600">
                  {cit.publisher}
                  {cit.section_ref ? ` · ${cit.section_ref}` : ''}
                  {cit.retrieved_on ? ` · Retrieved ${cit.retrieved_on}` : ''}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

export function ChecklistPage() {
  const { locale, t } = useI18n()
  const navigate = useNavigate()
  const {
    certificateTypes,
    setCertificateTypes,
    profile,
    setProfile,
    updateProfileField,
    toggleDocumentHeld,
    allowDraft,
    setAllowDraft,
    setChecklistStats,
  } = useWorkspace()

  const [freeText, setFreeText] = useState('')
  const [intakeMeta, setIntakeMeta] = useState<IntakeExtractResponse | null>(null)
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [aiGuide, setAiGuide] = useState<{ text: string; provider: string; model: string } | null>(null)
  const [feasibilityInput, setFeasibilityInput] = useState<FeasibilityInput>({
    has_can_number: null,
    has_aadhaar_mobile_otp: null,
    can_scan_upload_docs: null,
    has_digital_payment: null,
    preferred_assistance: 'unsure',
  })

  const recognizerRef = useRef<ReturnType<typeof createSpeechRecognizer>>(null)
  const speechSupported = isSpeechInputSupported()

  const docsQuery = useQuery({
    queryKey: ['documents'],
    queryFn: api.documents,
  })

  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: api.health,
    staleTime: 60_000,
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

  const extractMutation = useMutation({
    mutationFn: (text: string) => api.extractIntake({ text, locale }),
    onSuccess: (data) => {
      setIntakeMeta(data)
      if (data.certificate_types.length > 0) {
        setCertificateTypes(data.certificate_types)
      }
      setProfile({
        ...data.profile,
        documents_held: Array.from(
          new Set([...profile.documents_held, ...data.profile.documents_held]),
        ),
      })
    },
  })

  const explainMutation = useMutation({
    mutationFn: (results: EvaluationResult[]) => api.explainChecklist({ locale, results }),
    onSuccess: (data) => {
      setAiGuide({ text: data.explanation, provider: data.provider, model: data.model })
    },
  })

  const results = previewQuery.data?.results ?? EMPTY_RESULTS

  const readiness = useMemo(() => {
    let total = 0
    let ready = 0
    const held = new Set(profile.documents_held)
    for (const res of results) {
      const standalone = res.requirements.filter((r) => r.group_id === null)
      total += standalone.length + res.groups.length
      ready += standalone.filter((r) => held.has(r.document_id)).length
      ready += res.groups.filter((g) => g.satisfied_by_profile).length
    }
    return { ready, total }
  }, [profile.documents_held, results])

  useEffect(() => {
    setChecklistStats(readiness)
  }, [readiness, setChecklistStats])

  function handleVoiceToggle() {
    if (listening) {
      recognizerRef.current?.stop()
      setListening(false)
      return
    }
    const rec = createSpeechRecognizer(
      locale,
      (transcript) => {
        setFreeText(transcript)
        extractMutation.mutate(transcript)
      },
      () => setListening(false),
    )
    if (!rec) return
    recognizerRef.current = rec
    setListening(true)
    rec.start()
  }

  function toggleCert(cert: CertificateType) {
    if (certificateTypes.includes(cert)) {
      if (certificateTypes.length === 1) return
      setCertificateTypes(certificateTypes.filter((c) => c !== cert))
    } else {
      setCertificateTypes([...certificateTypes, cert])
    }
  }

  function handleReadAloud(text: string) {
    if (speaking) {
      stopSpeaking()
      setSpeaking(false)
      return
    }
    setSpeaking(true)
    speakText(text, locale, () => setSpeaking(false))
  }

  const catalogDocs = docsQuery.data?.documents ?? []
  const docById = useMemo(
    () => Object.fromEntries(catalogDocs.map((d) => [d.id, d])) as Record<string, DocumentCatalogEntry>,
    [catalogDocs],
  )

  const readinessPct = readiness.total > 0 ? Math.round((readiness.ready / readiness.total) * 100) : 0

  return (
    <div className="space-y-10">
      {/* Editorial Hero + Embedded AI Intake Studio */}
      <section className="grid gap-8 lg:grid-cols-12 lg:items-center">
        <div className="min-w-0 space-y-6 lg:col-span-6">
          <h1 className="font-display text-3xl font-bold leading-[1.12] text-slate-900 sm:text-4xl lg:text-[2.6rem]">
            Know every required document and live counter status before leaving home.
          </h1>
          <p className="max-w-[54ch] text-sm leading-relaxed text-slate-600 sm:text-base">
            Describe your Tamil Nadu Income, Community, or Nativity certificate requirement in Tamil, English, Hindi, or Tanglish. AI only prefills your editable details — cited rules verify what you must carry.
          </p>

          {/* Service Selector */}
          <div>
            <span className="block text-xs font-semibold text-slate-600">
              Select one or more certificates:
            </span>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(['income', 'community', 'nativity'] as CertificateType[]).map((cert) => {
                const active = certificateTypes.includes(cert)
                const meta = CERT_LABELS[cert]
                return (
                  <button
                    key={cert}
                    type="button"
                    onClick={() => toggleCert(cert)}
                    aria-pressed={active}
                    className={
                      'rounded-xl border px-3 py-2 text-left text-xs transition sm:text-center ' +
                      (active
                        ? 'border-[#0A4A44] bg-[#0A4A44] text-white shadow-xs'
                        : 'border-[#E2DDD2] bg-white text-slate-800 hover:border-[#0A4A44]/40 hover:bg-[#F1EDE4]')
                    }
                  >
                    <span className="block font-semibold">{locale === 'ta' ? meta.ta : meta.en}</span>
                    <span className={'mt-0.5 block text-[11px] ' + (active ? 'text-teal-200' : 'text-slate-500')}>
                      {meta.code}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Grounded Editorial Trust Strip */}
          <div className="grid grid-cols-1 gap-3 divide-y divide-[#E2DDD2] border-t border-[#E2DDD2] pt-4 text-xs text-slate-700 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-y-0 sm:pt-5">
            <div className="sm:pr-3">
              <span className="block font-semibold text-slate-900">4 Languages + Voice</span>
              <span className="mt-0.5 block text-slate-600">Tamil, English, Hindi, Tanglish</span>
            </div>
            <div className="pt-2 sm:px-3 sm:pt-0">
              <span className="block font-semibold text-slate-900">Cited Rules Only</span>
              <span className="mt-0.5 block text-slate-600">AI prefills only; never guesses</span>
            </div>
            <div className="pt-2 sm:pl-3 sm:pt-0">
              <span className="block font-semibold text-slate-900">Zero PII Stored</span>
              <span className="mt-0.5 block text-slate-600">No Aadhaar, OTP, or uploads</span>
            </div>
          </div>
        </div>

        {/* Right: Deep Civic Teal AI Intake Studio */}
        <div className="civic-studio-grid min-w-0 rounded-2xl border border-[#073834] p-5 text-white shadow-lg sm:p-6 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-white sm:text-lg">
              {t('intake.heading')}
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {healthQuery.data ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  <span
                    className={`size-2 rounded-full ${
                      healthQuery.data.checks.llm_configured ? 'bg-teal-300' : 'bg-amber-300'
                    }`}
                  />
                  {healthQuery.data.checks.llm_configured
                    ? `Adaption (.env) · ${healthQuery.data.checks.llm_model}`
                    : 'Lexicon fallback'}
                </span>
              ) : null}
              <span className="rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-semibold text-teal-100">
                AI prefills only · Rules decide
              </span>
            </div>
          </div>

          <textarea
            rows={3}
            value={freeText}
            onChange={(e) => setFreeText(e.target.value)}
            placeholder={t('intake.placeholder')}
            className="mt-4 w-full rounded-xl border border-white/20 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-teal-300 focus:outline-none"
          />

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={extractMutation.isPending || freeText.trim().length < 2}
              onClick={() => extractMutation.mutate(freeText)}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-300 px-4 py-2 text-sm font-bold text-[#062D2A] transition hover:bg-teal-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <SparklesIcon className="size-4" />
              {extractMutation.isPending ? t('intake.analyzing') : t('intake.analyze')}
            </button>

            <button
              type="button"
              onClick={handleVoiceToggle}
              disabled={!speechSupported}
              title={speechSupported ? undefined : t('intake.voiceUnsupported')}
              className={
                'inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-semibold transition ' +
                (listening
                  ? 'border-red-300 bg-red-600 text-white'
                  : 'border-white/25 bg-white/10 text-white hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50')
              }
            >
              <MicIcon className="size-4" />
              {listening ? t('intake.voiceStop') : t('intake.voiceStart')}
            </button>

            {freeText ? (
              <button
                type="button"
                onClick={() => {
                  setFreeText('')
                  setIntakeMeta(null)
                }}
                className="ml-auto text-xs font-medium text-teal-100/80 hover:text-white"
              >
                Clear
              </button>
            ) : null}
          </div>

          {!speechSupported ? (
            <p className="mt-2 text-xs text-teal-100/80">{t('intake.voiceUnsupported')}</p>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-medium text-teal-100">{t('intake.samplesLabel')}</span>
            {SAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  setFreeText(sample.text)
                  extractMutation.mutate(sample.text)
                }}
                className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-white transition hover:bg-white hover:text-[#0A4A44]"
              >
                {sample.label}
              </button>
            ))}
          </div>

          {extractMutation.isError ? (
            <p className="mt-3 rounded-xl border border-red-300/40 bg-red-950/60 px-3.5 py-2 text-xs text-red-100">
              Could not analyze input: {extractMutation.error.message}
            </p>
          ) : null}

          {intakeMeta ? (
            <div className="mt-4 rounded-xl border border-white/20 bg-white/10 p-3.5 text-xs text-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-teal-200">
                  {intakeMeta.provider === 'adaption'
                    ? `Adaption AI (${intakeMeta.model})`
                    : 'Deterministic lexicon parser'}
                </span>
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-medium text-white">
                  {intakeMeta.detected_language.toUpperCase()}
                </span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-teal-50">{intakeMeta.plain_summary}</p>
              {intakeMeta.pii_scrubbed ? (
                <p className="mt-1.5 font-semibold text-amber-200">
                  ID or phone digits were automatically scrubbed and never stored.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>

      {/* Architectural 3-Step Workflow Strip */}
      <section className="grid divide-y divide-[#E2DDD2] rounded-2xl border border-[#E2DDD2] bg-white lg:grid-cols-3 lg:divide-x lg:divide-y-0">
        <div className="flex items-start gap-3.5 p-5">
          <SparklesIcon className="mt-0.5 size-5 shrink-0 text-[#0A4A44]" />
          <div>
            <h2 className="text-sm font-bold text-slate-900">Verify circumstances once</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Confirm occupation, income band, community, or nativity details and mark papers you already hold.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3.5 p-5">
          <DocumentCheckIcon className="mt-0.5 size-5 shrink-0 text-[#0A4A44]" />
          <div>
            <h2 className="text-sm font-bold text-slate-900">Inspect cited rule requirements</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Every requirement maps to a versioned rule pack and public portal source. Unanswered facts stay clarified, never guessed.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3.5 p-5">
          <RefreshIcon className="mt-0.5 size-5 shrink-0 text-[#0A4A44]" />
          <div>
            <h2 className="text-sm font-bold text-slate-900">Check counter before leaving</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Compare online CAN filing vs participating centres, send PII-free WhatsApp checks, and recheck right before travel.
            </p>
          </div>
        </div>
      </section>

      {/* Main 12-Col Workspace */}
      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 space-y-8 lg:col-span-8">
          {/* Circumstance Profile */}
          <section className="civic-surface rounded-2xl p-6">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#F1EDE4] pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{t('profile.heading')}</h2>
                <p className="mt-0.5 text-xs text-slate-600">{t('profile.privacyNote')}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F7F5EF] px-3 py-1 text-xs font-medium text-slate-700">
                <LockIcon className="size-3.5 text-[#0A4A44]" /> Zero PII stored
              </span>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {ENUM_OPTIONS.map((field) => {
                const currentVal = (profile[field.key] as string | null) ?? ''
                const isRelevant =
                  !field.relevantTo || field.relevantTo.some((c) => certificateTypes.includes(c))
                return (
                  <label
                    key={field.key}
                    className={`block text-sm ${isRelevant ? '' : 'opacity-65'}`}
                  >
                    <span className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>{field.label}</span>
                      {isRelevant && field.relevantTo ? (
                        <span className="text-[10px] font-semibold text-[#0A4A44]">ACTIVE</span>
                      ) : null}
                    </span>
                    <select
                      value={currentVal}
                      onChange={(e) =>
                        updateProfileField(
                          field.key,
                          (e.target.value || null) as CitizenProfile[typeof field.key],
                        )
                      }
                      className="mt-1 block w-full rounded-lg border border-[#E2DDD2] bg-[#F7F5EF] px-3 py-2 text-sm text-slate-900 focus:border-[#0A4A44] focus:bg-white focus:outline-none"
                    >
                      <option value="">Not specified (Unknown)</option>
                      {field.options.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )
              })}
            </div>

            {/* Categorized Document Inventory */}
            <div className="mt-6 space-y-4 border-t border-[#F1EDE4] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">
                  Documents you already hold (names only)
                </span>
                <span className="tabular-nums text-xs font-semibold text-[#0A4A44]">
                  {profile.documents_held.length} checked
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                {DOC_GROUPS.map((group) => {
                  const groupDocs = group.ids.map((id) => docById[id]).filter(Boolean)
                  if (groupDocs.length === 0) return null
                  return (
                    <div key={group.title} className="rounded-xl border border-[#E2DDD2] bg-[#FAF9F5] p-3.5">
                      <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        {group.title}
                      </span>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {groupDocs.map((doc) => {
                          const checked = profile.documents_held.includes(doc.id)
                          return (
                            <button
                              key={doc.id}
                              type="button"
                              onClick={() => toggleDocumentHeld(doc.id)}
                              aria-pressed={checked}
                              className={
                                'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ' +
                                (checked
                                  ? 'border-[#0A4A44] bg-[#E7F4F1] text-[#0A4A44]'
                                  : 'border-[#E2DDD2] bg-white text-slate-700 hover:bg-[#F1EDE4]')
                              }
                            >
                              <span>{checked ? '✓' : '+'}</span>
                              <span>{locale === 'ta' ? doc.name_ta : doc.name_en}</span>
                              {doc.is_identity ? (
                                <LockIcon className="size-3 text-slate-400" aria-label="ID document" />
                              ) : null}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </section>

          {/* Deterministic Checklist Ledger */}
          <section className="civic-surface rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1EDE4] pb-4">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <DocumentCheckIcon className="size-5 text-[#0A4A44]" />
                {t('checklist.heading')}
              </h2>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E2DDD2] bg-[#F7F5EF] px-3 py-1.5 text-xs font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={allowDraft}
                  onChange={(e) => setAllowDraft(e.target.checked)}
                  className="accent-[#0A4A44]"
                />
                {t('checklist.draftToggle')}
              </label>
            </div>

            {previewQuery.isPending ? (
              <div className="mt-4 space-y-2.5">
                <div className="h-14 animate-pulse rounded-xl bg-[#F1EDE4]" />
                <div className="h-28 animate-pulse rounded-xl bg-[#F1EDE4]" />
              </div>
            ) : null}

            <div className="mt-5 space-y-6">
              {results.map((res) => (
                <div key={res.certificate_type} className="rounded-xl border border-[#E2DDD2] bg-[#FAF9F5] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E3D8] pb-3">
                    <div>
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {locale === 'ta'
                          ? CERT_LABELS[res.certificate_type].ta
                          : CERT_LABELS[res.certificate_type].en}{' '}
                        <span className="font-sans text-xs font-medium text-slate-500">
                          ({CERT_LABELS[res.certificate_type].code})
                        </span>
                      </h3>
                      {res.ruleset ? (
                        <p className="mt-0.5 font-mono text-[11px] text-slate-600">
                          pack {res.ruleset.version} · {res.ruleset.checksum.slice(0, 18)}…
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={
                          'rounded-full px-2.5 py-0.5 text-xs font-semibold ' +
                          (res.disclosures.verified_rules
                            ? 'bg-[#E7F4F1] text-[#0A4A44]'
                            : 'bg-amber-100 text-amber-900')
                        }
                      >
                        {res.disclosures.verified_rules ? 'VERIFIED PACK' : 'DRAFT · UNVERIFIED'}
                      </span>
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-[#E2DDD2]">
                        AI generated: No
                      </span>
                    </div>
                  </div>

                  {res.status !== 'ok' ? (
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-950">
                      <p className="font-medium">{res.message ?? t('checklist.noVerified')}</p>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-5">
                      {res.questions.length > 0 ? (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-950">
                            <AlertTriangleIcon className="size-4 text-amber-700" />
                            Answer to resolve uncertain items ({res.questions.length})
                          </p>
                          <div className="mt-3 space-y-3">
                            {res.questions.map((q) => {
                              const fieldMeta = ENUM_OPTIONS.find((f) => f.key === q.field)
                              return (
                                <div key={q.field} className="text-xs">
                                  <p className="font-semibold text-slate-900">
                                    {locale === 'ta' ? q.question_ta : q.question_en}
                                  </p>
                                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                                    {(fieldMeta?.options ?? q.options.map((o) => ({ value: o, label: o }))).map(
                                      (opt) => (
                                        <button
                                          key={opt.value}
                                          type="button"
                                          onClick={() =>
                                            updateProfileField(
                                              q.field as keyof Omit<CitizenProfile, 'documents_held'>,
                                              opt.value as never,
                                            )
                                          }
                                          className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 transition hover:border-[#0A4A44] hover:bg-[#E7F4F1]"
                                        >
                                          {opt.label}
                                        </button>
                                      ),
                                    )}
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      ) : null}

                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                          {t('checklist.mandatory')}
                        </h4>
                        <div className="mt-2 divide-y divide-[#F1EDE4] overflow-hidden rounded-xl border border-[#E2DDD2] bg-white">
                          {res.requirements
                            .filter((r) => r.group_id === null)
                            .map((item) => {
                              const held = profile.documents_held.includes(item.document_id)
                              return (
                                <div key={item.document_id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                                  <div className="flex items-start gap-3">
                                    <input
                                      type="checkbox"
                                      checked={held}
                                      onChange={() => toggleDocumentHeld(item.document_id)}
                                      aria-label={`Mark ${item.name_en} as held`}
                                      className="mt-1 size-4 accent-[#0A4A44]"
                                    />
                                    <div>
                                      <p className="text-sm font-semibold text-slate-900">
                                        {locale === 'ta' ? item.name_ta : item.name_en}
                                        {item.frequency ? (
                                          <span className="ml-2 rounded bg-[#F7F5EF] px-2 py-0.5 text-xs font-medium text-slate-600">
                                            {item.frequency.replace(/_/g, ' ')}
                                          </span>
                                        ) : null}
                                      </p>
                                      {item.note_en ? (
                                        <p className="mt-0.5 text-xs text-slate-600">
                                          {locale === 'ta' && item.note_ta ? item.note_ta : item.note_en}
                                        </p>
                                      ) : null}
                                      <CitationDrawer item={item} />
                                    </div>
                                  </div>
                                  <span
                                    className={
                                      'rounded-full px-2.5 py-0.5 text-xs font-semibold ' +
                                      (held
                                        ? 'bg-[#E7F4F1] text-[#0A4A44]'
                                        : 'bg-[#F7F5EF] text-slate-700')
                                    }
                                  >
                                    {held ? 'Held ✓' : item.level}
                                  </span>
                                </div>
                              )
                            })}
                        </div>
                      </div>

                      {res.groups.length > 0 ? (
                        <div>
                          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                            {t('checklist.alternatives')}
                          </h4>
                          <div className="mt-2 space-y-2.5">
                            {res.groups.map((grp) => {
                              const members = res.requirements.filter((r) => r.group_id === grp.group_id)
                              if (members.length === 0) return null
                              return (
                                <div key={grp.group_id} className="rounded-xl border border-[#E2DDD2] bg-white p-4">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-800">
                                      {grp.group_id.replace(/^(inc|com|nat)_/, '').replace(/_/g, ' ')} (any 1)
                                    </span>
                                    <span
                                      className={
                                        'rounded-full px-2.5 py-0.5 text-xs font-semibold ' +
                                        (grp.satisfied_by_profile
                                          ? 'bg-[#E7F4F1] text-[#0A4A44]'
                                          : 'bg-amber-100 text-amber-900')
                                      }
                                    >
                                      {grp.satisfied_by_profile ? 'Satisfied ✓' : 'Choose 1'}
                                    </span>
                                  </div>
                                  <div className="mt-2.5 flex flex-wrap gap-2">
                                    {members.map((m) => {
                                      const held = profile.documents_held.includes(m.document_id)
                                      return (
                                        <button
                                          key={m.document_id}
                                          type="button"
                                          onClick={() => toggleDocumentHeld(m.document_id)}
                                          className={
                                            'rounded-lg border px-3 py-1.5 text-xs font-medium transition ' +
                                            (held
                                              ? 'border-[#0A4A44] bg-[#0A4A44] text-white'
                                              : 'border-[#E2DDD2] bg-[#F7F5EF] text-slate-800 hover:bg-[#EFECE4]')
                                          }
                                        >
                                          {held ? '✓ ' : ''}
                                          {locale === 'ta' ? m.name_ta : m.name_en}
                                        </button>
                                      )
                                    })}
                                  </div>
                                  <CitationDrawer item={members[0]} />
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      ) : null}

                      {res.uncertain_requirements.length > 0 ? (
                        <div>
                          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                            {t('checklist.uncertain')}
                          </h4>
                          <ul className="mt-2 space-y-1.5">
                            {res.uncertain_requirements.map((u) => {
                              const doc = docById[u.document_id]
                              return (
                                <li
                                  key={u.document_id}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-amber-300 bg-amber-50/70 px-3.5 py-2 text-xs text-slate-900"
                                >
                                  <span className="font-medium">
                                    {locale === 'ta' ? u.name_ta : (doc?.name_en ?? u.name_en)}
                                  </span>
                                  <span className="text-amber-900">
                                    Depends on: {u.unresolved_fields.join(', ')}
                                  </span>
                                </li>
                              )
                            })}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Sticky Readiness & Online Feasibility Rail */}
        <aside className="min-w-0 space-y-6 lg:sticky lg:top-32 lg:col-span-4">
          <section className="civic-surface rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Checklist readiness</h2>
              <span className="tabular-nums text-sm font-bold text-[#0A4A44]">
                {readiness.ready} / {readiness.total}
              </span>
            </div>
            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#F1EDE4]">
              <div
                className="h-full rounded-full bg-[#0A4A44] transition-all duration-200"
                style={{ width: `${readinessPct}%` }}
              />
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
              {readinessPct === 100 && readiness.total > 0
                ? 'All core documents and alternative proof groups are checked.'
                : 'Check items in your inventory to confirm full counter readiness.'}
            </p>
          </section>

          <section className="civic-surface rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">{t('checklist.aiGuide')}</h2>
              {aiGuide ? (
                <button
                  type="button"
                  onClick={() => handleReadAloud(aiGuide.text)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2DDD2] bg-[#F7F5EF] px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-[#EFECE4]"
                >
                  <VolumeIcon className="size-3.5" />
                  {speaking ? t('intake.stopReading') : t('intake.readAloud')}
                </button>
              ) : null}
            </div>
            {aiGuide ? (
              <div className="mt-3 text-sm leading-relaxed text-slate-800">
                <p>{aiGuide.text}</p>
                <p className="mt-2 text-[11px] text-slate-500">
                  {aiGuide.provider} ({aiGuide.model}) · Strictly reflects rules
                </p>
              </div>
            ) : (
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Get a plain-language summary of these exact checklist items and the VAO → RI → Tahsildar flow in {locale}.
              </p>
            )}
            <button
              type="button"
              disabled={results.length === 0 || explainMutation.isPending}
              onClick={() => explainMutation.mutate(results)}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#0A4A44] bg-white px-3.5 py-2 text-xs font-semibold text-[#0A4A44] transition hover:bg-[#E7F4F1] disabled:opacity-50"
            >
              <SparklesIcon className="size-3.5" />
              {explainMutation.isPending ? 'Generating guide...' : t('checklist.refreshGuide')}
            </button>
          </section>

          <section className="civic-surface rounded-2xl p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ShieldCheckIcon className="size-4 text-[#0A4A44]" />
              {t('feasibility.heading')}
            </h2>
            <p className="mt-1 tabular-nums text-xs text-slate-600">
              Official charge: ₹60 · Govt SLA: 7–15 working days
            </p>

            <div className="mt-3.5 space-y-2">
              {(
                [
                  ['has_can_number', 'Have CAN registration?'],
                  ['has_aadhaar_mobile_otp', 'Mobile linked for OTP?'],
                  ['can_scan_upload_docs', 'Can scan (<200KB PDF)?'],
                  ['has_digital_payment', 'UPI / Netbanking ready?'],
                ] as const
              ).map(([field, label]) => {
                const val = feasibilityInput[field]
                return (
                  <div key={field} className="flex items-center justify-between gap-2 rounded-lg bg-[#F7F5EF] px-3 py-2">
                    <span className="text-xs font-medium text-slate-800">{label}</span>
                    <div className="flex gap-1">
                      {[
                        { v: true, txt: 'Yes' },
                        { v: false, txt: 'No' },
                        { v: null, txt: '?' },
                      ].map((opt) => (
                        <button
                          key={String(opt.v)}
                          type="button"
                          onClick={() =>
                            setFeasibilityInput((prev) => ({ ...prev, [field]: opt.v }))
                          }
                          className={
                            'rounded px-2 py-0.5 text-xs font-semibold transition ' +
                            (val === opt.v
                              ? 'bg-[#0A4A44] text-white'
                              : 'bg-white text-slate-700 hover:bg-[#EFECE4]')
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
              <div className="mt-4 rounded-xl border border-[#E2DDD2] bg-[#FAF9F5] p-3.5 text-xs">
                <div className="flex items-center gap-1.5 font-bold uppercase text-slate-900">
                  {feasibilityQuery.data.verdict === 'online_eligible' ? (
                    <CheckCircleIcon className="size-4 text-[#0A4A44]" />
                  ) : (
                    <AlertTriangleIcon className="size-4 text-amber-700" />
                  )}
                  <span>{feasibilityQuery.data.verdict.replace(/_/g, ' ')}</span>
                </div>
                <p className="mt-1.5 leading-relaxed text-slate-700">
                  {locale === 'ta'
                    ? feasibilityQuery.data.next_step_ta
                    : feasibilityQuery.data.next_step_en}
                </p>
                {feasibilityQuery.data.verdict === 'online_eligible' ? (
                  <a
                    href={feasibilityQuery.data.portal_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#0A4A44] bg-white px-3 py-2 text-xs font-semibold text-[#0A4A44] hover:bg-[#E7F4F1]"
                  >
                    Open tnesevai.tn.gov.in <ExternalLinkIcon className="size-3.5" />
                  </a>
                ) : null}
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => navigate('/centres')}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0A4A44] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#073834]"
            >
              <span>{t('feasibility.ctaCentres')}</span>
              <ArrowRightIcon className="size-4" />
            </button>
          </section>
        </aside>
      </div>
    </div>
  )
}
