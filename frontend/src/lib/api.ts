import type { Locale } from './i18n'

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1'

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(message: string, status: number, code: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    const mergedHeaders = new Headers({ 'Content-Type': 'application/json' })
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => mergedHeaders.set(key, value))
    }
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: mergedHeaders,
    })
  } catch {
    throw new ApiError('Backend not reachable', 0, 'NETWORK_ERROR')
  }

  if (!response.ok) {
    let code = 'UNKNOWN_ERROR'
    let message = `Request failed with ${response.status}`
    try {
      const body: unknown = await response.json()
      if (body && typeof body === 'object' && 'detail' in body) {
        const detail = (body as { detail: unknown }).detail
        if (typeof detail === 'string') {
          message = detail
        } else if (detail && typeof detail === 'object') {
          const shaped = detail as { code?: unknown; message?: unknown }
          if (typeof shaped.code === 'string') code = shaped.code
          if (typeof shaped.message === 'string') message = shaped.message
        }
      }
    } catch {
      // keep status-based message
    }
    throw new ApiError(message, response.status, code)
  }

  return (await response.json()) as T
}

export type CertificateType = 'income' | 'community' | 'nativity'

export interface CitizenProfile {
  applicant_type: string | null
  occupation: string | null
  income_band: string | null
  community: string | null
  nativity_claim: string | null
  residency_duration: string | null
  purpose: string | null
  documents_held: string[]
}

export interface HealthResponse {
  status: string
  service: string
  version: string
  environment: string
  checked_at: string
  timezone: string
  checks: {
    llm_configured: boolean
    llm_model: string | null
    operator_auth_configured: boolean
    database: string
    rules_engine: string
    rulesets_loaded: number
    rules_verified: number
    rules_errors: number
    bundle_digest: string | null
  }
  disclosures: {
    simulated_data: boolean
    government_integration: boolean
    ai_generates_requirements: boolean
    stores_identity_documents: boolean
  }
}

export interface DocumentCatalogEntry {
  id: string
  name_en: string
  name_ta: string
  issuer: string
  is_identity: boolean
  format_note: string
  notes_en: string
}

export interface Citation {
  source_id: string
  title: string
  publisher: string
  url: string
  section_ref: string | null
  retrieved_on: string | null
  is_synthetic: boolean
}

export interface ChecklistItem {
  document_id: string
  name_en: string
  name_ta: string
  is_identity: boolean
  level: 'mandatory' | 'conditional' | 'alternative'
  group_id: string | null
  rule_codes: string[]
  citations: Citation[]
  frequency: string | null
  note_en: string | null
  note_ta: string | null
}

export interface UncertainItem {
  document_id: string
  name_en: string
  name_ta: string
  level: 'mandatory' | 'conditional' | 'alternative'
  group_id: string | null
  rule_codes: string[]
  unresolved_fields: string[]
}

export interface RequirementGroup {
  group_id: string
  any_of: string[]
  required_members: string[]
  uncertain_members: string[]
  satisfied_by_profile: boolean
}

export interface ClarificationQuestion {
  field: string
  question_en: string
  question_ta: string
  options: string[]
  affects_rule_codes: string[]
}

export interface EvaluationResult {
  status: 'ok' | 'no_rules_published' | 'no_verified_rules'
  certificate_type: CertificateType
  ruleset: {
    pack_id: string
    certificate_type: CertificateType
    version: string
    status: string
    verified: boolean
    verified_by: string | null
    checksum: string
    bundle_digest: string
  } | null
  requirements: ChecklistItem[]
  uncertain_requirements: UncertainItem[]
  groups: RequirementGroup[]
  questions: ClarificationQuestion[]
  unknown_fields: string[]
  disclosures: {
    synthetic_rules: boolean
    verified_rules: boolean
    ai_generated_requirements: boolean
    informational_only: boolean
  }
  message: string | null
  evaluated_at: string
}

export interface ChecklistPreviewResponse {
  bundle_digest: string
  evaluated_at: string
  results: EvaluationResult[]
}

export interface FeasibilityInput {
  has_can_number: boolean | null
  has_aadhaar_mobile_otp: boolean | null
  can_scan_upload_docs: boolean | null
  has_digital_payment: boolean | null
  preferred_assistance: 'self_online' | 'esevai_centre' | 'unsure'
}

