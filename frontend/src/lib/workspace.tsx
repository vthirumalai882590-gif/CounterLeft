import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import {
  api,
  type CertificateType,
  type CitizenProfile,
  type FeasibilityInput,
} from './api'
import { useI18n } from './i18n/I18nProvider'
import { safeStorage } from './storage'

export interface LocalityPreset {
  taluk: string
  label: string
  lat: number
  lng: number
}

export const LOCALITY_PRESETS: LocalityPreset[] = [
  { taluk: 'Mylapore', label: 'Mylapore (Luz / Santhome)', lat: 13.0338, lng: 80.268 },
  { taluk: 'Guindy', label: 'Guindy / Adyar West', lat: 13.0086, lng: 80.2124 },
  { taluk: 'Mambalam', label: 'T. Nagar / Mambalam', lat: 13.0442, lng: 80.2337 },
  { taluk: 'Tambaram', label: 'Tambaram East', lat: 12.9279, lng: 80.1301 },
]

export type FamilyRelation = 'parent_elder' | 'student_child' | 'spouse_relative' | 'community_elder'

const SESSION_STORAGE_KEY = 'counterslot.sessionToken'
const WORKSPACE_STORAGE_KEY = 'counterslot.workspace.v2'

const DEFAULT_PROFILE: CitizenProfile = {
  applicant_type: 'self',
  occupation: null,
  income_band: null,
  community: null,
  nativity_claim: null,
  residency_duration: null,
  purpose: null,
  documents_held: [],
}

const DEFAULT_FEASIBILITY: FeasibilityInput = {
  has_can_number: null,
  has_aadhaar_mobile_otp: null,
  can_scan_upload_docs: null,
  has_digital_payment: null,
  preferred_assistance: 'unsure',
}

interface PersistedWorkspace {
  certificateTypes: CertificateType[]
  profile: CitizenProfile
  allowDraft: boolean
  feasibilityInput: FeasibilityInput
  taluk: string
  selectedCentreId: string
  queueMode: 'appointment' | 'walkin'
  plannedVisitHhmm: string
  plannedDay: 'today' | 'tomorrow'
  departureMode: 'slot' | 'now'
  departureInMinutes: number
  prepBufferMinutes: number
  easyMode: boolean
  highContrast: boolean
  familyAssisted: boolean
  familyRelation: FamilyRelation
  familyConsentConfirmed: boolean
}

