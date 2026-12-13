import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { InteractiveMap } from '../components/InteractiveMap'
import type { CentreInfo } from '../lib/api'
import { I18nProvider } from '../lib/i18n/I18nProvider'
import { WorkspaceProvider } from '../lib/workspace'
import { ChecklistPage } from './ChecklistPage'
import { DocumentsPage } from './DocumentsPage'

const MOCK_CENTRE: CentreInfo = {
  id: 'sim_chn_santhome_verified',
  name_en: 'Santhome Civic e-Sevai Hub (SIMULATED)',
  name_ta: 'சாந்தோம் நகர இ-சேவை மையம்',
  registration_code: 'SIM-TNEGA-CHN-102',
  registration_verified: true,
  onboarded_by: 'Simulated Coordinator',
  district: 'Chennai',
  taluk: 'Mylapore',
  jurisdiction_taluks: ['Mylapore'],
  in_jurisdiction: true,
  address_en: '42 Santhome High Road',
  address_ta: '42 சாந்தோம்',
  lat: 13.0319,
  lng: 80.2775,
  distance_km: 1.05,
  estimated_travel_minutes: 8,
  operating_hours: { open: '08:30', close: '21:00', lunch_start: '13:30', lunch_end: '14:00' },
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
  status_updated_at: '2026-12-13T07:00:00+05:30',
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
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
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
            evaluated_at: '2026-12-13T09:00:00+05:30',
            results: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(
        JSON.stringify({
          verdict: 'needs_details',
          portal_url: 'https://www.tnesevai.tn.gov.in/',
          official_fee_inr: 60,
          govt_processing_timeline: '7 to 15 working days',
          physical_verification_note: 'VAO/RI field check applies.',
          missing_mandatory_docs: [],
          unsatisfied_groups: [],
          unresolved_questions_count: 0,
          checks: [],
          blockers: [],
          next_step_en: 'Complete profile',
          next_step_ta: 'விவரங்களை நிரப்பவும்',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('InteractiveMap', () => {
  it('renders simulated map and triggers selection on pin click', () => {
    const onSelect = vi.fn()
    render(
      <InteractiveMap
        centres={[MOCK_CENTRE]}
        citizenLat={13.0338}
        citizenLng={80.268}
        citizenLabel="Mylapore"
        selectedId="sim_chn_santhome_verified"
        onSelect={onSelect}
      />,
    )
    expect(screen.getByRole('img', { name: /simulated participating/i })).toBeTruthy()
    const marker = screen.getByRole('button', { name: /Santhome Civic/i })
    fireEvent.click(marker)
    expect(onSelect).toHaveBeenCalledWith('sim_chn_santhome_verified')
  })
})

describe('ServiceSelectionPage (ChecklistPage)', () => {
  it('renders What certificate do you need heading, service cards, and Generate My Checklist CTA without model/env jargon', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { container } = render(
      <QueryClientProvider client={qc}>
        <I18nProvider>
          <WorkspaceProvider>
            <MemoryRouter>
              <ChecklistPage />
            </MemoryRouter>
          </WorkspaceProvider>
        </I18nProvider>
      </QueryClientProvider>,
    )
    expect(screen.getByRole('heading', { name: /What certificate do you need\?/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Income Certificate/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Community Certificate/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Nativity Certificate/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Generate My Checklist/i })).toBeTruthy()
    expect(container.textContent).not.toMatch(/qwen|sha256|\.env/i)
  })
})

describe('DocumentsPage', () => {
  it('shows relevant circumstance questions and hides unrelated community questions for Income certificate', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <I18nProvider>
          <WorkspaceProvider>
            <MemoryRouter>
              <DocumentsPage />
            </MemoryRouter>
          </WorkspaceProvider>
        </I18nProvider>
      </QueryClientProvider>,
    )
    expect(screen.getByText(/What is the primary occupation/i)).toBeTruthy()
    expect(screen.queryByText(/Which community category applies\?/i)).toBeNull()
    expect(screen.getByText(/Document Readiness/i)).toBeTruthy()
  })
})
