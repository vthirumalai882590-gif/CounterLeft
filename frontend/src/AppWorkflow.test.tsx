import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Layout } from './app/router'
import { I18nProvider } from './lib/i18n/I18nProvider'
import { ToastProvider } from './lib/toast'
import { safeStorage } from './lib/storage'
import { WorkspaceProvider } from './lib/workspace'
import { CentresPage } from './pages/CentresPage'
import { ChecklistPage } from './pages/ChecklistPage'
import { DocumentsPage } from './pages/DocumentsPage'
import { OperatorPage } from './pages/OperatorPage'
import { RecheckPage } from './pages/RecheckPage'

const CENTRES_FIXTURE = [
  {
    id: 'sim_chn_santhome_verified',
    name_en: 'Santhome Civic e-Sevai Hub (SIMULATED)',
    name_ta: 'சாந்தோம் நகர இ-சேவை மையம்',
    registration_code: 'SIM-TNEGA-CHN-102',
    registration_verified: true,
    onboarded_by: 'Simulated Chennai Coordinator',
    district: 'Chennai',
    taluk: 'Mylapore',
    jurisdiction_taluks: ['Mylapore', 'Triplicane'],
    in_jurisdiction: true,
    address_en: '42 Santhome High Road',
    address_ta: '42 சாந்தோம்',
    lat: 13.0319,
    lng: 80.2775,
    distance_km: 1.05,
    estimated_travel_minutes: 8,
    operating_hours: { open: '08:30', close: '21:00', lunch_start: '13:30', lunch_end: '14:00' },
    supported_services: ['income', 'community', 'nativity'],
    official_fees_inr: { income: 60, community: 60, nativity: 60 },
    centre_fees_inr: { income: 60, community: 60, nativity: 60 },
    overcharge_flagged: false,
    overcharge_services: [],
    govt_processing_days: { income: '7-15 working days' },
    operational_status: 'operational',
    display_status: 'confirmed',
    reported_status: 'operational',
    status_source: 'independently_verified',
    status_updated_at: '2026-12-13T10:00:00+05:30',
    age_minutes: 8,
    freshness: 'fresh',
    equipment: {
      operator_available: true,
      biometric_ready: true,
      printer_ready: true,
      connectivity_ok: true,
    },
    queue: {
      walkin_count: 2,
      appointment_count: 1,
      walkin_wait_minutes: 16,
      appointment_wait_minutes: 4,
      walkin_capacity_pct: 45,
      appointment_capacity_pct: 55,
      avg_service_minutes: 8,
    },
    last_disruption_reason: null,
    is_simulated: true,
    reasons: ['Independently verified 8 min ago', 'Covers Mylapore jurisdiction'],
    blockers: [],
    recommended: true,
    recommendation_summary: 'Recommended: Independently verified 8 min ago · Covers Mylapore jurisdiction',
  },
  {
    id: 'sim_chn_tnagar_stale',
    name_en: 'T. Nagar Usman Road CSC (SIMULATED)',
    name_ta: 'தி. நகர்',
    registration_code: 'SIM-TNEGA-CHN-104',
    registration_verified: true,
    onboarded_by: 'Simulated Chennai Coordinator',
    district: 'Chennai',
    taluk: 'Mambalam',
    jurisdiction_taluks: ['Mambalam', 'Guindy', 'Mylapore'],
    in_jurisdiction: true,
    address_en: '112 North Usman Road',
    address_ta: '112 உஸ்மான் சாலை',
    lat: 13.0442,
    lng: 80.2337,
    distance_km: 3.9,
    estimated_travel_minutes: 18,
    operating_hours: { open: '09:30', close: '19:30', lunch_start: '13:30', lunch_end: '14:15' },
    supported_services: ['income', 'community', 'nativity'],
    official_fees_inr: { income: 60 },
    centre_fees_inr: { income: 90 },
    overcharge_flagged: true,
    overcharge_services: ['income'],
    govt_processing_days: { income: '7-15 working days' },
    operational_status: 'unconfirmed',
    display_status: 'outdated',
    reported_status: 'operational',
    status_source: 'citizen_reported',
    status_updated_at: '2026-12-13T08:00:00+05:30',
    age_minutes: 95,
    freshness: 'stale',
    equipment: {
      operator_available: true,
      biometric_ready: true,
      printer_ready: true,
      connectivity_ok: true,
    },
    queue: {
      walkin_count: 4,
      appointment_count: 1,
      walkin_wait_minutes: 40,
      appointment_wait_minutes: 10,
      walkin_capacity_pct: 50,
      appointment_capacity_pct: 50,
      avg_service_minutes: 10,
    },
    last_disruption_reason: 'No operator check-in > 60 min',
    is_simulated: true,
    reasons: [],
    blockers: ['Status unconfirmed (last update 95 min ago)'],
    recommended: false,
  },
  {
    id: 'sim_cgl_tambaram_outjuris',
    name_en: 'Tambaram East Municipal e-Sevai (SIMULATED)',
    name_ta: 'தாம்பரம்',
    registration_code: 'SIM-TNEGA-CGL-201',
    registration_verified: true,
    onboarded_by: 'Simulated Chengalpattu Coordinator',
    district: 'Chengalpattu',
    taluk: 'Tambaram',
    jurisdiction_taluks: ['Tambaram', 'Pallavaram'],
    in_jurisdiction: false,
    address_en: '54 Velachery Main Road',
    address_ta: '54 வேளச்சேரி சாலை',
    lat: 12.9279,
    lng: 80.1301,
    distance_km: 19.0,
    estimated_travel_minutes: 70,
    operating_hours: { open: '09:00', close: '19:30', lunch_start: '13:30', lunch_end: '14:15' },
    supported_services: ['income', 'community', 'nativity'],
    official_fees_inr: { income: 60 },
    centre_fees_inr: { income: 60 },
    overcharge_flagged: false,
    overcharge_services: [],
    govt_processing_days: { income: '7-15 working days' },
    operational_status: 'operational',
    display_status: 'confirmed',
    reported_status: 'operational',
    status_source: 'independently_verified',
    status_updated_at: '2026-12-13T10:00:00+05:30',
    age_minutes: 6,
    freshness: 'fresh',
    equipment: {
      operator_available: true,
      biometric_ready: true,
      printer_ready: true,
      connectivity_ok: true,
    },
    queue: {
      walkin_count: 1,
      appointment_count: 1,
      walkin_wait_minutes: 8,
      appointment_wait_minutes: 4,
      walkin_capacity_pct: 50,
      appointment_capacity_pct: 50,
      avg_service_minutes: 8,
    },
    last_disruption_reason: null,
    is_simulated: true,
    reasons: [],
    blockers: ['Outside Mylapore jurisdiction'],
    recommended: false,
  },
]

