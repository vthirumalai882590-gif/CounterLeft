import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import {
  CheckCircleIcon,
  CheckIcon,
  DocumentCheckIcon,
  MapPinIcon,
  RefreshIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StopCircleIcon,
  UsersIcon,
  VolumeIcon,
} from './Icons'
import { useI18n } from '../lib/i18n/I18nProvider'
import { speakText, stopSpeaking } from '../lib/speech'
import { useToast } from '../lib/toast'
import { type FamilyRelation, useWorkspace } from '../lib/workspace'

const FAMILY_RELATIONS: { value: FamilyRelation; label: string; ta: string }[] = [
  { value: 'parent_elder', label: 'Parent / Senior Citizen', ta: 'பெற்றோர் / மூத்த குடிமக்கள்' },
  { value: 'student_child', label: 'Student / Son / Daughter', ta: 'மாணவர் / மகன் / மகள்' },
  { value: 'spouse_relative', label: 'Spouse / Family Relative', ta: 'துணைவர் / உறவினர்' },
  { value: 'community_elder', label: 'Assisted Community Member', ta: 'உதவி பெறும் குடிமகன்' },
]

const STEP_VOICE_SCRIPTS = [
  'Step 1: Choose the Tamil Nadu certificate you need — Income, Community, or Nativity. Or tap Speak Now to explain your need in Tamil, English, Hindi, or Tanglish.',
  'Step 2: Answer the quick profile questions relevant to your certificate, check the documents you already hold, and see what else to carry before visiting.',
  'Step 3: Pick an open participating e-Sevai centre in your taluk with confirmed operator availability, short queue wait, and standard sixty rupee official fee.',
  'Step 4: Run your Before You Leave check to confirm departure time, live centre status, hardware readiness, and complete your visit checklist.',
]

