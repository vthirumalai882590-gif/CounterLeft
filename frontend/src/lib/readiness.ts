import type {
  CentreInfo,
  CertificateType,
  DecisionCode,
  EvaluationResult,
  PortalStatus,
  RecheckResponse,
} from './api'

export interface ComputedReadiness {
  totalUnits: number
  readyUnits: number
  progressPct: number
  isFullyReady: boolean
  missingDocs: { id: string; name_en: string; name_ta: string; level: string }[]
  unsatisfiedGroups: {
    groupId: string
    certificateType: CertificateType
    memberIds: string[]
  }[]
  unresolvedQuestions: { field: string; question_en: string; question_ta: string }[]
  uncertainCount: number
  hasDraftRules: boolean
  hasUnpublishedRules: boolean
}

export function computeDocumentReadiness(
  results: EvaluationResult[],
  documentsHeld: string[],
): ComputedReadiness {
  const held = new Set(documentsHeld)
  const seenStandalone = new Map<string, { id: string; name_en: string; name_ta: string; level: string }>()
  const seenGroups = new Map<string, { groupId: string; certificateType: CertificateType; memberIds: string[]; satisfied: boolean }>()
  const seenQuestions = new Map<string, { field: string; question_en: string; question_ta: string }>()
  const seenUncertain = new Set<string>()

  let hasDraftRules = false
  let hasUnpublishedRules = false

  for (const res of results) {
    if (res.status !== 'ok') {
      hasUnpublishedRules = true
    }
    if (res.disclosures && !res.disclosures.verified_rules) {
      hasDraftRules = true
    }

    for (const item of res.requirements) {
      if (item.group_id === null && !seenStandalone.has(item.document_id)) {
        seenStandalone.set(item.document_id, {
          id: item.document_id,
          name_en: item.name_en,
          name_ta: item.name_ta,
          level: item.level,
        })
      }
    }

    for (const grp of res.groups) {
      // Only count groups that actually have required members (never purely uncertain groups)
      if (grp.required_members.length === 0) continue
      const key = `${res.certificate_type}:${grp.group_id}`
      if (!seenGroups.has(key)) {
        seenGroups.set(key, {
          groupId: grp.group_id,
          certificateType: res.certificate_type,
          memberIds: grp.required_members,
          satisfied: grp.satisfied_by_profile || grp.required_members.some((id) => held.has(id)),
        })
      }
    }

    for (const q of res.questions) {
      if (!seenQuestions.has(q.field)) {
        seenQuestions.set(q.field, {
          field: q.field,
          question_en: q.question_en,
          question_ta: q.question_ta,
        })
      }
    }

    for (const u of res.uncertain_requirements) {
      seenUncertain.add(u.document_id)
    }
  }

  const standaloneList = Array.from(seenStandalone.values())
  const groupList = Array.from(seenGroups.values())

  const missingDocs = standaloneList.filter((d) => !held.has(d.id))
  const unsatisfiedGroups = groupList
    .filter((g) => !g.satisfied)
    .map(({ groupId, certificateType, memberIds }) => ({ groupId, certificateType, memberIds }))
  const unresolvedQuestions = Array.from(seenQuestions.values())

  // Total includes standalone docs + required alternative groups + unresolved question slots so unresolved never hits 100%
  const totalDocAndGroup = standaloneList.length + groupList.length
  const readyDocAndGroup =
    (standaloneList.length - missingDocs.length) + (groupList.length - unsatisfiedGroups.length)
  const totalUnits = totalDocAndGroup + unresolvedQuestions.length
  const readyUnits = readyDocAndGroup

  const isFullyReady =
    results.length > 0 &&
    !hasUnpublishedRules &&
    missingDocs.length === 0 &&
    unsatisfiedGroups.length === 0 &&
    unresolvedQuestions.length === 0 &&
    seenUncertain.size === 0

  let progressPct = 0
  if (totalUnits > 0) {
    progressPct = Math.round((readyUnits / totalUnits) * 100)
    if (!isFullyReady && progressPct >= 100) {
      progressPct = 95
    }
  }

  return {
    totalUnits: totalDocAndGroup,
    readyUnits: readyDocAndGroup,
    progressPct,
    isFullyReady,
    missingDocs,
    unsatisfiedGroups,
    unresolvedQuestions,
    uncertainCount: seenUncertain.size,
    hasDraftRules,
    hasUnpublishedRules,
  }
}

