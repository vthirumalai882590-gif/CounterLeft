import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'

import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckIcon,
  HomePinIcon,
  LockIcon,
  MicIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StopCircleIcon,
  UsersIcon,
  WalletRupeeIcon,
} from '../components/Icons'
import { api, type CertificateType } from '../lib/api'
import { CERT_META } from '../lib/humanize'
import { useI18n } from '../lib/i18n/I18nProvider'
import { createSpeechRecognizer, isSpeechInputSupported } from '../lib/speech'
import { useToast } from '../lib/toast'
import { useWorkspace } from '../lib/workspace'

const SAMPLE_PROMPTS = [
  {
    label: 'Tanglish · Income',
    text: 'enakku scholarship-ku income certificate venum, daily wage worker, ration card irukku',
  },
  {
    label: 'தமிழ் · Community',
    text: 'எனக்கு கல்வி உதவித்தொகைக்கு சாதிச் சான்றிதழ் வேண்டும், MBC பிரிவு, குடும்ப அட்டை உள்ளது',
  },
  {
    label: 'हिन्दी · Income',
    text: 'मुझे छात्रवृत्ति के लिए आय प्रमाणपत्र चाहिए, मैं छात्र हूँ और मेरे पास राशन कार्ड है',
  },
  {
    label: 'English · Nativity',
    text: 'I need a nativity certificate, born in Tamil Nadu, living here since birth with birth certificate and ration card',
  },
]

const CERT_ICONS: Record<CertificateType, typeof WalletRupeeIcon> = {
  income: WalletRupeeIcon,
  community: UsersIcon,
  nativity: HomePinIcon,
}