export interface FeasibilityResponse {
  verdict: 'online_eligible' | 'assisted_centre_recommended' | 'prepare_documents_first' | 'needs_details'
  portal_url: string
  official_fee_inr: number
  govt_processing_timeline: string
  physical_verification_note: string
  missing_mandatory_docs: string[]
  unsatisfied_groups: string[]
  unresolved_questions_count: number
  checks: {
    key: string
    status: 'pass' | 'fail' | 'unknown'
    detail_en: string
    detail_ta: string
  }[]
  blockers: string[]
  next_step_en: string
  next_step_ta: string
}

export interface IntakeExtractResponse {
  certificate_types: CertificateType[]
  profile: CitizenProfile
  detected_language: Locale
  plain_summary: string
  provider: 'adaption' | 'lexicon_fallback'
  model: string
  pii_scrubbed: boolean
  ai_generates_requirements: boolean
  disclaimer: string
}

export interface ExplainChecklistResponse {
  explanation: string
  provider: string
  model: string
  ai_generates_requirements: boolean
}

export interface PortalStatus {
  id: string
  portal_name: string
  status: 'operational' | 'degraded' | 'outage'
  affected_services: CertificateType[]
  source_type: string
  note_en: string
  note_ta: string
  updated_at: string
  age_minutes: number
  is_simulated: boolean
}

export interface CentreInfo {
  id: string
  name_en: string
  name_ta: string
  registration_code: string
  registration_verified: boolean
  onboarded_by: string
  district: string
  taluk: string
  jurisdiction_taluks: string[]
  in_jurisdiction: boolean
  address_en: string
  address_ta: string
  lat: number
  lng: number
  distance_km: number
  estimated_travel_minutes: number
  operating_hours: {
    open: string
    close: string
    lunch_start: string
    lunch_end: string
  }
  supported_services: CertificateType[]
  official_fees_inr: Record<string, number>
  centre_fees_inr: Record<string, number>
  overcharge_flagged: boolean
  overcharge_services: string[]
  govt_processing_days: Record<string, string>
  operational_status: 'operational' | 'unconfirmed' | 'unavailable'
  display_status?: 'confirmed' | 'unconfirmed' | 'outdated' | 'unavailable'
  reported_status: string
  status_source: 'operator_reported' | 'citizen_reported' | 'independently_verified'
  status_updated_at: string
  age_minutes: number
  freshness: 'fresh' | 'aging' | 'stale'
  equipment: {
    operator_available: boolean
    biometric_ready: boolean
    printer_ready: boolean
    connectivity_ok: boolean
  }
  queue: {
    walkin_count: number
    appointment_count: number
    walkin_wait_minutes: number
    appointment_wait_minutes: number
    walkin_capacity_pct: number
    appointment_capacity_pct: number
    avg_service_minutes: number
  }
  last_disruption_reason: string | null
  is_simulated: boolean
  reasons?: string[]
  blockers?: string[]
  score?: number
  recommended?: boolean
  recommendation_summary?: string
}

export type DecisionCode =
  | 'ready_to_leave'
  | 'prepare_documents_first'
  | 'confirm_centre_availability'
  | 'choose_another_centre'
  | 'reschedule_visit'

export interface RecheckResponse {
  verdict: 'go_ahead' | 'call_before_travelling' | 'do_not_leave_yet'
  decision_code?: DecisionCode
  display_status?: 'confirmed' | 'unconfirmed' | 'outdated' | 'unavailable'
  recommended_cta: string
  suppress_redirection: boolean
  unconditional_recommendation?: boolean
  disclosure_note?: string
  centre: CentreInfo
  portal: PortalStatus
  timing: {
    checked_at: string
    departure_in_minutes: number
    departure_slack_minutes?: number
    cannot_reach_on_time?: boolean
    recommended_departure_iso?: string
    travel_minutes: number
    prep_buffer_minutes: number
    estimated_arrival_iso: string
    estimated_wait_minutes: number
    service_duration_minutes?: number
    estimated_finish_iso: string
    suggested_reschedule_hhmm?: string
    suggested_reschedule_day?: 'today' | 'tomorrow'
  }
  estimated_fee_inr?: number
  official_fee_inr?: number
  overcharge_flagged?: boolean
  findings: { check: string; status: 'ok' | 'caution' | 'blocker'; detail: string }[]
  blockers: string[]
  cautions: string[]
  alternatives: CentreInfo[]
  is_simulated: boolean
}

