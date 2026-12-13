import type { CertificateType, CitizenProfile, EvaluationResult } from './api'
import type { Locale } from './i18n'

export interface FieldOption {
  value: string
  label: string
  ta: string
}

export interface ProfileQuestionSpec {
  key: keyof Omit<CitizenProfile, 'documents_held'>
  label: Record<Locale, string>
  helper: Record<Locale, string>
  relevantTo?: CertificateType[]
  options: FieldOption[]
}

export const CERT_META: Record<
  CertificateType,
  {
    en: string
    ta: string
    hi: string
    tanglish: string
    desc: Record<Locale, string>
    code: string
    feeInr: number
    timeline: Record<Locale, string>
  }
> = {
  income: {
    en: 'Income Certificate',
    ta: 'வருமானச் சான்றிதழ்',
    hi: 'आय प्रमाणपत्र',
    tanglish: 'Income Certificate',
    desc: {
      en: 'For college scholarships, fee concessions, welfare schemes, and loans.',
      ta: 'கல்வி உதவித்தொகை, கட்டணச் சலுகை மற்றும் நலத்திட்டங்களுக்கு.',
      hi: 'छात्रवृत्ति, शुल्क छूट, कल्याण योजनाओं और ऋण के लिए।',
      tanglish: 'Scholarship, fee concession, welfare scheme matrum bank loan-ku.',
    },
    code: 'REV-103',
    feeInr: 60,
    timeline: {
      en: '7–15 working days',
      ta: '7–15 வேலை நாட்கள்',
      hi: '7–15 कार्य दिवस',
      tanglish: '7–15 working days',
    },
  },
  community: {
    en: 'Community Certificate',
    ta: 'சாதிச் சான்றிதழ்',
    hi: 'समुदाय / जाति प्रमाणपत्र',
    tanglish: 'Community Certificate',
    desc: {
      en: 'For reserved category verification in education, jobs, and state benefits.',
      ta: 'கல்வி சேர்க்கை, வேலைவாய்ப்பு மற்றும் அரசு சலுகைகளுக்கான சாதிச் சான்று.',
      hi: 'शिक्षा, रोजगार और राज्य लाभों में श्रेणी सत्यापन के लिए।',
      tanglish: 'School/college admission, job matrum reservation verification-ku.',
    },
    code: 'REV-101',
    feeInr: 60,
    timeline: {
      en: 'Up to 15 working days',
      ta: '15 வேலை நாட்கள் வரை',
      hi: '15 कार्य दिवस तक',
      tanglish: '15 working days varai',
    },
  },
  nativity: {
    en: 'Nativity Certificate',
    ta: 'இருப்பிடச் சான்றிதழ்',
    hi: 'निवास / मूल प्रमाणपत्र',
    tanglish: 'Nativity Certificate',
    desc: {
      en: 'Proves Tamil Nadu birth or continuous residence for admissions and domicile quota.',
      ta: 'தமிழ்நாடு பிறப்பு அல்லது தொடர் வசிப்பிடத்தை உறுதிப்படுத்த.',
      hi: 'प्रवेश और राज्य कोटे के लिए तमिलनाडु जन्म या निवास प्रमाण।',
      tanglish: 'Tamil Nadu-la pirandha illa thodarndhu irukura domicile proof-ku.',
    },
    code: 'REV-102',
    feeInr: 60,
    timeline: {
      en: 'Up to 15 working days',
      ta: '15 வேலை நாட்கள் வரை',
      hi: '15 कार्य दिवस तक',
      tanglish: '15 working days varai',
    },
  },
}