export function getDisplayStatus(
  centre: Pick<CentreInfo, 'operational_status' | 'freshness' | 'display_status'>,
): 'confirmed' | 'unconfirmed' | 'outdated' | 'unavailable' {
  if (centre.display_status) return centre.display_status
  if (centre.operational_status === 'unavailable') return 'unavailable'
  if (centre.operational_status === 'unconfirmed') {
    return centre.freshness === 'stale' ? 'outdated' : 'unconfirmed'
  }
  return 'confirmed'
}

export interface UnifiedDecisionAssessment {
  code: DecisionCode
  title: string
  subtitle: string
  reasons: string[]
  correctiveActionLabel: string
  correctiveRoute: 'documents' | 'centres' | 'reschedule' | 'confirm' | 'ready'
  recommendedDepartureHHMM: string
  expectedArrivalHHMM: string
  expectedFinishHHMM: string
  departureMarginMinutes: number
  cannotReachOnTime: boolean
  suggestedRescheduleHHMM?: string
  suggestedRescheduleDay?: 'today' | 'tomorrow'
  isSimulated: boolean
  hasDraftRules: boolean
}

export function computeUnifiedDecision(args: {
  readiness: ComputedReadiness
  recheck?: RecheckResponse
  centre?: CentreInfo
  portal?: PortalStatus
  certificateType: CertificateType
  queueMode: 'appointment' | 'walkin'
  plannedHhmm: string
  plannedDay: 'today' | 'tomorrow'
  departureMode: 'slot' | 'now'
  departureInMinutes: number
  prepBufferMinutes: number
}): UnifiedDecisionAssessment {
  const { readiness, recheck, centre } = args

  // Prefer server recheck values when loaded cleanly, otherwise compute consistent immediate local values
  const depIso = recheck?.timing.recommended_departure_iso
  const arrIso = recheck?.timing.estimated_arrival_iso
  const finIso = recheck?.timing.estimated_finish_iso

  const hhmmFromIso = (val?: string) => (val && val.length >= 16 ? `${val.slice(11, 16)} IST` : '—')

  const blockers: string[] = []
  const cautions: string[] = []

  if (readiness.hasUnpublishedRules) {
    blockers.push('No official or draft guideline pack loaded for a selected certificate.')
  }
  if (readiness.missingDocs.length > 0) {
    blockers.push(
      `${readiness.missingDocs.length} required document(s) still missing: ${readiness.missingDocs
        .slice(0, 3)
        .map((d) => d.name_en)
        .join(', ')}.`,
    )
  }
  if (readiness.unsatisfiedGroups.length > 0) {
    blockers.push(`${readiness.unsatisfiedGroups.length} alternative proof group(s) need at least 1 document marked.`)
  }
  if (readiness.unresolvedQuestions.length > 0) {
    blockers.push(
      `${readiness.unresolvedQuestions.length} circumstance question(s) still need confirmation to finalize requirements.`,
    )
  }

  if (recheck) {
    for (const b of recheck.blockers) {
      if (!blockers.includes(b) && !b.startsWith('Documents & eligibility incomplete:')) {
        blockers.push(b)
      }
    }
    for (const c of recheck.cautions) {
      if (!cautions.includes(c)) cautions.push(c)
    }
  }

  const cannotReachOnTime = Boolean(recheck?.timing.cannot_reach_on_time)
  const departureMarginMinutes = recheck?.timing.departure_slack_minutes ?? args.departureInMinutes
  const suggestedRescheduleHHMM = recheck?.timing.suggested_reschedule_hhmm
  const suggestedRescheduleDay = recheck?.timing.suggested_reschedule_day

  const serverCode = recheck?.decision_code
  const serverPortalOutage = Boolean(recheck?.suppress_redirection)
  const statusKind = centre ? getDisplayStatus(centre) : 'unconfirmed'
  const centreBlocked =
    Boolean(centre && (!centre.in_jurisdiction || !centre.supported_services.includes(args.certificateType))) ||
    statusKind === 'unavailable' ||
    Boolean(centre && (!centre.equipment.biometric_ready || !centre.equipment.connectivity_ok))

  let code: DecisionCode = 'confirm_centre_availability'

  if (serverPortalOutage) {
    code = 'reschedule_visit'
  } else if (!readiness.isFullyReady) {
    code = 'prepare_documents_first'
  } else if (serverCode) {
    code = serverCode
  } else if (centreBlocked) {
    code = 'choose_another_centre'
  } else if (cannotReachOnTime) {
    code = 'reschedule_visit'
  } else if (statusKind === 'outdated' || statusKind === 'unconfirmed' || cautions.length > 0) {
    code = 'confirm_centre_availability'
  } else if (recheck && recheck.verdict === 'go_ahead') {
    code = 'ready_to_leave'
  }

  if (code === 'prepare_documents_first') {
    return {
      code,
      title: 'Prepare Documents First',
      subtitle: 'Complete your checklist and answer open profile questions before heading out.',
      reasons: blockers.length > 0 ? blockers : ['Your document checklist is not yet 100% confirmed.'],
      correctiveActionLabel: 'Complete Document Checklist',
      correctiveRoute: 'documents',
      recommendedDepartureHHMM: hhmmFromIso(depIso),
      expectedArrivalHHMM: hhmmFromIso(arrIso),
      expectedFinishHHMM: hhmmFromIso(finIso),
      departureMarginMinutes,
      cannotReachOnTime,
      suggestedRescheduleHHMM,
      suggestedRescheduleDay,
      isSimulated: true,
      hasDraftRules: readiness.hasDraftRules,
    }
  }

  if (code === 'choose_another_centre') {
    return {
      code,
      title: 'Choose Another Centre',
      subtitle: 'This centre cannot process your application right now.',
      reasons: blockers.length > 0 ? blockers : ['Selected centre is unavailable, offline, or outside your taluk jurisdiction.'],
      correctiveActionLabel: 'Switch to Confirmed Centre',
      correctiveRoute: 'centres',
      recommendedDepartureHHMM: hhmmFromIso(depIso),
      expectedArrivalHHMM: hhmmFromIso(arrIso),
      expectedFinishHHMM: hhmmFromIso(finIso),
      departureMarginMinutes,
      cannotReachOnTime,
      suggestedRescheduleHHMM,
      suggestedRescheduleDay,
      isSimulated: true,
      hasDraftRules: readiness.hasDraftRules,
    }
  }

  if (code === 'reschedule_visit') {
    return {
      code,
      title: 'Reschedule Your Visit',
      subtitle: serverPortalOutage
        ? 'Shared TN e-Sevai portal is unavailable across all centres right now.'
        : 'Current timing cannot make this visit window or falls outside open hours.',
      reasons:
        blockers.length > 0
          ? blockers
          : ['Adjust your visit slot or wait for service conditions to clear.'],
      correctiveActionLabel:
        !serverPortalOutage && suggestedRescheduleHHMM
          ? `Use Suggested Slot (${suggestedRescheduleHHMM} ${suggestedRescheduleDay ?? 'today'})`
          : 'Adjust Visit Timing',
      correctiveRoute: 'reschedule',
      recommendedDepartureHHMM: hhmmFromIso(depIso),
      expectedArrivalHHMM: hhmmFromIso(arrIso),
      expectedFinishHHMM: hhmmFromIso(finIso),
      departureMarginMinutes,
      cannotReachOnTime,
      suggestedRescheduleHHMM,
      suggestedRescheduleDay,
      isSimulated: true,
      hasDraftRules: readiness.hasDraftRules,
    }
  }

  if (code === 'confirm_centre_availability') {
    return {
      code,
      title: 'Confirm Centre Availability',
      subtitle: 'Centre information is outdated or unverified, or service may face delays.',
      reasons:
        cautions.length > 0
          ? cautions
          : ['Confirm live operator presence via WhatsApp / advance enquiry before travelling.'],
      correctiveActionLabel: 'Confirm with Centre / Browse Alternatives',
      correctiveRoute: 'confirm',
      recommendedDepartureHHMM: hhmmFromIso(depIso),
      expectedArrivalHHMM: hhmmFromIso(arrIso),
      expectedFinishHHMM: hhmmFromIso(finIso),
      departureMarginMinutes,
      cannotReachOnTime,
      suggestedRescheduleHHMM,
      suggestedRescheduleDay,
      isSimulated: true,
      hasDraftRules: readiness.hasDraftRules,
    }
  }

  return {
    code: 'ready_to_leave',
    title: 'Ready to Leave',
    subtitle:
      'Checklist complete and simulated centre checks passed — confirm draft rule originals before real-world travel.',
    reasons: [
      'All required documents and alternative groups are marked in your checklist.',
      'Centre is confirmed open, in your jurisdiction, with hardware ready and standard ₹60 fee.',
      'Recommended departure time, travel duration, and queue completion fit operating hours.',
    ],
    correctiveActionLabel: 'Save Visit Reminder',
    correctiveRoute: 'ready',
    recommendedDepartureHHMM: hhmmFromIso(depIso),
    expectedArrivalHHMM: hhmmFromIso(arrIso),
    expectedFinishHHMM: hhmmFromIso(finIso),
    departureMarginMinutes,
    cannotReachOnTime,
    suggestedRescheduleHHMM,
    suggestedRescheduleDay,
    isSimulated: true,
    hasDraftRules: readiness.hasDraftRules,
  }
}