export interface AppointmentRecord {
  id: number
  reference_code: string
  centre_id: string
  centre_name_en: string
  centre_name_ta: string
  certificate_type: CertificateType
  queue_mode: 'appointment' | 'walkin'
  slot_time: string
  slot_hhmm: string
  travel_minutes: number
  prep_buffer_minutes: number
  status: string
  application_stage: 'planned' | 'submitted_at_centre' | 'vao_verification' | 'ri_review' | 'ready_for_download'
  followup_note: string | null
  reminder_date: string | null
  last_recheck_verdict: string | null
  last_recheck_at: string | null
  official_tracking_url: string
  is_simulated: boolean
  created_at: string
}

export interface EnquiryRecord {
  id: number
  centre_id: string
  centre_name_en: string
  certificate_type: CertificateType
  checklist_ready_count: number
  checklist_total_count: number
  deadline_window: string
  message_text: string
  status: 'pending' | 'replied'
  operator_reply: string | null
  replied_at: string | null
  created_at: string
  is_simulated: boolean
}

export interface OperatorOverview {
  portal: PortalStatus
  centres: CentreInfo[]
  enquiries: EnquiryRecord[]
  reports: {
    id: number
    centre_id: string
    centre_name_en: string
    report_type: string
    certificate_type: string | null
    quoted_fee_inr: number | null
    official_fee_inr: number | null
    notes: string | null
    resolved: boolean
    created_at: string
    is_simulated: boolean
  }[]
  appointments_count: number
  is_simulated: boolean
}

