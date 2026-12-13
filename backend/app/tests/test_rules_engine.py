from app.core.time import now_local
from app.domain.conditions import Condition, evaluate, unresolved_fields
from app.domain.enums import (
    ApplicantType,
    CertificateType,
    EvaluationStatus,
    IncomeBand,
    Occupation,
    Op,
    Truth,
)
from app.domain.profile import Profile
from app.rules.engine import evaluate_pack
from app.rules.loader import load_repository


def test_kleene_three_valued_logic():
    c_and = Condition(
        all=(
            Condition(field="occupation", op=Op.EQ, value="daily_wage"),
            Condition(field="income_band", op=Op.EQ, value="below_1l"),
        )
    )
    assert evaluate(c_and, {"occupation": "daily_wage"}) is Truth.UNKNOWN
    assert evaluate(c_and, {"occupation": "student"}) is Truth.FALSE
    assert evaluate(c_and, {"occupation": "daily_wage", "income_band": "below_1l"}) is Truth.TRUE

    c_or = Condition(
        any=(
            Condition(field="occupation", op=Op.EQ, value="student"),
            Condition(field="purpose", op=Op.EQ, value="education"),
        )
    )
    assert evaluate(c_or, {"occupation": "student"}) is Truth.TRUE
    assert evaluate(c_or, {"occupation": "daily_wage"}) is Truth.UNKNOWN

    c_not = Condition.model_validate({"not": {"field": "income_band", "op": "eq", "value": "above_5l"}})
    assert evaluate(c_not, {}) is Truth.UNKNOWN
    assert unresolved_fields(c_not, {}) == ("income_band",)


def test_unknown_condition_never_becomes_mandatory_requirement():
    repo = load_repository(include_synthetic=True)
    pack = repo.synthetic_pack(CertificateType.INCOME)
    assert pack is not None

    # Salaried occupation known, income_band unknown -> bank_statement is conditional on income_band
    result = evaluate_pack(
        profile=Profile(occupation=Occupation.SALARIED_PRIVATE),
        pack=pack,
        catalog=repo.catalog,
        sources=repo.citation_sources,
        bundle_digest=repo.bundle_digest,
        evaluated_at=now_local(),
    )
    assert result.status is EvaluationStatus.OK
    req_ids = {item.document_id for item in result.requirements}
    uncertain_ids = {item.document_id for item in result.uncertain_requirements}
    assert "salary_slip" in req_ids
    assert "bank_statement" not in req_ids
    assert "bank_statement" in uncertain_ids
    assert any(q.field == "income_band" for q in result.questions)


def test_alternative_group_satisfied_by_held_document():
    repo = load_repository(include_synthetic=False)
    pack = repo.current_pack(CertificateType.INCOME)
    assert pack is not None

    result = evaluate_pack(
        profile=Profile(
            applicant_type=ApplicantType.SELF,
            occupation=Occupation.SALARIED_PRIVATE,
            income_band=IncomeBand.BELOW_1L,
            documents_held=("ration_card", "salary_slip"),
        ),
        pack=pack,
        catalog=repo.catalog,
        sources=repo.citation_sources,
        bundle_digest=repo.bundle_digest,
        evaluated_at=now_local(),
    )
    addr_group = next(g for g in result.groups if g.group_id == "inc_address_proof")
    assert addr_group.satisfied_by_profile is True
    assert "ration_card" in addr_group.required_members