export function ServiceSelectionPage() {
  const { locale, t } = useI18n()
  const navigate = useNavigate()
  const { notify } = useToast()
  const {
    certificateTypes,
    setCertificateTypes,
    profile,
    setProfile,
  } = useWorkspace()

  const [freeText, setFreeText] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)
  const [listening, setListening] = useState(false)
  const [intakeFeedback, setIntakeFeedback] = useState<{
    summary: string
    piiScrubbed: boolean
  } | null>(null)

  const recognizerRef = useRef<ReturnType<typeof createSpeechRecognizer>>(null)
  const speechSupported = isSpeechInputSupported()

  const extractMutation = useMutation({
    mutationFn: (text: string) => api.extractIntake({ text, locale }),
    onSuccess: (data) => {
      setValidationError(null)
      if (data.certificate_types.length > 0) {
        setCertificateTypes(data.certificate_types)
      }
      setProfile({
        ...data.profile,
        documents_held: Array.from(
          new Set([...profile.documents_held, ...data.profile.documents_held]),
        ),
      })
      setIntakeFeedback({
        summary: data.plain_summary,
        piiScrubbed: data.pii_scrubbed,
      })
      notify('Details pre-filled from your description. Reviewing your personalized checklist.')
      navigate('/documents')
    },
  })

  function toggleCert(cert: CertificateType) {
    if (certificateTypes.includes(cert)) {
      if (certificateTypes.length === 1) return
      setCertificateTypes(certificateTypes.filter((c) => c !== cert))
    } else {
      setCertificateTypes([...certificateTypes, cert])
    }
  }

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
        setValidationError(null)
      },
      () => setListening(false),
    )
    if (!rec) return
    recognizerRef.current = rec
    setListening(true)
    rec.start()
  }

  function handleGenerateChecklist() {
    const trimmed = freeText.trim()
    if (trimmed.length === 0) {
      navigate('/documents')
      return
    }
    if (trimmed.length < 3) {
      setValidationError('Please enter a few words describing your requirement, or clear text to continue directly.')
      return
    }
    setValidationError(null)
    extractMutation.mutate(trimmed)
  }

  return (
    <div className="space-y-8 panel-enter">
      {/* Focused Header & Service Selection */}
      <section className="space-y-5">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-4xl">
            {t('home.heading')}
          </h1>
          <p className="mt-2 text-base leading-relaxed text-slate-600">
            {t('home.subtext')}
          </p>
        </div>

        {/* Interactive Certificate Cards */}
        <div className="grid gap-4 md:grid-cols-3">
          {(['income', 'community', 'nativity'] as CertificateType[]).map((cert) => {
            const active = certificateTypes.includes(cert)
            const meta = CERT_META[cert]
            const Icon = CERT_ICONS[cert]
            const title = meta[locale] ?? meta.en

            return (
              <button
                key={cert}
                type="button"
                onClick={() => toggleCert(cert)}
                aria-pressed={active}
                className={
                  'touch-btn group relative flex flex-col justify-between rounded-2xl border p-5 text-left transition-all ' +
                  (active
                    ? 'border-emerald-700 bg-emerald-50/75 shadow-sm ring-2 ring-emerald-700/15'
                    : 'border-slate-200 bg-white hover:border-emerald-500/60 hover:shadow-sm')
                }
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={
                        'flex size-12 items-center justify-center rounded-xl transition-colors ' +
                        (active
                          ? 'bg-emerald-700 text-white'
                          : 'bg-emerald-50 text-emerald-700 group-hover:bg-emerald-100')
                      }
                    >
                      <Icon className="size-6" />
                    </span>

                    <span
                      className={
                        'inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ' +
                        (active
                          ? 'bg-emerald-700 text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-600')
                      }
                    >
                      {active ? (
                        <>
                          <CheckIcon className="size-3.5" />
                          <span>Selected</span>
                        </>
                      ) : (
                        <span>Select</span>
                      )}
                    </span>
                  </div>

                  <h2 className="mt-4 text-lg font-bold text-slate-900">
                    {title}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {meta.desc[locale]}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 text-xs font-medium text-slate-600">
                  <span className="tabular-nums font-semibold text-emerald-800">
                    Official fee: ₹{meta.feeInr}
                  </span>
                  <span>{meta.timeline[locale]}</span>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* AI-Powered Multilingual Voice & Transcription Intake */}
      <section className="civic-surface rounded-2xl p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
              {t('intake.heading')}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Speak or type freely in Tamil, English, Hindi, or Tanglish — AI pre-fills your details so you do not have to search forms manually.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900">
            <ShieldCheckIcon className="size-3.5 text-emerald-700" />
            AI prefills only · Rules decide
          </span>
        </div>

        {/* Voice Controls + Animated Waveform */}
        <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleVoiceToggle}
                disabled={!speechSupported}
                aria-pressed={listening}
                title={speechSupported ? undefined : t('intake.voiceUnsupported')}
                className={
                  'touch-btn inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold shadow-xs ' +
                  (listening
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-emerald-700 text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50')
                }
              >
                {listening ? <StopCircleIcon className="size-5" /> : <MicIcon className="size-5" />}
                <span>{listening ? t('intake.voiceStop') : t('intake.voiceStart')}</span>
              </button>

              {listening ? (
                <div className="flex items-center gap-2.5" aria-live="polite">
                  <div className="flex h-7 items-center gap-1" aria-hidden="true">
                    {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
                      <span
                        key={idx}
                        className="voice-bar w-1 rounded-full bg-emerald-700"
                        style={{
                          height: `${14 + ((idx * 7) % 14)}px`,
                          animationDelay: `${idx * 90}ms`,
                        }}
                      />
                    ))}
                  </div>
                  <span className="text-sm font-medium text-emerald-900">
                    {t('intake.voiceListening')}
                  </span>
                </div>
              ) : (
                <span className="text-sm text-slate-600">
                  {speechSupported
                    ? 'Tap microphone to dictate, then review or edit below.'
                    : t('intake.voiceUnsupported')}
                </span>
              )}
            </div>

            {freeText ? (
              <button
                type="button"
                onClick={() => {
                  setFreeText('')
                  setValidationError(null)
                  setIntakeFeedback(null)
                }}
                className="text-sm font-semibold text-slate-600 hover:text-slate-900 hover:underline"
              >
                Clear text
              </button>
            ) : null}
          </div>

          <label htmlFor="citizen-intake-textarea" className="mt-4 block text-sm font-semibold text-slate-800">
            Editable transcription / request summary
          </label>
          <textarea
            id="citizen-intake-textarea"
            rows={3}
            value={freeText}
            onChange={(e) => {
              setFreeText(e.target.value)
              if (validationError) setValidationError(null)
            }}
            placeholder={t('intake.placeholder')}
            aria-invalid={Boolean(validationError)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
          />

          {validationError ? (
            <p role="alert" className="mt-2 flex items-center gap-1.5 text-sm font-medium text-red-700">
              <AlertTriangleIcon className="size-4 shrink-0" />
              <span>{validationError}</span>
            </p>
          ) : null}

          {extractMutation.isError ? (
            <p role="alert" className="mt-2 flex items-center gap-1.5 text-sm font-medium text-red-700">
              <AlertTriangleIcon className="size-4 shrink-0" />
              <span>Could not understand request: {extractMutation.error.message}. You can continue directly to answer questions manually.</span>
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs sm:text-sm">
            <span className="font-semibold text-slate-600">{t('intake.samplesLabel')}</span>
            {SAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  setFreeText(sample.text)
                  setValidationError(null)
                }}
                className="min-h-10 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 font-medium text-slate-700 transition hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-900"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        {intakeFeedback ? (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
            <p className="font-semibold">{intakeFeedback.summary}</p>
            {intakeFeedback.piiScrubbed ? (
              <p className="mt-1 font-medium text-amber-900">
                Any ID or phone digits were automatically removed and never stored.
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Bottom Primary CTA + Privacy Reassurance */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <LockIcon className="size-4 shrink-0 text-emerald-700" />
            <span>Zero Aadhaar numbers, OTPs, passwords, or uploads collected.</span>
          </div>

          <div className="flex w-full flex-wrap items-center justify-end gap-3 sm:w-auto">
            <button
              type="button"
              onClick={() => navigate('/documents')}
              className="touch-btn inline-flex flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 sm:flex-none"
            >
              Skip text &amp; Continue
            </button>

            <button
              type="button"
              disabled={extractMutation.isPending}
              onClick={handleGenerateChecklist}
              className="touch-btn-lg inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 py-3.5 text-base font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
            >
              <SparklesIcon className="size-5" />
              <span>{extractMutation.isPending ? t('intake.analyzing') : t('intake.analyze')}</span>
              <ArrowRightIcon className="size-5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