function loadPersisted(): Partial<PersistedWorkspace> {
  const raw = safeStorage.get(WORKSPACE_STORAGE_KEY)
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export interface ChecklistSummaryStats {
  ready: number
  total: number
  isFullyReady: boolean
  missingCount: number
  unsatisfiedGroupsCount: number
  unresolvedCount: number
  hasDraftRules: boolean
}

interface WorkspaceValue {
  certificateTypes: CertificateType[]
  setCertificateTypes: (next: CertificateType[]) => void
  profile: CitizenProfile
  setProfile: (next: CitizenProfile) => void
  updateProfileField: <K extends keyof CitizenProfile>(key: K, value: CitizenProfile[K]) => void
  toggleDocumentHeld: (docId: string) => void
  allowDraft: boolean
  setAllowDraft: (v: boolean) => void
  feasibilityInput: FeasibilityInput
  setFeasibilityInput: (next: FeasibilityInput | ((prev: FeasibilityInput) => FeasibilityInput)) => void
  locality: LocalityPreset
  setLocality: (next: LocalityPreset) => void
  selectedCentreId: string
  setSelectedCentreId: (id: string) => void
  queueMode: 'appointment' | 'walkin'
  setQueueMode: (m: 'appointment' | 'walkin') => void
  plannedVisitHhmm: string
  setPlannedVisitHhmm: (hhmm: string) => void
  plannedDay: 'today' | 'tomorrow'
  setPlannedDay: (d: 'today' | 'tomorrow') => void
  departureMode: 'slot' | 'now'
  setDepartureMode: (m: 'slot' | 'now') => void
  departureInMinutes: number
  setDepartureInMinutes: (n: number) => void
  prepBufferMinutes: number
  setPrepBufferMinutes: (n: number) => void
  easyMode: boolean
  setEasyMode: (v: boolean) => void
  highContrast: boolean
  setHighContrast: (v: boolean) => void
  familyAssisted: boolean
  setFamilyAssisted: (v: boolean) => void
  familyRelation: FamilyRelation
  setFamilyRelation: (rel: FamilyRelation) => void
  familyConsentConfirmed: boolean
  setFamilyConsentConfirmed: (v: boolean) => void
  sessionToken: string | null
  ensureSession: () => Promise<string>
  resetSessionToken: () => void
  resetWorkspace: () => void
  checklistStats: ChecklistSummaryStats
  setChecklistStats: (stats: ChecklistSummaryStats) => void
}

const WorkspaceContext = createContext<WorkspaceValue | null>(null)

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { locale } = useI18n()
  const initial = useMemo(() => loadPersisted(), [])

  const [certificateTypes, setCertificateTypes] = useState<CertificateType[]>(
    initial.certificateTypes && initial.certificateTypes.length > 0
      ? initial.certificateTypes
      : ['income'],
  )
  const [profile, setProfile] = useState<CitizenProfile>({
    ...DEFAULT_PROFILE,
    ...(initial.profile ?? {}),
  })
  const [allowDraft, setAllowDraft] = useState(initial.allowDraft ?? true)
  const [feasibilityInput, setFeasibilityInput] = useState<FeasibilityInput>({
    ...DEFAULT_FEASIBILITY,
    ...(initial.feasibilityInput ?? {}),
  })
  const [locality, setLocality] = useState<LocalityPreset>(
    LOCALITY_PRESETS.find((p) => p.taluk === initial.taluk) ?? LOCALITY_PRESETS[0],
  )
  const [selectedCentreId, setSelectedCentreId] = useState(
    initial.selectedCentreId ?? 'sim_chn_santhome_verified',
  )
  const [queueMode, setQueueMode] = useState<'appointment' | 'walkin'>(
    initial.queueMode ?? 'appointment',
  )
  const [plannedVisitHhmm, setPlannedVisitHhmm] = useState(initial.plannedVisitHhmm ?? '10:30')
  const [plannedDay, setPlannedDay] = useState<'today' | 'tomorrow'>(initial.plannedDay ?? 'tomorrow')
  const [departureMode, setDepartureMode] = useState<'slot' | 'now'>(initial.departureMode ?? 'slot')
  const [departureInMinutes, setDepartureInMinutes] = useState(initial.departureInMinutes ?? 10)
  const [prepBufferMinutes, setPrepBufferMinutes] = useState(initial.prepBufferMinutes ?? 15)
  const [easyMode, setEasyMode] = useState(initial.easyMode ?? false)
  const [highContrast, setHighContrast] = useState(initial.highContrast ?? false)
  const [familyAssisted, setFamilyAssistedRaw] = useState(initial.familyAssisted ?? false)
  const [familyRelation, setFamilyRelation] = useState<FamilyRelation>(
    initial.familyRelation ?? 'parent_elder',
  )
  const [familyConsentConfirmed, setFamilyConsentConfirmed] = useState(
    initial.familyConsentConfirmed ?? false,
  )

  const [checklistStats, setChecklistStatsRaw] = useState<ChecklistSummaryStats>({
    ready: 0,
    total: 0,
    isFullyReady: false,
    missingCount: 0,
    unsatisfiedGroupsCount: 0,
    unresolvedCount: 0,
    hasDraftRules: true,
  })

  const [sessionToken, setSessionToken] = useState<string | null>(() =>
    safeStorage.get(SESSION_STORAGE_KEY),
  )

  const setFamilyAssisted = useCallback((next: boolean) => {
    setFamilyAssistedRaw(next)
    setProfile((prev) => ({
      ...prev,
      applicant_type: next ? 'family_member' : prev.applicant_type === 'family_member' ? 'self' : prev.applicant_type,
    }))
  }, [])

  useEffect(() => {
    const payload: PersistedWorkspace = {
      certificateTypes,
      profile,
      allowDraft,
      feasibilityInput,
      taluk: locality.taluk,
      selectedCentreId,
      queueMode,
      plannedVisitHhmm,
      plannedDay,
      departureMode,
      departureInMinutes,
      prepBufferMinutes,
      easyMode,
      highContrast,
      familyAssisted,
      familyRelation,
      familyConsentConfirmed,
    }
    safeStorage.set(WORKSPACE_STORAGE_KEY, JSON.stringify(payload))
  }, [
    allowDraft,
    certificateTypes,
    departureInMinutes,
    departureMode,
    easyMode,
    familyAssisted,
    familyConsentConfirmed,
    familyRelation,
    feasibilityInput,
    highContrast,
    locality.taluk,
    plannedDay,
    plannedVisitHhmm,
    prepBufferMinutes,
    profile,
    queueMode,
    selectedCentreId,
  ])

  const setChecklistStats = useCallback((next: ChecklistSummaryStats) => {
    setChecklistStatsRaw((prev) =>
      prev.ready === next.ready &&
      prev.total === next.total &&
      prev.isFullyReady === next.isFullyReady &&
      prev.missingCount === next.missingCount &&
      prev.unsatisfiedGroupsCount === next.unsatisfiedGroupsCount &&
      prev.unresolvedCount === next.unresolvedCount &&
      prev.hasDraftRules === next.hasDraftRules
        ? prev
        : next,
    )
  }, [])

  const updateProfileField = useCallback(
    <K extends keyof CitizenProfile>(key: K, value: CitizenProfile[K]) => {
      setProfile((prev) => ({ ...prev, [key]: value }))
    },
    [],
  )

  const toggleDocumentHeld = useCallback((docId: string) => {
    setProfile((prev) => {
      const exists = prev.documents_held.includes(docId)
      return {
        ...prev,
        documents_held: exists
          ? prev.documents_held.filter((d) => d !== docId)
          : [...prev.documents_held, docId],
      }
    })
  }, [])

  const resetSessionToken = useCallback(() => {
    safeStorage.remove(SESSION_STORAGE_KEY)
    setSessionToken(null)
  }, [])

  const resetWorkspace = useCallback(() => {
    setCertificateTypes(['income'])
    setProfile(DEFAULT_PROFILE)
    setFeasibilityInput(DEFAULT_FEASIBILITY)
    setLocality(LOCALITY_PRESETS[0])
    setSelectedCentreId('sim_chn_santhome_verified')
    setQueueMode('appointment')
    setPlannedVisitHhmm('10:30')
    setPlannedDay('tomorrow')
    setDepartureMode('slot')
    setDepartureInMinutes(10)
    setPrepBufferMinutes(15)
    setFamilyConsentConfirmed(false)
    safeStorage.remove(WORKSPACE_STORAGE_KEY)
  }, [])

  const ensureSession = useCallback(async () => {
    if (sessionToken) {
      api
        .updateSession(
          { locale, family_assisted: familyAssisted, consent_acknowledged: familyAssisted ? familyConsentConfirmed : true },
          sessionToken,
        )
        .catch(() => {})
      return sessionToken
    }
    const created = await api.createSession({
      locale,
      family_assisted: familyAssisted,
      consent_acknowledged: familyAssisted ? familyConsentConfirmed : true,
    })
    safeStorage.set(SESSION_STORAGE_KEY, created.session_token)
    setSessionToken(created.session_token)
    return created.session_token
  }, [familyAssisted, familyConsentConfirmed, locale, sessionToken])

  const value = useMemo(
    () => ({
      certificateTypes,
      setCertificateTypes,
      profile,
      setProfile,
      updateProfileField,
      toggleDocumentHeld,
      allowDraft,
      setAllowDraft,
      feasibilityInput,
      setFeasibilityInput,
      locality,
      setLocality,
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
      easyMode,
      setEasyMode,
      highContrast,
      setHighContrast,
      familyAssisted,
      setFamilyAssisted,
      familyRelation,
      setFamilyRelation,
      familyConsentConfirmed,
      setFamilyConsentConfirmed,
      sessionToken,
      ensureSession,
      resetSessionToken,
      resetWorkspace,
      checklistStats,
      setChecklistStats,
    }),
    [
      allowDraft,
      certificateTypes,
      checklistStats,
      departureInMinutes,
      departureMode,
      easyMode,
      ensureSession,
      familyAssisted,
      familyConsentConfirmed,
      familyRelation,
      feasibilityInput,
      highContrast,
      locality,
      plannedDay,
      plannedVisitHhmm,
      prepBufferMinutes,
      profile,
      queueMode,
      resetSessionToken,
      resetWorkspace,
      selectedCentreId,
      sessionToken,
      setChecklistStats,
      setFamilyAssisted,
      toggleDocumentHeld,
      updateProfileField,
    ],
  )

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace(): WorkspaceValue {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return ctx
}