export const api = {
  health: () => request<HealthResponse>('/meta/health'),
  documents: () => request<{ checksum: string; documents: DocumentCatalogEntry[] }>('/documents'),
  previewChecklist: (payload: {
    profile: CitizenProfile
    certificate_types: CertificateType[]
    allow_draft: boolean
    allow_synthetic?: boolean
  }) =>
    request<ChecklistPreviewResponse>('/checklists/preview', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  feasibility: (payload: {
    profile: CitizenProfile
    certificate_types: CertificateType[]
    feasibility: FeasibilityInput
    allow_draft: boolean
  }) =>
    request<FeasibilityResponse>('/checklists/feasibility', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  extractIntake: (payload: { text: string; locale: Locale }) =>
    request<IntakeExtractResponse>('/intake/extract', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  explainChecklist: (payload: { locale: Locale; results: EvaluationResult[] }) =>
    request<ExplainChecklistResponse>('/intake/explain', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createSession: (payload: {
    locale: Locale
    family_assisted: boolean
    consent_acknowledged?: boolean
  }) =>
    request<{ session_token: string }>('/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSession: (
    payload: {
      locale?: Locale
      family_assisted?: boolean
      consent_acknowledged?: boolean
    },
    sessionToken: string,
  ) =>
    request<{
      locale: Locale
      family_assisted: boolean
      consent_acknowledged: boolean
      last_seen_at: string
    }>('/sessions/me', {
      method: 'PATCH',
      headers: { 'X-Session-Token': sessionToken },
      body: JSON.stringify(payload),
    }),
  listCentres: (params: { lat: number; lng: number; citizen_taluk: string; service?: string }) => {
    const q = new URLSearchParams({
      lat: String(params.lat),
      lng: String(params.lng),
      citizen_taluk: params.citizen_taluk,
    })
    if (params.service) q.set('service', params.service)
    return request<{ checked_at: string; portal: PortalStatus; is_simulated: boolean; centres: CentreInfo[] }>(
      `/centres?${q.toString()}`,
    )
  },
  recommendCentres: (payload: {
    certificate_types: CertificateType[]
    lat: number
    lng: number
    citizen_taluk: string
    queue_mode: 'appointment' | 'walkin'
  }) =>
    request<{
      portal: PortalStatus
      portal_outage: boolean
      queue_mode: string
      citizen_taluk: string
      centres: CentreInfo[]
      is_simulated: boolean
    }>('/centres/recommend', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  recheck: (
    payload: {
      centre_id: string
      certificate_type: CertificateType
      departure_in_minutes: number
      travel_minutes?: number
      prep_buffer_minutes: number
      queue_mode: 'appointment' | 'walkin'
      planned_visit_hhmm?: string | null
      planned_day?: 'today' | 'tomorrow' | null
      docs_ready?: boolean | null
      missing_docs_count?: number
      unsatisfied_groups_count?: number
      unresolved_questions_count?: number
      rules_verified?: boolean | null
      lat: number
      lng: number
      citizen_taluk: string
      appointment_id?: number
    },
    sessionToken?: string | null,
  ) =>
    request<RecheckResponse>('/recheck', {
      method: 'POST',
      headers: sessionToken ? { 'X-Session-Token': sessionToken } : undefined,
      body: JSON.stringify(payload),
    }),
  createAppointment: (
    payload: {
      centre_id: string
      certificate_type: CertificateType
      queue_mode: 'appointment' | 'walkin'
      slot_hhmm: string
      travel_minutes: number
      prep_buffer_minutes: number
      followup_note?: string
      reminder_date?: string
    },
    sessionToken: string,
  ) =>
    request<AppointmentRecord>('/appointments', {
      method: 'POST',
      headers: { 'X-Session-Token': sessionToken },
      body: JSON.stringify(payload),
    }),
  listAppointments: (sessionToken: string) =>
    request<{ is_simulated: boolean; appointments: AppointmentRecord[] }>('/appointments', {
      headers: { 'X-Session-Token': sessionToken },
    }),
  updateAppointment: (
    id: number,
    payload: {
      centre_id?: string
      slot_hhmm?: string
      status?: string
      application_stage?: AppointmentRecord['application_stage']
      followup_note?: string
      reminder_date?: string
    },
    sessionToken: string,
  ) =>
    request<AppointmentRecord>(`/appointments/${id}`, {
      method: 'PATCH',
      headers: { 'X-Session-Token': sessionToken },
      body: JSON.stringify(payload),
    }),
  prepareWhatsApp: (payload: {
    centre_id: string
    certificate_type: CertificateType
    locale: Locale
    ready_count: number
    total_count: number
    deadline_window: 'today' | 'this_week' | 'flexible'
    visit_window: string
    question_topic: string
  }) =>
    request<{
      centre_id: string
      centre_name_en: string
      message_text: string
      wa_me_share_url: string
      phone_number_stored: boolean
      excluded_fields: string[]
      is_simulated: boolean
    }>('/whatsapp/prepare', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createEnquiry: (
    payload: {
      centre_id: string
      certificate_type: CertificateType
      ready_count: number
      total_count: number
      deadline_window: 'today' | 'this_week' | 'flexible'
      message_text: string
    },
    sessionToken: string,
  ) =>
    request<EnquiryRecord>('/enquiries', {
      method: 'POST',
      headers: { 'X-Session-Token': sessionToken },
      body: JSON.stringify(payload),
    }),
  listEnquiries: (sessionToken: string) =>
    request<{ is_simulated: boolean; enquiries: EnquiryRecord[] }>('/enquiries', {
      headers: { 'X-Session-Token': sessionToken },
    }),
  submitFeedback: (payload: {
    centre_id: string
    report_type: 'status_confirm' | 'disruption' | 'overcharging' | 'unsuccessful_visit'
    certificate_type?: CertificateType
    quoted_fee_inr?: number
    notes?: string
  }) =>
    request('/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  operatorOverview: (token: string) =>
    request<OperatorOverview>('/operator/overview', {
      headers: { 'X-Operator-Token': token },
    }),
  operatorUpdateCentre: (
    token: string,
    centreId: string,
    payload: Record<string, unknown>,
  ) =>
    request<CentreInfo>(`/operator/centres/${centreId}/status`, {
      method: 'POST',
      headers: { 'X-Operator-Token': token },
      body: JSON.stringify(payload),
    }),
  operatorReplyEnquiry: (token: string, enquiryId: number, replyText: string) =>
    request(`/operator/enquiries/${enquiryId}/reply`, {
      method: 'POST',
      headers: { 'X-Operator-Token': token },
      body: JSON.stringify({ reply_text: replyText }),
    }),
  operatorResolveReport: (token: string, reportId: number) =>
    request(`/operator/feedback/${reportId}/resolve`, {
      method: 'POST',
      headers: { 'X-Operator-Token': token },
    }),
  operatorScenario: (token: string, preset: string) =>
    request(`/operator/scenarios/${preset}`, {
      method: 'POST',
      headers: { 'X-Operator-Token': token },
    }),
}
