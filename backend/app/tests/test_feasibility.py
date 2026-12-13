from app.core.time import now_local
from app.domain.enums import ApplicantType, CertificateType, IncomeBand, Occupation, Purpose
from app.domain.feasibility import FeasibilityInput, FeasibilityVerdict, evaluate_feasibility
from app.domain.profile import Profile
from app.rules.engine import evaluate_pack
from app.rules.loader import load_repository


def test_feasibility_online_eligible_vs_assisted_vs_prepare_docs():
    repo = load_repository()
    pack = repo.current_pack(CertificateType.INCOME)
    assert pack is not None

    profile_full = Profile(
        applicant_type=ApplicantType.SELF,
        occupation=Occupation.DAILY_WAGE,
        income_band=IncomeBand.BELOW_1L,
        purpose=Purpose.WELFARE_SCHEME,
        documents_held=("photo", "aadhaar", "self_declaration", "ration_card"),
    )
    ev = evaluate_pack(
        profile=profile_full,
        pack=pack,
        catalog=repo.catalog,
        sources=repo.citation_sources,
        bundle_digest=repo.bundle_digest,
        evaluated_at=now_local(),
    )

    online = evaluate_feasibility(
        inputs=FeasibilityInput(
            has_can_number=True,
            has_aadhaar_mobile_otp=True,
            can_scan_upload_docs=True,
            has_digital_payment=True,
        ),
        documents_held=profile_full.documents_held,
        evaluations=(ev,),
        certificate_types=(CertificateType.INCOME,),
    )
    assert online.verdict is FeasibilityVerdict.ONLINE_ELIGIBLE

    centre = evaluate_feasibility(
        inputs=FeasibilityInput(
            has_can_number=False,
            has_aadhaar_mobile_otp=True,
            can_scan_upload_docs=False,
            has_digital_payment=True,
        ),
        documents_held=profile_full.documents_held,
        evaluations=(ev,),
        certificate_types=(CertificateType.INCOME,),
    )
    assert centre.verdict is FeasibilityVerdict.ASSISTED_CENTRE_RECOMMENDED

    ev_missing = evaluate_pack(
        profile=Profile(applicant_type=ApplicantType.SELF, occupation=Occupation.DAILY_WAGE),
        pack=pack,
        catalog=repo.catalog,
        sources=repo.citation_sources,
        bundle_digest=repo.bundle_digest,
        evaluated_at=now_local(),
    )
    prepare = evaluate_feasibility(
        inputs=FeasibilityInput(
            has_can_number=True,
            has_aadhaar_mobile_otp=True,
            can_scan_upload_docs=True,
            has_digital_payment=True,
        ),
        documents_held=(),
        evaluations=(ev_missing,),
        certificate_types=(CertificateType.INCOME,),
    )
    assert prepare.verdict is FeasibilityVerdict.PREPARE_DOCUMENTS_FIRST


def test_feasibility_endpoint(client):
    resp = client.post(
        "/api/v1/checklists/feasibility",
        json={
            "certificate_types": ["income"],
            "profile": {
                "applicant_type": "self",
                "occupation": "daily_wage",
                "income_band": "below_1l",
                "purpose": "welfare_scheme",
                "documents_held": ["photo", "aadhaar", "self_declaration", "ration_card"],
            },
            "feasibility": {
                "has_can_number": True,
                "has_aadhaar_mobile_otp": True,
                "can_scan_upload_docs": True,
                "has_digital_payment": True,
            },
        },
    )
    assert resp.status_code == 200
    assert resp.json()["verdict"] == "online_eligible"
    assert resp.json()["official_fee_inr"] == 60