export const PROFILE_QUESTIONS: ProfileQuestionSpec[] = [
  {
    key: 'applicant_type',
    label: {
      en: 'Who is applying for this certificate?',
      ta: 'இந்த சான்றிதழ் யாருக்கு தேவை?',
      hi: 'यह प्रमाणपत्र किसके लिए है?',
      tanglish: 'Indha certificate yaarukku apply panreenga?',
    },
    helper: {
      en: 'Helps determine whether counter consent or family relationship proof applies.',
      ta: 'குடும்ப உறுப்பினர் சார்பாக விண்ணப்பிக்கும்போது கூடுதல் சான்று தேவையா என அறிய உதவும்.',
      hi: 'यह तय करने में मदद करता है कि काउंटर सहमति या पारिवारिक प्रमाण आवश्यक है या नहीं।',
      tanglish: 'Neengale apply panreengala illa family member-kaga va nu solla.',
    },
    options: [
      { value: 'self', label: 'Myself', ta: 'எனக்கே' },
      { value: 'family_member', label: 'Family member', ta: 'குடும்ப உறுப்பினர்' },
      { value: 'other', label: 'Assisting someone else', ta: 'மற்றவர் சார்பாக' },
    ],
  },
  {
    key: 'purpose',
    label: {
      en: 'What is the main purpose?',
      ta: 'முக்கிய காரணம் என்ன?',
      hi: 'मुख्य उद्देश्य क्या है?',
      tanglish: 'Edhukaga indha certificate venum?',
    },
    helper: {
      en: 'Students and scholarship applicants may need a school/college bonafide record.',
      ta: 'கல்வி / உதவித்தொகை எனில் பள்ளி அல்லது கல்லூரி படிப்பு சான்றிதழ் சேர்க்கப்படும்.',
      hi: 'छात्रवृत्ति या शिक्षा के लिए स्कूल/कॉलेज बोनाफाइड प्रमाण जोड़ा जाता है।',
      tanglish: 'Education / scholarship-na school bonafide record ketpanga.',
    },
    options: [
      { value: 'education', label: 'Education / Scholarship', ta: 'கல்வி / உதவித்தொகை' },
      { value: 'employment', label: 'Employment', ta: 'வேலைவாய்ப்பு' },
      { value: 'welfare_scheme', label: 'Welfare scheme', ta: 'அரசு நலத்திட்டம்' },
      { value: 'bank_or_loan', label: 'Bank / Loan', ta: 'வங்கி / கடன்' },
      { value: 'other', label: 'Other purpose', ta: 'பிற தேவை' },
    ],
  },
  {
    key: 'occupation',
    relevantTo: ['income'],
    label: {
      en: 'What is the primary occupation of the earning member / applicant?',
      ta: 'விண்ணப்பதாரர் / குடும்பத்தின் முக்கிய தொழில் என்ன?',
      hi: 'मुख्य व्यवसाय क्या है?',
      tanglish: 'Mukkiya thozhil / occupation enna?',
    },
    helper: {
      en: 'Salaried, agricultural, daily-wage, and student profiles require different income proofs.',
      ta: 'சம்பளதாரர், விவசாயம், தினக்கூலி, மாணவர் ஆகியோருக்கு வெவ்வேறு சான்றுகள் பொருந்தும்.',
      hi: 'वेतनभोगी, कृषि, दैनिक मजदूरी और छात्र के लिए अलग दस्तावेज़ लागू होते हैं।',
      tanglish: 'Salaried, agriculture, daily wage-ku different income proof venum.',
    },
    options: [
      { value: 'daily_wage', label: 'Daily wage worker', ta: 'தினக்கூலி' },
      { value: 'salaried_private', label: 'Salaried (private)', ta: 'தனியார் பணி' },
      { value: 'salaried_government', label: 'Salaried (government)', ta: 'அரசுப் பணி' },
      { value: 'self_employed', label: 'Self-employed / business', ta: 'சுயதொழில்' },
      { value: 'agriculture', label: 'Agriculture / farming', ta: 'விவசாயம்' },
      { value: 'student', label: 'Student', ta: 'மாணவர்' },
      { value: 'unemployed', label: 'Currently unemployed', ta: 'வேலையில்லாதவர்' },
      { value: 'retired', label: 'Retired / pensioner', ta: 'ஓய்வூதியதாரர்' },
      { value: 'other', label: 'Other', ta: 'மற்றவை' },
    ],
  },
  {
    key: 'income_band',
    relevantTo: ['income'],
    label: {
      en: 'Approximate annual household income',
      ta: 'ஆண்டு குடும்ப வருமான வரம்பு',
      hi: 'अनुमानित वार्षिक पारिवारिक आय',
      tanglish: 'Varushathukku approximate income evlo?',
    },
    helper: {
      en: 'Only used to check whether bank statements or Form 16 are additionally requested.',
      ta: 'வங்கி கணக்கு அறிக்கை அல்லது படிவம் 16 தேவையா என்பதை அறிய மட்டுமே.',
      hi: 'केवल यह जांचने के लिए कि बैंक स्टेटमेंट या फॉर्म 16 आवश्यक है या नहीं।',
      tanglish: 'Bank statement illa Form 16 thevaiya nu paaka mattum.',
    },
    options: [
      { value: 'below_1l', label: 'Below ₹1 lakh', ta: '₹1 லட்சத்திற்கும் கீழ்' },
      { value: 'band_1l_2_5l', label: '₹1L – ₹2.5L', ta: '₹1 – ₹2.5 லட்சம்' },
      { value: 'band_2_5l_5l', label: '₹2.5L – ₹5L', ta: '₹2.5 – ₹5 லட்சம்' },
      { value: 'above_5l', label: 'Above ₹5 lakh', ta: '₹5 லட்சத்திற்கு மேல்' },
    ],
  },
  {
    key: 'community',
    relevantTo: ['community'],
    label: {
      en: 'Which community category applies?',
      ta: 'எந்த சமூகப் பிரிவு பொருந்துகிறது?',
      hi: 'कौन-सी समुदाय श्रेणी लागू होती है?',
      tanglish: 'Endha community category apply panreenga?',
    },
    helper: {
      en: 'Helps include lineage certificate and school Transfer Certificate checks.',
      ta: 'பெற்றோர் / உடன்பிறந்தவர் சாதிச் சான்று மற்றும் பள்ளி TC சான்றுகளைத் தேர்ந்தெடுக்க உதவும்.',
      hi: 'माता-पिता/भाई-बहन प्रमाण और स्कूल टीसी शामिल करने के लिए।',
      tanglish: 'Parent community certificate / school TC rules-a kaatta udhavum.',
    },
    options: [
      { value: 'bc', label: 'BC', ta: 'BC' },
      { value: 'bcm', label: 'BCM', ta: 'BCM' },
      { value: 'mbc', label: 'MBC', ta: 'MBC' },
      { value: 'dnc', label: 'DNC', ta: 'DNC' },
      { value: 'sc', label: 'SC', ta: 'SC' },
      { value: 'sca', label: 'SCA', ta: 'SCA' },
      { value: 'st', label: 'ST', ta: 'ST' },
      { value: 'other', label: 'Other', ta: 'பிற பிரிவு' },
    ],
  },
  {
    key: 'nativity_claim',
    relevantTo: ['nativity', 'community'],
    label: {
      en: 'Birthplace / Tamil Nadu origin',
      ta: 'பிறந்த இடம் / தமிழ்நாடு பூர்வீகம்',
      hi: 'जन्म स्थान / तमिलनाडु मूल',
      tanglish: 'Pirantha edam / nativity detail',
    },
    helper: {
      en: 'Select whether born in Tamil Nadu or relocated here for work/residence.',
      ta: 'தமிழ்நாட்டில் பிறந்தவரா அல்லது பின்னர் குடியேறியவரா என்பதைத் தேர்ந்தெடுக்கவும்.',
      hi: 'चुनें कि जन्म तमिलनाडु में हुआ या बाद में यहाँ आए।',
      tanglish: 'TN-la pirandheengala illa veliyila irundhu vandheengala?',
    },
    options: [
      { value: 'born_in_tamil_nadu', label: 'Born in Tamil Nadu', ta: 'தமிழ்நாட்டில் பிறந்தவர்' },
      { value: 'born_outside_tamil_nadu', label: 'Born outside TN', ta: 'வெளி மாநிலத்தில் பிறந்தவர்' },
      { value: 'moved_to_tamil_nadu', label: 'Moved to Tamil Nadu', ta: 'தமிழ்நாட்டிற்கு குடியேறியவர்' },
    ],
  },
  {
    key: 'residency_duration',
    relevantTo: ['nativity'],
    label: {
      en: 'How long has the applicant continuously lived in Tamil Nadu?',
      ta: 'எவ்வளவு காலமாக தமிழ்நாட்டில் தொடர்ந்து வசிக்கிறீர்கள்?',
      hi: 'तमिलनाडु में कितने समय से रह रहे हैं?',
      tanglish: 'Tamil Nadu-la evlo naal-a thodarndhu irukkeenga?',
    },
    helper: {
      en: '5+ years continuous residence may unlock long-term rental, property tax, or school study proofs.',
      ta: '5 ஆண்டுகளுக்கு மேல் எனில் வாடகை ஒப்பந்தம், வீட்டு வரி அல்லது பள்ளி சான்று தேவைப்படலாம்.',
      hi: '5+ वर्ष के निवास पर किराया, संपत्ति कर या स्कूल अध्ययन प्रमाण लागू हो सकते हैं।',
      tanglish: '5+ years stay-na rental agreement, tax receipt illa school proof ketpanga.',
    },
    options: [
      { value: 'since_birth', label: 'Since birth', ta: 'பிறப்பிலிருந்து' },
      { value: 'over_10_years', label: 'Over 10 years', ta: '10 ஆண்டுகளுக்கு மேல்' },
      { value: 'years_5_10', label: '5–10 years', ta: '5–10 ஆண்டுகள்' },
      { value: 'under_5_years', label: 'Under 5 years', ta: '5 ஆண்டுகளுக்குக் கீழ்' },
    ],
  },
]

