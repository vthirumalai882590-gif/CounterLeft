"""The circumstance profile: the only channel between free text and the rules engine.

Design notes that matter:

* ``extra="forbid"`` means a new field cannot be slipped in by accident. Adding one is a
  deliberate, reviewable edit.
* There is **no** field for a document number, OTP, password, phone number, name or
  address. ``tests/test_profile.py`` asserts the field set exactly, so adding one fails CI.
* Unknown is expressed by *absence*, never by a ``not_stated`` enum value. One way to say
  "I do not know" avoids a whole class of evaluator bugs.
* ``PROFILE_FIELDS`` is the shared registry: rule packs are validated against it, and the
  LLM adapter (M5) will be constrained to the same set. The model therefore cannot name a
  field the engine does not understand.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from pydantic import BaseModel, ConfigDict

from app.domain.enums import (
    ApplicantType,
    Community,
    IncomeBand,
    NativityClaim,
    Occupation,
    Purpose,
    ResidencyDuration,
)


class Profile(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    applicant_type: ApplicantType | None = None
    occupation: Occupation | None = None
    income_band: IncomeBand | None = None
    community: Community | None = None
    nativity_claim: NativityClaim | None = None
    residency_duration: ResidencyDuration | None = None
    purpose: Purpose | None = None
    # Document *types* the citizen already holds. Catalog ids only, never numbers.
    documents_held: tuple[str, ...] = ()

    def answers(self) -> dict[str, Any]:
        """Answers for the evaluator. Absent fields are simply missing."""
        return self.model_dump(exclude_none=True)


@dataclass(frozen=True)
class FieldSpec:
    name: str
    kind: str  # "enum" | "enum_list"
    values: tuple[str, ...]
    question_en: str
    question_ta: str


def _enum_values(enum: type) -> tuple[str, ...]:
    return tuple(member.value for member in enum)


PROFILE_FIELDS: dict[str, FieldSpec] = {
    "applicant_type": FieldSpec(
        name="applicant_type",
        kind="enum",
        values=_enum_values(ApplicantType),
        question_en="Who is the certificate for?",
        question_ta="சான்றிதழ் யாருக்கு தேவை?",
    ),
    "occupation": FieldSpec(
        name="occupation",
        kind="enum",
        values=_enum_values(Occupation),
        question_en="What is the applicant's main occupation?",
        question_ta="விண்ணப்பதாரரின் முக்கிய தொழில் என்ன?",
    ),
    "income_band": FieldSpec(
        name="income_band",
        kind="enum",
        values=_enum_values(IncomeBand),
        question_en="Which annual income band applies?",
        question_ta="எந்த ஆண்டு வருமான வரம்பு பொருந்துகிறது?",
    ),
    "community": FieldSpec(
        name="community",
        kind="enum",
        values=_enum_values(Community),
        question_en="Which community category applies?",
        question_ta="எந்த சமூகப் பிரிவு பொருந்துகிறது?",
    ),
    "nativity_claim": FieldSpec(
        name="nativity_claim",
        kind="enum",
        values=_enum_values(NativityClaim),
        question_en="Where was the applicant born?",
        question_ta="விண்ணப்பதாரர் எங்கு பிறந்தார்?",
    ),
    "residency_duration": FieldSpec(
        name="residency_duration",
        kind="enum",
        values=_enum_values(ResidencyDuration),
        question_en="How long has the applicant lived in Tamil Nadu?",
        question_ta="விண்ணப்பதாரர் எவ்வளவு காலமாக தமிழ்நாட்டில் வசிக்கிறார்?",
    ),
    "purpose": FieldSpec(
        name="purpose",
        kind="enum",
        values=_enum_values(Purpose),
        question_en="What is the certificate needed for?",
        question_ta="சான்றிதழ் எதற்காக தேவை?",
    ),
    "documents_held": FieldSpec(
        name="documents_held",
        kind="enum_list",
        values=(),  # catalog ids, resolved at validation time
        question_en="Which of these documents do you already have?",
        question_ta="இவற்றில் எந்த ஆவணங்கள் உங்களிடம் ஏற்கனவே உள்ளன?",
    ),
}

PROFILE_FIELD_NAMES: frozenset[str] = frozenset(PROFILE_FIELDS)
