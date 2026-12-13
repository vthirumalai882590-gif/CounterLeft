"""Deterministic multilingual lexicon fallback (Tamil, English, Hindi, Tanglish).

Runs when ADAPTION_API_KEY is absent, offline, or returns unparseable output.
"""

from __future__ import annotations

import re

from app.domain.enums import (
    ApplicantType,
    CertificateType,
    Community,
    IncomeBand,
    NativityClaim,
    Occupation,
    Purpose,
    ResidencyDuration,
)
from app.domain.profile import Profile

_CERT_KEYWORDS: dict[CertificateType, tuple[str, ...]] = {
    CertificateType.INCOME: (
        "income",
        "varumanam",
        "varuman",
        "salary certificate",
        "வருமான",
        "आय",
        "aay",
    ),
    CertificateType.COMMUNITY: (
        "community",
        "caste",
        "jaathi",
        "jati",
        "சாதி",
        "சமூக",
        "जाति",
    ),
    CertificateType.NATIVITY: (
        "nativity",
        "domicile",
        "iruppidam",
        "pirappidam",
        "இருப்பிட",
        "பிறப்பிட",
        "निवास",
        "मूल निवास",
    ),
}

_OCCUPATION_KEYWORDS: dict[Occupation, tuple[str, ...]] = {
    Occupation.DAILY_WAGE: (
        "daily wage",
        "daily-wage",
        "coolie",
        "kooli",
        "தினக்கூலி",
        "கூலி",
        "दिहाड़ी",
        "मजदूरी",
    ),
    Occupation.SALARIED_GOVERNMENT: (
        "govt job",
        "government job",
        "government employee",
        "govt employee",
        "அரசு ஊழியர்",
        "सरकारी नौकरी",
    ),
    Occupation.SALARIED_PRIVATE: (
        "private job",
        "salaried",
        "salary",
        "company",
        "office",
        "sampalam",
        "சம்பள",
        "தனியார்",
        "वेतन",
        "प्राइवेट",
    ),
    Occupation.AGRICULTURE: (
        "farmer",
        "farming",
        "agriculture",
        "vivasayam",
        "விவசாய",
        "किसान",
        "खेती",
    ),
    Occupation.STUDENT: (
        "student",
        "studying",
        "college",
        "school",
        "மாணவ",
        "பள்ளி",
        "கல்லூரி",
        "छात्र",
        "विद्यार्थी",
    ),
    Occupation.SELF_EMPLOYED: (
        "self employed",
        "self-employed",
        "business",
        "shop",
        "tailor",
        "auto",
        "சுயதொழில்",
        "வியாபாரம்",
        "व्यापार",
        "स्वयं",
    ),
    Occupation.UNEMPLOYED: ("unemployed", "no job", "வேலையில்ல", "बेरोजगार"),
    Occupation.RETIRED: ("retired", "pension", "ஓய்வு", "सेवानिवृत्त"),
}

_PURPOSE_KEYWORDS: dict[Purpose, tuple[str, ...]] = {
    Purpose.EDUCATION: (
        "education",
        "scholarship",
        "admission",
        "college",
        "school",
        "neet",
        "கல்வி",
        "உதவித்தொகை",
        "படிப்பு",
        "शिक्षा",
        "छात्रवृत्ति",
        "दाखिला",
    ),
    Purpose.EMPLOYMENT: (
        "employment",
        "job",
        "exam",
        "tnpsc",
        "வேலை",
        "नौकरी",
        "रोजगार",
    ),
    Purpose.WELFARE_SCHEME: (
        "welfare",
        "scheme",
        "ration",
        "subsidy",
        "pension",
        "திட்டம்",
        "நலத்திட்ட",
        "योजना",
    ),
    Purpose.BANK_OR_LOAN: (
        "loan",
        "bank",
        "mudra",
        "கடன்",
        "வங்கி",
        "ऋण",
        "लोन",
    ),
}

