import { describe, expect, it } from 'vitest'

import type { CentreInfo, EvaluationResult, RecheckResponse } from './api'
import { computeDocumentReadiness, computeUnifiedDecision, getDisplayStatus } from './readiness'

const BASE_EVAL: EvaluationResult = {
  status: 'ok',
  certificate_type: 'income',
  ruleset: {
    pack_id: 'income',
    certificate_type: 'income',
    version: '2026.1',
    status: 'draft',
    verified: false,
    verified_by: null,
    checksum: 'sha256:abc',
    bundle_digest: 'sha256:def',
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
    {
      document_id: 'ration_card',
      name_en: 'Ration card',
      name_ta: 'குடும்ப அட்டை',
      is_identity: false,
      level: 'alternative',
      group_id: 'inc_address_proof',
      rule_codes: ['inc_base'],
      citations: [],
      frequency: null,
      note_en: null,
      note_ta: null,
    },
    {
      document_id: 'voter_id',
      name_en: 'Voter ID',
      name_ta: 'வாக்காளர் அட்டை',
      is_identity: true,
      level: 'alternative',
      group_id: 'inc_address_proof',
      rule_codes: ['inc_base'],
      citations: [],
      frequency: null,
      note_en: null,
      note_ta: null,
    },
  ],
  uncertain_requirements: [],
  groups: [
    {
      group_id: 'inc_address_proof',
      any_of: ['ration_card', 'voter_id'],
      required_members: ['ration_card', 'voter_id'],
      uncertain_members: [],
      satisfied_by_profile: false,
    },
    {
      group_id: 'inc_salaried_proof',
      any_of: ['salary_slip', 'employer_certificate'],
      required_members: [],
      uncertain_members: ['salary_slip', 'employer_certificate'],
      satisfied_by_profile: false,
    },
  ],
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
}

const SAMPLE_CENTRE: CentreInfo = {
  id: 'sim_chn_santhome_verified',
  name_en: 'Santhome Civic e-Sevai Hub (SIMULATED)',
  name_ta: 'சாந்தோம்',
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
}

describe('computeDocumentReadiness', () => {
  it('counts alternative proof groups as 1 satisfied once any 1 member is held and ignores purely uncertain groups', () => {
    const partial = computeDocumentReadiness([BASE_EVAL], ['photo'])
    expect(partial.totalUnits).toBe(2) // 1 mandatory + 1 required group (ignores empty inc_salaried_proof)
    expect(partial.readyUnits).toBe(1)
    expect(partial.isFullyReady).toBe(false)

    const ready = computeDocumentReadiness([BASE_EVAL], ['photo', 'ration_card'])
    expect(ready.totalUnits).toBe(2)
    expect(ready.readyUnits).toBe(2)
    expect(ready.progressPct).toBe(100)
    expect(ready.isFullyReady).toBe(true)
  })

  it('prevents marking fully ready when unresolved questions or uncertain items remain', () => {
    const withQuestion: EvaluationResult = {
      ...BASE_EVAL,
      questions: [
        {
          field: 'occupation',
          question_en: 'Occupation?',
          question_ta: 'தொழில்?',
          options: ['daily_wage'],
          affects_rule_codes: ['inc_salaried'],
        },
      ],
    }
    const res = computeDocumentReadiness([withQuestion], ['photo', 'ration_card'])
    expect(res.isFullyReady).toBe(false)
    expect(res.progressPct).toBeLessThan(100)
    expect(res.unresolvedQuestions).toHaveLength(1)
  })
})

describe('getDisplayStatus and computeUnifiedDecision', () => {
  it('distinguishes confirmed, outdated, unconfirmed, and unavailable statuses', () => {
    expect(getDisplayStatus(SAMPLE_CENTRE)).toBe('confirmed')
    expect(
      getDisplayStatus({ operational_status: 'unconfirmed', freshness: 'stale' }),
    ).toBe('outdated')
    expect(
      getDisplayStatus({ operational_status: 'unconfirmed', freshness: 'aging' }),
    ).toBe('unconfirmed')
    expect(
      getDisplayStatus({ operational_status: 'unavailable', freshness: 'fresh' }),
    ).toBe('unavailable')
  })

  it('never returns ready_to_leave when documents are incomplete even if server recheck passed', () => {
    const incomplete = computeDocumentReadiness([BASE_EVAL], [])
    const fakeOkRecheck: RecheckResponse = {
      verdict: 'go_ahead',
      decision_code: 'ready_to_leave',
      recommended_cta: 'Leave',
      suppress_redirection: false,
      centre: SAMPLE_CENTRE,
      portal: {
        id: 'tn',
        portal_name: 'TN e-Sevai',
        status: 'operational',
        affected_services: [],
        source_type: 'operator_reported',
        note_en: 'OK',
        note_ta: 'OK',
        updated_at: '2026-12-13T10:00:00+05:30',
        age_minutes: 5,
        is_simulated: true,
      },
      timing: {
        checked_at: '2026-12-13T10:00:00+05:30',
        departure_in_minutes: 0,
        departure_slack_minutes: 20,
        cannot_reach_on_time: false,
        recommended_departure_iso: '2026-12-13T10:15:00+05:30',
        travel_minutes: 8,
        prep_buffer_minutes: 15,
        estimated_arrival_iso: '2026-12-13T10:38:00+05:30',
        estimated_wait_minutes: 4,
        service_duration_minutes: 8,
        estimated_finish_iso: '2026-12-13T10:50:00+05:30',
      },
      findings: [],
      blockers: [],
      cautions: [],
      alternatives: [],
      is_simulated: true,
    }

    const decision = computeUnifiedDecision({
      readiness: incomplete,
      recheck: fakeOkRecheck,
      centre: SAMPLE_CENTRE,
      certificateType: 'income',
      queueMode: 'appointment',
      plannedHhmm: '10:30',
      plannedDay: 'tomorrow',
      departureMode: 'slot',
      departureInMinutes: 10,
      prepBufferMinutes: 15,
    })

    expect(decision.code).toBe('prepare_documents_first')
    expect(decision.title).toBe('Prepare Documents First')
  })
})