const GROUP_TITLES: Record<string, { en: string; ta: string }> = {
  inc_address_proof: { en: 'Current Address Proof', ta: 'தற்போதைய முகவரி சான்று' },
  inc_salaried_proof: { en: 'Salaried Earnings Proof', ta: 'சம்பள வருமான சான்று' },
  inc_agri_land_proof: { en: 'Agricultural Land Record Proof', ta: 'விவசாய நில ஆவணச் சான்று' },
  inc_student_record: { en: 'Student Educational Proof', ta: 'மாணவர் கல்வி ஆதார ஆவணம்' },
  com_address_proof: { en: 'Current Address Proof', ta: 'தற்போதைய முகவரி சான்று' },
  com_lineage_proof: { en: 'Parent / Sibling Community Proof', ta: 'பெற்றோர் / உடன்பிறந்தவர் சாதி சான்று' },
  com_school_study_proof: { en: 'School Record Mentioning Community', ta: 'சமூகம் குறிப்பிட்ட பள்ளி சான்று' },
  com_residency_proof: { en: 'Long-Term TN Residence Proof', ta: 'நீண்டகால இருப்பிட சான்று' },
  nat_address_proof: { en: 'Current Address Proof', ta: 'தற்போதைய முகவரி சான்று' },
  nat_school_proof: { en: 'Tamil Nadu Schooling Proof', ta: 'தமிழ்நாடு பள்ளிப்படிப்பு சான்று' },
  nat_residence_evidence: { en: 'Continuous Residence Property / Rental Proof', ta: 'தொடர் வசிப்பிட / சொத்து சான்று' },
}