_DOC_KEYWORDS: dict[str, tuple[str, ...]] = {
    "aadhaar": ("aadhaar", "aadhar", "ஆதார்", "आधार"),
    "ration_card": ("ration card", "family card", "smart card", "குடும்ப அட்டை", "ரேஷன்", "राशन कार्ड"),
    "voter_id": ("voter id", "epic", "வாக்காளர்", "मतदाता"),
    "pan_card": ("pan card", "பான்", "पैन"),
    "salary_slip": ("salary slip", "pay slip", "payslip", "சம்பள சீட்டு", "वेतन पर्ची"),
    "bank_statement": ("bank statement", "passbook", "வங்கி கணக்கு", "बैंक स्टेटमेंट"),
    "patta": ("patta", "பட்டா", "पट्टा"),
    "chitta": ("chitta", "சிட்டா"),
    "birth_certificate": ("birth certificate", "பிறப்பு", "जन्म प्रमाण"),
    "transfer_certificate": ("transfer certificate", "tc", "இடமாற்ற", "टीसी"),
    "school_certificate": ("school certificate", "bonafide", "பள்ளி சான்றிதழ்", "स्कूल प्रमाण"),
    "parent_community_certificate": ("father community", "mother community", "parent community", "பெற்றோர் சாதி"),
    "photo": ("photo", "photograph", "புகைப்படம்", "फोटो"),
    "rental_agreement": ("rental agreement", "rent agreement", "வாடகை ஒப்பந்தம்", "किराया"),
}


def _match_first(text: str, mapping: dict) -> object | None:
    for enum_val, keywords in mapping.items():
        if any(kw in text for kw in keywords):
            return enum_val
    return None


def _extract_income_band(text: str) -> IncomeBand | None:
    if any(k in text for k in ("rendayiram", "ayiram", "below 1", "under 1 lakh", "ரூ.2000", "2000", "50000")):
        return IncomeBand.BELOW_1L
    if any(k in text for k in ("1.5 lakh", "2 lakh", "1.5l", "2l", "1 to 2.5")):
        return IncomeBand.BAND_1L_2_5L
    if any(k in text for k in ("3 lakh", "4 lakh", "5 lakh", "3l", "4l")):
        return IncomeBand.BAND_2_5L_5L
    if any(k in text for k in ("above 5", "6 lakh", "8 lakh", "10 lakh")):
        return IncomeBand.ABOVE_5L
    lakh_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lpa|லட்சம்|लाख)", text)
    if lakh_match:
        val = float(lakh_match.group(1))
        if val < 1.0:
            return IncomeBand.BELOW_1L
        if val <= 2.5:
            return IncomeBand.BAND_1L_2_5L
        if val <= 5.0:
            return IncomeBand.BAND_2_5L_5L
        return IncomeBand.ABOVE_5L
    return None


def _extract_community(text: str) -> Community | None:
    for code, enum_val in (
        (r"\bbcm\b", Community.BCM),
        (r"\bmbc\b", Community.MBC),
        (r"\bdnc\b", Community.DNC),
        (r"\bsca\b", Community.SCA),
        (r"\bbc\b", Community.BC),
        (r"\bsc\b", Community.SC),
        (r"\bst\b", Community.ST),
    ):
        if re.search(code, text):
            return enum_val
    return None


def _extract_nativity(text: str) -> tuple[NativityClaim | None, ResidencyDuration | None]:
    claim = None
    if any(k in text for k in ("born in tn", "born in tamil nadu", "native of tamil nadu", "தமிழ்நாட்டில் பிறந்த", "tamil nadu-la poranthen")):
        claim = NativityClaim.BORN_IN_TAMIL_NADU
    elif any(k in text for k in ("born outside", "other state", "another state", "வெளியே பிறந்த")):
        claim = NativityClaim.BORN_OUTSIDE_TAMIL_NADU
    elif any(k in text for k in ("moved to tamil nadu", "shifted to chennai", "migrated", "குடியேறி")):
        claim = NativityClaim.MOVED_TO_TAMIL_NADU

    duration = None
    if any(k in text for k in ("since birth", "from birth", "பிறந்தது முதல்", "जन्म से")):
        duration = ResidencyDuration.SINCE_BIRTH
    elif any(k in text for k in ("15 years", "20 years", "over 10", "more than 10", "10+ years")):
        duration = ResidencyDuration.OVER_10_YEARS
    elif any(k in text for k in ("5 years", "6 years", "7 years", "8 years", "9 years")):
        duration = ResidencyDuration.YEARS_5_10
    elif any(k in text for k in ("2 years", "3 years", "4 years", "under 5", "recent")):
        duration = ResidencyDuration.UNDER_5_YEARS
    return claim, duration