export function CitizenStepper() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { locale, t } = useI18n()
  const { notify } = useToast()
  const {
    checklistStats,
    easyMode,
    familyAssisted,
    familyRelation,
    setFamilyRelation,
    familyConsentConfirmed,
    setFamilyConsentConfirmed,
    certificateTypes,
    selectedCentreId,
  } = useWorkspace()

  const [speakingStep, setSpeakingStep] = useState(false)

  const currentIdx = pathname.startsWith('/recheck')
    ? 3
    : pathname.startsWith('/centres')
      ? 2
      : pathname.startsWith('/documents')
        ? 1
        : 0

  const steps = [
    {
      index: 0,
      to: '/',
      label: t('step.service'),
      shortLabel: t('step.serviceShort'),
      Icon: SparklesIcon,
      done: certificateTypes.length > 0 && currentIdx > 0,
    },
    {
      index: 1,
      to: '/documents',
      label: t('step.documents'),
      shortLabel: t('step.documentsShort'),
      Icon: DocumentCheckIcon,
      done: checklistStats.isFullyReady && currentIdx > 1,
    },
    {
      index: 2,
      to: '/centres',
      label: t('step.centres'),
      shortLabel: t('step.centresShort'),
      Icon: MapPinIcon,
      done: Boolean(selectedCentreId) && currentIdx > 2,
    },
    {
      index: 3,
      to: '/recheck',
      label: t('step.recheck'),
      shortLabel: t('step.recheckShort'),
      Icon: RefreshIcon,
      done: false,
    },
  ]

  function toggleVoiceStep() {
    if (speakingStep) {
      stopSpeaking()
      setSpeakingStep(false)
      return
    }
    setSpeakingStep(true)
    speakText(STEP_VOICE_SCRIPTS[currentIdx], locale, () => setSpeakingStep(false))
  }

  return (
    <div className="space-y-4">
      {/* Guided 4-Step Progress Indicator */}
      <nav aria-label="Citizen workflow progress" className="civic-surface rounded-2xl p-3 sm:p-4">
        <ol className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
          {steps.map((step) => {
            const isCurrent = currentIdx === step.index
            const Icon = step.Icon
            return (
              <li key={step.to}>
                <button
                  type="button"
                  onClick={() => navigate(step.to)}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={
                    'touch-btn flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all ' +
                    (isCurrent
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-950 shadow-xs ring-2 ring-emerald-600/15'
                      : step.done
                        ? 'border-emerald-200 bg-white text-emerald-900 hover:bg-emerald-50/60'
                        : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100')
                  }
                >
                  <span
                    className={
                      'flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ' +
                      (isCurrent
                        ? 'bg-emerald-700 text-white'
                        : step.done
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700')
                    }
                  >
                    {step.done ? <CheckIcon className="size-4" /> : step.index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold sm:text-[15px]">
                      {easyMode ? step.shortLabel : step.label}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                      <Icon className="size-3.5 shrink-0" />
                      <span className="truncate">
                        {isCurrent
                          ? 'Current step'
                          : step.done
                            ? 'Completed'
                            : `Step ${step.index + 1} of 4`}
                      </span>
                    </span>
                  </div>
                </button>
              </li>
            )
          })}
        </ol>
      </nav>

      {/* Easy View Pictorial & Voice Aid Strip */}
      {easyMode ? (
        <section
          aria-label="Easy View pictorial guide and voice guidance"
          className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 sm:p-5 panel-enter"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircleIcon className="size-6 shrink-0 text-emerald-800" />
              <div>
                <h2 className="text-base font-bold text-emerald-950">
                  Easy View Active — Simple Pictorial Guide
                </h2>
                <p className="text-sm text-emerald-900">
                  Larger text, simplified labels, and step-by-step voice help.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleVoiceStep}
              className="touch-btn inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
            >
              {speakingStep ? (
                <>
                  <StopCircleIcon className="size-5" />
                  <span>{t('intake.stopReading')}</span>
                </>
              ) : (
                <>
                  <VolumeIcon className="size-5" />
                  <span>Listen to Step {currentIdx + 1}</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-white p-3">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                <DocumentCheckIcon className="size-6" />
              </div>
              <p className="text-sm font-semibold text-slate-900">
                1. Keep photo &amp; paper copies ready
              </p>
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-white p-3">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                <MapPinIcon className="size-6" />
              </div>
              <p className="text-sm font-semibold text-slate-900">
                2. Pick a nearby Green Open centre (₹60)
              </p>
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-white p-3">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                <ShieldCheckIcon className="size-6" />
              </div>
              <p className="text-sm font-semibold text-slate-900">
                3. Check “Ready to Leave” first
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {/* Family-Assisted Mode Context & Consent Bar */}
      {familyAssisted ? (
        <section
          aria-label="Family-Assisted Mode context and consent"
          className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs panel-enter"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                <UsersIcon className="size-5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">Family-Assisted Preparation</span>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
                    Zero PII Stored
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                  Preparing on behalf of a relative or elder without saving names, phone numbers, or Aadhaar IDs.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-semibold text-slate-700 sm:text-sm">
                <span className="sr-only">Applying for</span>
                <select
                  value={familyRelation}
                  onChange={(e) => {
                    setFamilyRelation(e.target.value as FamilyRelation)
                    notify('Updated assisted applicant group')
                  }}
                  aria-label="Relationship of assisted applicant"
                  className="min-h-11 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900"
                >
                  {FAMILY_RELATIONS.map((rel) => (
                    <option key={rel.value} value={rel.value}>
                      {locale === 'ta' ? rel.ta : rel.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 sm:text-sm">
                <input
                  type="checkbox"
                  checked={familyConsentConfirmed}
                  onChange={(e) => {
                    setFamilyConsentConfirmed(e.target.checked)
                    notify(
                      e.target.checked
                        ? 'Applicant consent confirmed for checklist sharing'
                        : 'Consent confirmation cleared',
                    )
                  }}
                  className="size-5 accent-emerald-700"
                />
                <span>Applicant consented to help</span>
              </label>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  )
}