export function humanGroupTitle(groupId: string, locale: Locale): string {
  const found = GROUP_TITLES[groupId]
  if (found) return locale === 'ta' ? found.ta : found.en
  return groupId.replace(/^(inc|com|nat)_/, '').replace(/_/g, ' ')
}

export function humanStatusSource(source: string, locale: Locale): string {
  if (locale === 'ta') {
    if (source === 'independently_verified') return 'சுயாதீனமாக சரிபார்க்கப்பட்டது'
    if (source === 'operator_reported') return 'மைய ஆபரேட்டர் தகவல்'
    return 'குடிமக்கள் கருத்து'
  }
  if (source === 'independently_verified') return 'Independently verified'
  if (source === 'operator_reported') return 'Operator update'
  return 'Citizen report'
}

export function humanFrequency(freq: string | null): string | null {
  if (!freq) return null
  if (freq === 'last_3_months') return 'Last 3 months'
  if (freq === 'last_6_months') return 'Last 6 months'
  return freq.replace(/_/g, ' ')
}

export function humanProfileValue(field: string, value: string, locale: Locale): string {
  const q = PROFILE_QUESTIONS.find((item) => item.key === field)
  const opt = q?.options.find((o) => o.value === value)
  if (!opt) return value.replace(/_/g, ' ')
  return locale === 'ta' ? opt.ta : opt.label
}

export interface DocumentGuidance {
  whyNeeded: { en: string; ta: string }
  howToGet: { en: string; ta: string }
  formatTip: string
}

