import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import { api, type CertificateType, type CitizenProfile } from './api'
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

const SESSION_STORAGE_KEY = 'counterslot.sessionToken'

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

interface WorkspaceValue {
  certificateTypes: CertificateType[]
  setCertificateTypes: (next: CertificateType[]) => void
  profile: CitizenProfile
  setProfile: (next: CitizenProfile) => void
  updateProfileField: <K extends keyof CitizenProfile>(key: K, value: CitizenProfile[K]) => void
  toggleDocumentHeld: (docId: string) => void
  allowDraft: boolean
  setAllowDraft: (v: boolean) => void
  locality: LocalityPreset
  setLocality: (next: LocalityPreset) => void
  selectedCentreId: string
  setSelectedCentreId: (id: string) => void
  easyMode: boolean
  setEasyMode: (v: boolean) => void
  familyAssisted: boolean
  setFamilyAssisted: (v: boolean) => void
  sessionToken: string | null
  ensureSession: () => Promise<string>
  resetSessionToken: () => void
  checklistStats: { ready: number; total: number }
  setChecklistStats: (stats: { ready: number; total: number }) => void
}

const WorkspaceContext = createContext<WorkspaceValue | null>(null)

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { locale } = useI18n()
  const [certificateTypes, setCertificateTypes] = useState<CertificateType[]>(['income'])
  const [profile, setProfile] = useState<CitizenProfile>(DEFAULT_PROFILE)
  const [allowDraft, setAllowDraft] = useState(true)
  const [locality, setLocality] = useState<LocalityPreset>(LOCALITY_PRESETS[0])
  const [selectedCentreId, setSelectedCentreId] = useState('sim_chn_santhome_verified')
  const [easyMode, setEasyMode] = useState(false)
  const [familyAssisted, setFamilyAssisted] = useState(false)
  const [checklistStats, setChecklistStatsRaw] = useState({ ready: 0, total: 0 })
  const [sessionToken, setSessionToken] = useState<string | null>(() =>
    safeStorage.get(SESSION_STORAGE_KEY),
  )

  const setChecklistStats = useCallback((next: { ready: number; total: number }) => {
    setChecklistStatsRaw((prev) =>
      prev.ready === next.ready && prev.total === next.total ? prev : next,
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

  const ensureSession = useCallback(async () => {
    if (sessionToken) return sessionToken
    const created = await api.createSession({ locale, family_assisted: familyAssisted })
    safeStorage.set(SESSION_STORAGE_KEY, created.session_token)
    setSessionToken(created.session_token)
    return created.session_token
  }, [familyAssisted, locale, sessionToken])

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
      locality,
      setLocality,
      selectedCentreId,
      setSelectedCentreId,
      easyMode,
      setEasyMode,
      familyAssisted,
      setFamilyAssisted,
      sessionToken,
      ensureSession,
      resetSessionToken,
      checklistStats,
      setChecklistStats,
    }),
    [
      allowDraft,
      certificateTypes,
      checklistStats,
      easyMode,
      ensureSession,
      familyAssisted,
      locality,
      profile,
      resetSessionToken,
      selectedCentreId,
      sessionToken,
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