def _extract_applicant(text: str) -> ApplicantType | None:
    if any(k in text for k in ("my son", "my daughter", "my father", "my mother", "magan", "magal", "family member", "குடும்ப", "मम्मी", "पापा", "बेटा", "बेटी")):
        return ApplicantType.FAMILY_MEMBER
    if any(k in text for k in ("friend", "neighbour", "someone else", "client")):
        return ApplicantType.OTHER
    if any(k in text for k in ("enakku", "enaku", "i need", "my ", "for me", "எனக்கு", "मुझे", "मेरा")):
        return ApplicantType.SELF
    return None


def detect_language(text: str) -> str:
    if re.search(r"[\u0B80-\u0BFF]", text):
        return "ta"
    if re.search(r"[\u0900-\u097F]", text):
        return "hi"
    lowered = text.lower()
    if any(w in lowered for w in ("enakku", "venum", "pannunga", "irukku", "illai", "rendayiram", "naan")):
        return "tanglish"
    return "en"


def extract_with_lexicon(text: str) -> tuple[tuple[CertificateType, ...], Profile, str]:
    lowered = text.lower()
    certs = tuple(
        cert
        for cert, kws in _CERT_KEYWORDS.items()
        if any(kw in lowered for kw in kws)
    )
    if not certs:
        certs = (CertificateType.INCOME,)

    occupation = _match_first(lowered, _OCCUPATION_KEYWORDS)
    purpose = _match_first(lowered, _PURPOSE_KEYWORDS)
    income_band = _extract_income_band(lowered)
    community = _extract_community(lowered)
    nativity_claim, residency_duration = _extract_nativity(lowered)
    applicant_type = _extract_applicant(lowered) or ApplicantType.SELF

    docs_held = tuple(
        doc_id
        for doc_id, kws in _DOC_KEYWORDS.items()
        if any(kw in lowered for kw in kws)
    )

    profile = Profile(
        applicant_type=applicant_type,
        occupation=occupation,  # type: ignore[arg-type]
        income_band=income_band,
        community=community,
        nativity_claim=nativity_claim,
        residency_duration=residency_duration,
        purpose=purpose,  # type: ignore[arg-type]
        documents_held=docs_held,
    )
    return certs, profile, detect_language(text)


def fallback_summary(locale: str, certs: tuple[CertificateType, ...]) -> str:
    cert_str = ", ".join(c.value for c in certs)
    if locale == "ta":
        return (
            f"{cert_str} சான்றிதழுக்கான விவரங்கள் கீழே நிரப்பப்பட்டுள்ளன. "
            "சரிபார்த்து திருத்தவும்; ஆவணப் பட்டியல் விதிகளால் மட்டுமே தீர்மானிக்கப்படுகிறது."
        )
    if locale == "hi":
        return (
            f"{cert_str} प्रमाणपत्र के लिए विवरण नीचे भरे गए हैं। "
            "कृपया जांचें और सुधारें; दस्तावेज़ सूची केवल नियमों से तय होती है।"
        )
    if locale == "tanglish":
        return (
            f"{cert_str} certificate details keela prefill aagirukku. "
            "Check panni edit pannunga; documents list deterministic rules-ala mattum decide aagum."
        )
    return (
        f"Prefilled your editable profile for {cert_str}. "
        "Review or correct any field below — required documents are determined strictly by the rules engine."
    )
