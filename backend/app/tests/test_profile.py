import pytest
from pydantic import ValidationError

from app.domain.profile import PROFILE_FIELD_NAMES, Profile


def test_profile_field_set_is_closed_and_pii_free():
    assert PROFILE_FIELD_NAMES == frozenset(
        {
            "applicant_type",
            "occupation",
            "income_band",
            "community",
            "nativity_claim",
            "residency_duration",
            "purpose",
            "documents_held",
        }
    )


def test_profile_rejects_extra_fields():
    with pytest.raises(ValidationError):
        Profile(aadhaar_number="123456789012")  # type: ignore[call-arg]
    with pytest.raises(ValidationError):
        Profile(phone="9876543210")  # type: ignore[call-arg]
    with pytest.raises(ValidationError):
        Profile(otp="123456")  # type: ignore[call-arg]