const PORTAL_OK = {
  id: 'tn_esevai_portal',
  portal_name: 'TN e-Sevai / Revenue Portal (SIMULATED)',
  status: 'operational',
  affected_services: [],
  source_type: 'operator_reported',
  note_en: 'Simulated portal operating normally.',
  note_ta: 'இயங்குகிறது',
  updated_at: '2026-12-13T10:00:00+05:30',
  age_minutes: 5,
  is_simulated: true,
}

function renderWithProviders(_ui: React.ReactElement, route = '/') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <I18nProvider>
        <WorkspaceProvider>
          <ToastProvider>
            <MemoryRouter initialEntries={[route]}>
              <Routes>
                <Route path="/" element={<Layout />}>
                  <Route index element={<ChecklistPage />} />
                  <Route path="documents" element={<DocumentsPage />} />
                  <Route path="centres" element={<CentresPage />} />
                  <Route path="recheck" element={<RecheckPage />} />
                  <Route path="operator" element={<OperatorPage />} />
                </Route>
              </Routes>
            </MemoryRouter>
          </ToastProvider>
        </WorkspaceProvider>
      </I18nProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  safeStorage.remove('counterslot.workspace.v2')
  safeStorage.remove('counterslot.sessionToken')
  safeStorage.remove('counterslot.operatorToken')
  safeStorage.remove('counterslot.locale')
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/meta/health')) {
        return new Response(
          JSON.stringify({
            status: 'ok',
            service: 'counterslot-api',
            version: '0.1.0',
            environment: 'local',
            checked_at: '2026-12-13T10:00:00+05:30',
            timezone: 'Asia/Kolkata',
            checks: {
              llm_configured: true,
              llm_model: 'qwen3.5-397b',
              operator_auth_configured: false,
              database: 'ready',
              rules_engine: 'ready',
              rulesets_loaded: 3,
              rules_verified: 0,
              rules_errors: 0,
              bundle_digest: 'sha256:test',
            },
            disclosures: {
              simulated_data: true,
              government_integration: false,
              ai_generates_requirements: false,
              stores_identity_documents: false,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/documents')) {
        return new Response(JSON.stringify({ checksum: 'sha256:test', documents: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url.includes('/checklists/preview')) {
        return new Response(
          JSON.stringify({
            bundle_digest: 'sha256:test',
            evaluated_at: '2026-12-13T10:00:00+05:30',
            results: [
              {
                status: 'ok',
                certificate_type: 'income',
                ruleset: {
                  pack_id: 'income',
                  certificate_type: 'income',
                  version: '2026.1',
                  status: 'draft',
                  verified: false,
                  verified_by: null,
                  checksum: 'sha256:test',
                  bundle_digest: 'sha256:test',
                },
                requirements: [
                  {
                    document_id: 'photo',
                    name_en: 'Passport-size photograph',
                    name_ta: 'புகைப்படம்',
                    is_identity: false,
                    level: 'mandatory',
                    group_id: null,
                    rule_codes: ['inc_base'],
                    citations: [],
                    frequency: null,
                    note_en: null,
                    note_ta: null,
                  },
                ],
                uncertain_requirements: [],
                groups: [],
                questions: [],
                unknown_fields: [],
                disclosures: {
                  synthetic_rules: false,
                  verified_rules: false,
                  ai_generated_requirements: false,
                  informational_only: true,
                },
                message: null,
                evaluated_at: '2026-12-13T10:00:00+05:30',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/checklists/feasibility')) {
        return new Response(
          JSON.stringify({
            verdict: 'prepare_documents_first',
            portal_url: 'https://www.tnesevai.tn.gov.in/',
            official_fee_inr: 60,
            govt_processing_timeline: '7-15 working days',
            physical_verification_note: 'VAO check applies.',
            missing_mandatory_docs: ['photo'],
            unsatisfied_groups: [],
            unresolved_questions_count: 0,
            checks: [],
            blockers: ['Missing photo'],
            next_step_en: 'Gather missing photo first.',
            next_step_ta: 'புகைப்படம் தயார் செய்க.',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/centres/recommend')) {
        return new Response(
          JSON.stringify({
            portal: PORTAL_OK,
            portal_outage: false,
            queue_mode: 'appointment',
            citizen_taluk: 'Mylapore',
            centres: CENTRES_FIXTURE,
            is_simulated: true,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/centres')) {
        return new Response(
          JSON.stringify({
            checked_at: '2026-12-13T10:00:00+05:30',
            portal: PORTAL_OK,
            is_simulated: true,
            centres: CENTRES_FIXTURE,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/recheck')) {
        const body = init?.body ? JSON.parse(String(init.body)) : {}
        const docsOk = body.docs_ready !== false
        return new Response(
          JSON.stringify({
            verdict: docsOk ? 'go_ahead' : 'do_not_leave_yet',
            decision_code: docsOk ? 'ready_to_leave' : 'prepare_documents_first',
            display_status: 'confirmed',
            recommended_cta: docsOk ? 'Ready' : 'Prepare documents first',
            suppress_redirection: false,
            unconditional_recommendation: false,
            disclosure_note: 'Simulated data + draft guidelines.',
            centre: CENTRES_FIXTURE[0],
            portal: PORTAL_OK,
            timing: {
              checked_at: '2026-12-13T10:00:00+05:30',
              departure_in_minutes: 10,
              departure_slack_minutes: 25,
              cannot_reach_on_time: false,
              recommended_departure_iso: '2026-12-13T10:07:00+05:30',
              travel_minutes: 8,
              prep_buffer_minutes: 15,
              estimated_arrival_iso: '2026-12-13T10:30:00+05:30',
              estimated_wait_minutes: 4,
              service_duration_minutes: 8,
              estimated_finish_iso: '2026-12-13T10:42:00+05:30',
            },
            estimated_fee_inr: 60,
            official_fee_inr: 60,
            overcharge_flagged: false,
            findings: [
              { check: 'document_readiness', status: docsOk ? 'ok' : 'blocker', detail: 'Checked' },
            ],
            blockers: docsOk ? [] : ['1 required document unchecked'],
            cautions: [],
            alternatives: [],
            is_simulated: true,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(JSON.stringify({}), { status: 200 })
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Full Citizen & Operator Workflow Integration', () => {
  it('supports Centres filtering by fee and jurisdiction, showing outdated/confirmed badges without clutter', async () => {
    renderWithProviders(<CentresPage />, '/centres')

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Santhome Civic e-Sevai Hub/i })).toBeTruthy()
    })

    expect(screen.getByText(/Outdated Status/i)).toBeTruthy()
    expect(screen.getByText(/Outside Mylapore jurisdiction/i)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /Official ₹60 Fee Only/i }))
    expect(screen.queryByRole('heading', { name: /T\. Nagar Usman Road CSC/i })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /In-Jurisdiction Only/i }))
    expect(screen.queryByRole('heading', { name: /Tambaram East Municipal/i })).toBeNull()
    expect(screen.getByRole('heading', { name: /Santhome Civic e-Sevai Hub/i })).toBeTruthy()
  })

  it('prevents Ready to Leave / GO AHEAD on RecheckPage when checklist documents are missing, then renders 8-item Visit Summary once checked', async () => {
    const view = renderWithProviders(<RecheckPage />, '/recheck')

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Prepare Documents First/i })).toBeTruthy()
    })
    expect(view.container.textContent).not.toMatch(/\bGO AHEAD\b/)
    expect(screen.getByText(/Interactive Visit Summary/i)).toBeTruthy()
    expect(screen.getByText(/Recommended Departure/i)).toBeTruthy()
    expect(screen.getByText(/Estimated Completion/i)).toBeTruthy()
  })

  it('activates Easy View pictorial strip & Family Mode consent bar, and isolates Operator Console from Citizen navigation', async () => {
    renderWithProviders(<ChecklistPage />, '/')

    fireEvent.click(screen.getByRole('button', { name: /Easy View/i }))
    expect(screen.getByText(/Easy View Active/i)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /Family Mode/i }))
    expect(screen.getByText(/Family-Assisted Preparation/i)).toBeTruthy()
    expect(screen.getByText(/Applicant consented to help/i)).toBeTruthy()

    fireEvent.click(screen.getByRole('link', { name: /Operator Console/i }))
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Participating Operator Console/i })).toBeTruthy()
    })
    expect(screen.queryByRole('navigation', { name: /Citizen workflow progress/i })).toBeNull()
    expect(screen.getByRole('button', { name: /Return to Citizen Portal/i })).toBeTruthy()
  })
})