const DOC_GUIDANCE: Record<string, DocumentGuidance> = {
  photo: {
    whyNeeded: {
      en: 'Printed directly on your Tamil Nadu revenue certificate.',
      ta: 'சான்றிதழில் அச்சிடுவதற்காக விண்ணப்பதாரரின் புகைப்படம்.',
    },
    howToGet: {
      en: 'Take a recent passport photo with plain light background; keep JPEG under 200 KB for e-Sevai upload.',
      ta: 'வெளிர் பின்னணியில் எடுத்த சமீபத்திய பாஸ்போர்ட் புகைப்படம் (200 KB-க்குள் JPEG).',
    },
    formatTip: 'JPEG/PNG, under 200 KB',
  },
  aadhaar: {
    whyNeeded: {
      en: 'Verifies applicant identity and e-Sevai CAN linking at the counter.',
      ta: 'விண்ணப்பதாரரின் அடையாளம் மற்றும் CAN இணைப்பைச் சரிபார்க்க.',
    },
    howToGet: {
      en: 'Carry original card or photocopy, or download mAadhaar/UIDAI e-Aadhaar PDF beforehand.',
      ta: 'அசல்/நகல் ஆதார் அட்டை அல்லது UIDAI இணையதளத்தில் பதிவிறக்கிய e-Aadhaar PDF.',
    },
    formatTip: 'Photocopy or masked e-Aadhaar (never enter number in this app)',
  },
  self_declaration: {
    whyNeeded: {
      en: 'Signed statement confirming family income, community, or residence facts for VAO inquiry.',
      ta: 'VAO சரிபார்ப்பிற்கான விண்ணப்பதாரரின் கையொப்பமிட்ட உறுதிமொழி.',
    },
    howToGet: {
      en: 'Provided at every e-Sevai counter or downloadable from tnesevai.tn.gov.in; sign in pen or let operator generate it with you.',
      ta: 'அனைத்து இ-சேவை மையத்திலும் அல்லது tnesevai.tn.gov.in-லும் படிவம் கிடைக்கும்; கையொப்பமிட்டுச் சேர்க்கவும்.',
    },
    formatTip: 'Signed 1-page PDF scan (< 200 KB)',
  },
  ration_card: {
    whyNeeded: {
      en: 'Primary proof of household members and residential address in Tamil Nadu.',
      ta: 'குடும்ப உறுப்பினர்கள் மற்றும் தமிழ்நாடு முகவரிக்கான முக்கிய ஆதாரம்.',
    },
    howToGet: {
      en: 'Download Smart Family Card PDF free on tnpds.gov.in using registered mobile OTP, or bring physical card photocopy.',
      ta: 'tnpds.gov.in-ல் ஸ்மார்ட் குடும்ப அட்டை நகலைப் பதிவிறக்கவும் அல்லது அசல் அட்டை நகல்.',
    },
    formatTip: 'Both sides of Smart Card (< 200 KB PDF)',
  },
  voter_id: {
    whyNeeded: {
      en: 'Accepted alternative government address proof.',
      ta: 'மாற்று முகவரிச் சான்றாக ஏற்கப்படுகிறது.',
    },
    howToGet: {
      en: 'Download digital e-EPIC from voters.eci.gov.in or bring EPIC card photocopy.',
      ta: 'voters.eci.gov.in-ல் e-EPIC பதிவிறக்கவும் அல்லது வாக்காளர் அட்டை நகல்.',
    },
    formatTip: 'Clear front & back copy',
  },
  utility_bill: {
    whyNeeded: {
      en: 'Recent electricity (TANGEDCO), water, or PNG gas bill confirms current local address.',
      ta: 'தற்போதைய முகவரியை உறுதிப்படுத்த மின்சாரம்/தண்ணீர்/எரிவாயு கட்டண ரசீது.',
    },
    howToGet: {
      en: 'Download latest receipt from TANGEDCO (tangedco.org) or your gas/water billing app.',
      ta: 'TANGEDCO இணையதளம் அல்லது சமீபத்திய மின்/தண்ணீர் கட்டண ரசீது.',
    },
    formatTip: 'Last 3 months receipt',
  },
  rental_agreement: {
    whyNeeded: {
      en: 'Proves residential stay at your current rented Tamil Nadu address.',
      ta: 'வாடகை வீட்டில் வசிப்பதற்கான முகவரிச் சான்று.',
    },
    howToGet: {
      en: 'Carry valid signed tenancy agreement with landlord/tenant details covering your current stay.',
      ta: 'தற்போதைய முகவரிக்கான கையொப்பமிட்ட வாடகை ஒப்பந்த நகல்.',
    },
    formatTip: 'Scanned PDF with both parties signed',
  },
  salary_slip: {
    whyNeeded: {
      en: 'Shows actual monthly earnings when salaried.',
      ta: 'மாதாந்திர சம்பள வருமானத்தை உறுதிப்படுத்த.',
    },
    howToGet: {
      en: 'Collect last 3 months stamped pay slips from your company HR / payroll portal.',
      ta: 'நிறுவன HR / சம்பளப் பிரிவிலிருந்து கடந்த 3 மாத சம்பள சீட்டு.',
    },
    formatTip: 'Last 3 monthly slips combined',
  },
  employer_certificate: {
    whyNeeded: {
      en: 'Alternative earnings proof if printed monthly pay slips are unavailable.',
      ta: 'சம்பள சீட்டு இல்லாதபோது நிறுவன வருமானச் சான்றிதழ்.',
    },
    howToGet: {
      en: 'Request an annual gross salary letter on company letterhead signed by your employer/HR.',
      ta: 'நிறுவனத்தின் லெட்டர்ஹெட்டில் கையொப்பமிட்ட வருமானக் கடிதம் பெறவும்.',
    },
    formatTip: 'Letterhead copy with stamp',
  },
  form_16: {
    whyNeeded: {
      en: 'Requested during revenue verification for higher salaried income bands.',
      ta: 'உயர் வருமான பிரிவுகளுக்கு வருவாய் ஆய்வின்போது கேட்கப்படலாம்.',
    },
    howToGet: {
      en: 'Obtain Part A/B Form 16 from your employer or Income Tax e-Filing portal.',
      ta: 'உங்கள் நிறுவனத்திடமிருந்து அல்லது வருமான வரி இணையதளத்திலிருந்து பெறவும்.',
    },
    formatTip: 'Latest financial year PDF',
  },
  bank_statement: {
    whyNeeded: {
      en: 'Helps corroborate declared income for self-employed or non-salaried brackets.',
      ta: 'சுயதொழில் வருமானத்தை உறுதிப்படுத்த உதவும்.',
    },
    howToGet: {
      en: 'Download last 6 months passbook / PDF statement via mobile banking or visit home branch.',
      ta: 'மொபைல் வங்கி செயலி அல்லது வங்கிக் கிளையிலிருந்து 6 மாத அறிக்கை.',
    },
    formatTip: '6 months summary PDF',
  },
  pan_card: {
    whyNeeded: {
      en: 'Often checked for higher income bands above ₹2.5L during assessment.',
      ta: '₹2.5 லட்சத்திற்கு மேல் வருமான சரிபார்ப்பின்போது தேவைப்படலாம்.',
    },
    howToGet: {
      en: 'Carry copy or download e-PAN via DigiLocker / NSDL.',
      ta: 'DigiLocker மூலம் e-PAN அல்லது கார்டு நகல் (எண்ணை உள்ளிட வேண்டாம்).',
    },
    formatTip: 'Photocopy (never enter PAN number in app)',
  },
  patta: {
    whyNeeded: {
      en: 'Verifies land ownership for agricultural income verification.',
      ta: 'விவசாய நில உரிமையை உறுதிப்படுத்த பட்டா சான்று.',
    },
    howToGet: {
      en: 'Download signed e-Patta PDF free from Tamil Nadu eservices.tn.gov.in.',
      ta: 'eservices.tn.gov.in இணையதளத்திலிருந்து இலவச e-Patta பதிவிறக்கவும்.',
    },
    formatTip: 'eservices.tn.gov.in signed PDF',
  },
  chitta: {
    whyNeeded: {
      en: 'Alternative Tamil Nadu land revenue register showing cultivation holdings.',
      ta: 'நிலப் பரப்பளவு மற்றும் சாகுபடி விவரம் கொண்ட சிட்டா சான்று.',
    },
    howToGet: {
      en: 'Download Patta & Chitta Extract online on eservices.tn.gov.in or collect from VAO.',
      ta: 'eservices.tn.gov.in அல்லது VAO அலுவலகத்தில் பெறலாம்.',
    },
    formatTip: 'TN Land Records PDF',
  },
  property_tax_receipt: {
    whyNeeded: {
      en: 'Evidence of long-term local body residence / ownership.',
      ta: 'நீண்டகால வசிப்பிடத்திற்கான வீட்டு வரி ரசீது.',
    },
    howToGet: {
      en: 'Download paid corporation/municipality/panchayat tax receipt online or from local body office.',
      ta: 'மாநகராட்சி/நகராட்சி/ஊராட்சி இணையதளம் அல்லது அலுவலகத்தில் ரசீது பெறவும்.',
    },
    formatTip: 'Latest paid tax receipt',
  },
  birth_certificate: {
    whyNeeded: {
      en: 'Establishes place and date of birth in Tamil Nadu.',
      ta: 'தமிழ்நாட்டில் பிறந்த இடம் மற்றும் தேதியை உறுதிப்படுத்த.',
    },
    howToGet: {
      en: 'Download digitized certificate on crstn.org (Civil Registration System TN) or collect from Corporation/Municipality.',
      ta: 'crstn.org இணையதளம் அல்லது மாநகராட்சி/நகராட்சி அலுவலகத்தில் பெறலாம்.',
    },
    formatTip: 'Photocopy or QR-verified PDF',
  },
  school_certificate: {
    whyNeeded: {
      en: 'Confirms years of schooling in Tamil Nadu or documented community.',
      ta: 'தமிழ்நாட்டில் படித்த ஆண்டுகள் அல்லது சமூகப் பதிவை உறுதிப்படுத்த.',
    },
    howToGet: {
      en: 'Carry marksheets / study record from your last attended TN school or retrieve from DigiLocker.',
      ta: 'பள்ளி சான்றிதழ் நகல் அல்லது DigiLocker-லிருந்து பெறவும்.',
    },
    formatTip: 'Clear scanned copy',
  },
  transfer_certificate: {
    whyNeeded: {
      en: 'Common primary school proof showing community entry and study timeline.',
      ta: 'சமூகம் மற்றும் பள்ளிப்படிப்பு காலத்தைக் காட்டும் முக்கிய TC சான்று.',
    },
    howToGet: {
      en: 'Carry applicant’s or parent’s school/college Transfer Certificate (TC) photocopy.',
      ta: 'விண்ணப்பதாரர் அல்லது பெற்றோரின் பள்ளி/கல்லூரி TC நகல்.',
    },
    formatTip: 'Highlight community / nativity field clearly',
  },
  bonafide_certificate: {
    whyNeeded: {
      en: 'Supports active student status for scholarships or fee waivers.',
      ta: 'மாணவர் உதவித்தொகைக்கு தற்போதைய படிப்பை உறுதிப்படுத்த.',
    },
    howToGet: {
      en: 'Request signed bonafide / study certificate from your school principal or college office.',
      ta: 'பள்ளி அல்லது கல்லூரி அலுவலகத்தில் Bonafide சான்றிதழ் பெறவும்.',
    },
    formatTip: 'Stamped institutional letter',
  },
  mark_sheet: {
    whyNeeded: {
      en: 'Board marksheet (10th/12th) corroborates parent names and TN schooling.',
      ta: 'பெற்றோர் பெயர் மற்றும் தமிழ்நாடு பள்ளிப்படிப்பை உறுதிப்படுத்த 10/12 மதிப்பெண் பட்டியல்.',
    },
    howToGet: {
      en: 'Use TN Directorate of Govt Examinations copy or DigiLocker verified marksheet.',
      ta: 'மதிப்பெண் பட்டியல் நகல் அல்லது DigiLocker நகல்.',
    },
    formatTip: 'Photocopy or DigiLocker PDF',
  },
  parent_community_certificate: {
    whyNeeded: {
      en: 'Strongest blood-lineage evidence for issuing your Community Certificate.',
      ta: 'சாதிச் சான்றிதழ் பெறுவதற்கான முதன்மை ரத்த உறவு ஆதாரம்.',
    },
    howToGet: {
      en: 'Bring father’s, mother’s, or blood-sibling’s already issued TN Community Certificate copy.',
      ta: 'தந்தை, தாய் அல்லது உடன்பிறந்தவரின் தமிழ்நாடு சாதிச் சான்றிதழ் நகல்.',
    },
    formatTip: 'QR-signed or photocopy (do not enter cert number here)',
  },
  thumb_impression: {
    whyNeeded: {
      en: 'Counter consent capture required when applying on behalf of someone else.',
      ta: 'மற்றவர் சார்பாக விண்ணப்பிக்கும்போது மையத்தில் ஒப்புதல் சரிபார்ப்பு.',
    },
    howToGet: {
      en: 'Captured directly on the biometric scanner or consent slip at the e-Sevai centre.',
      ta: 'இ-சேவை மையத்தில் நேரில் பயோமெட்ரிக் கருவியில் பதிவு செய்யப்படும்.',
    },
    formatTip: 'Captured at counter — applicant presence or signed consent needed',
  },
  community_certificate: {
    whyNeeded: { en: 'Prior issued certificate reference.', ta: 'முன்னர் பெற்ற சாதிச் சான்றிதழ்.' },
    howToGet: { en: 'Use existing TN e-District certificate copy.', ta: 'தற்போதுள்ள சான்றிதழ் நகல்.' },
    formatTip: 'PDF or photocopy',
  },
  nativity_certificate: {
    whyNeeded: { en: 'Prior issued nativity record.', ta: 'முன்னர் பெற்ற இருப்பிடச் சான்றிதழ்.' },
    howToGet: { en: 'Use existing TN e-District certificate copy.', ta: 'தற்போதுள்ள சான்றிதழ் நகல்.' },
    formatTip: 'PDF or photocopy',
  },
}

export function getDocumentGuidance(docId: string): DocumentGuidance {
  return (
    DOC_GUIDANCE[docId] ?? {
      whyNeeded: {
        en: 'Required by Tamil Nadu revenue verification rules for your selected circumstance.',
        ta: 'உங்கள் விண்ணப்ப சூழ்நிலைக்கு வருவாய் துறை விதிகளின்படி தேவை.',
      },
      howToGet: {
        en: 'Carry a clean photocopy alongside the original document to the e-Sevai centre.',
        ta: 'அசல் ஆவணத்துடன் தெளிவான நகலை இ-சேவை மையத்திற்கு எடுத்துச் செல்லுங்கள்.',
      },
      formatTip: 'Original for inspection + photocopy (< 200 KB PDF if uploading online)',
    }
  )
}

export function formatShareableChecklistText(args: {
  locale: Locale
  results: EvaluationResult[]
  documentsHeld: string[]
  familyAssisted: boolean
  familyRelationLabel: string
  familyConsentConfirmed: boolean
}): string {
  const held = new Set(args.documentsHeld)
  const lines: string[] = []
  lines.push('CounterSlot AI — Document Preparation Checklist (Draft Guidelines / Zero PII)')
  if (args.familyAssisted) {
    lines.push(
      `Prepared via Family-Assisted Mode (${args.familyRelationLabel}) — Applicant Consent: ${
        args.familyConsentConfirmed ? 'Confirmed' : 'Pending confirmation'
      }`,
    )
  }
  lines.push('')
  for (const res of args.results) {
    const certName = CERT_META[res.certificate_type]?.en ?? res.certificate_type
    lines.push(`=== ${certName} (${CERT_META[res.certificate_type]?.code ?? ''}) ===`)
    const standalone = res.requirements.filter((r) => r.group_id === null)
    for (const item of standalone) {
      const mark = held.has(item.document_id) ? '[HAVE]' : '[MISSING]'
      lines.push(`  ${mark} ${item.name_en} (${item.level})`)
    }
    for (const grp of res.groups.filter((g) => g.required_members.length > 0)) {
      const members = res.requirements.filter((r) => r.group_id === grp.group_id)
      const picked = members.filter((m) => held.has(m.document_id)).map((m) => m.name_en)
      lines.push(
        `  [${grp.satisfied_by_profile ? 'SATISFIED' : 'NEED ANY 1'}] ${humanGroupTitle(
          grp.group_id,
          args.locale,
        )}: ${
          picked.length > 0
            ? `Confirmed ${picked.join(', ')}`
            : members.map((m) => m.name_en).join(' OR ')
        }`,
      )
    }
    if (res.questions.length > 0) {
      lines.push(`  [UNRESOLVED QUESTIONS: ${res.questions.length}] Confirm all profile answers before leaving.`)
    }
    lines.push('')
  }
  lines.push('Official Fee: Rs 60 | Note: Centre availability in this demo is SIMULATED; originals verified by VAO/RI.')
  return lines.join('\n')
}
