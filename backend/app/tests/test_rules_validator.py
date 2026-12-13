from datetime import date

from app.domain.conditions import Condition
from app.domain.enums import CertificateType, Op, PackStatus, RequirementLevel
from app.domain.requirements import RequirementSpec, RuleSpec
from app.rules.catalog import DocumentCatalog, empty_catalog
from app.rules.reviews import ReviewLedger, empty_ledger
from app.rules.schemas import DocumentEntry, PackSpec, ReviewEntry, SourceEntry
from app.rules.sources import SourceRegistry, empty_registry
from app.rules.validator import PackContext, validate_pack


def _valid_catalog() -> DocumentCatalog:
    return DocumentCatalog(
        entries={
            "aadhaar": DocumentEntry(id="aadhaar", name_en="Aadhaar", name_ta="ஆதார்", is_identity=True),
            "ration_card": DocumentEntry(id="ration_card", name_en="Ration card", name_ta="குடும்ப அட்டை"),
        },
        checksum="sha256:test",
    )


def _valid_sources() -> SourceRegistry:
    return SourceRegistry(
        entries={
            "src_real": SourceEntry(
                id="src_real",
                title="Real",
                publisher="TNeGA",
                url="https://www.tnesevai.tn.gov.in/",
                retrieved_on=date(2026, 12, 13),
                is_synthetic=False,
            ),
            "src_syn": SourceEntry(
                id="src_syn",
                title="Syn",
                publisher="Fixture",
                url="synthetic://fixture/1",
                is_synthetic=True,
            ),
        },
        checksum="sha256:src",
    )


def _rule(doc: str = "aadhaar", level: RequirementLevel = RequirementLevel.MANDATORY, **kwargs) -> RuleSpec:
    return RuleSpec(
        code="rule_sample",
        when=Condition(field="applicant_type", op=Op.EQ, value="self"),
        requires=(RequirementSpec(document=doc, level=level, **kwargs),),
    )


def test_validator_rejects_unknown_document_and_missing_source():
    pack = PackSpec(
        pack_id=CertificateType.INCOME,
        certificate_type=CertificateType.INCOME,
        version="2026.1",
        status=PackStatus.DRAFT,
        rules=(_rule(doc="passport_xyz"),),
    )
    issues = validate_pack(
        pack,
        PackContext(catalog=_valid_catalog(), sources=empty_registry(), reviews=empty_ledger()),
    )
    codes = {i.code for i in issues}
    assert "UNKNOWN_DOCUMENT" in codes
    assert "MISSING_SOURCE" in codes


def test_validator_rejects_verified_pack_with_placeholder_or_missing_review():
    pack = PackSpec(
        pack_id=CertificateType.INCOME,
        certificate_type=CertificateType.INCOME,
        version="2026.1",
        status=PackStatus.VERIFIED,
        verified_by="ai",
        verified_at=date(2026, 12, 13),
        sources=("src_real",),
        rules=(_rule(),),
    )
    ledger = ReviewLedger(
        entries=(
            ReviewEntry(
                pack_id=CertificateType.INCOME,
                version="2026.1",
                reviewer="ai",
                reviewed_on=date(2026, 12, 13),
                decision="approved",
            ),
        ),
        checksum="sha256:rev",
    )
    issues = validate_pack(
        pack,
        PackContext(catalog=_valid_catalog(), sources=_valid_sources(), reviews=ledger),
    )
    codes = {i.code for i in issues}
    assert "REVIEWER_PLACEHOLDER" in codes

    issues_no_review = validate_pack(
        pack,
        PackContext(catalog=_valid_catalog(), sources=_valid_sources(), reviews=empty_ledger()),
    )
    assert "VERIFIED_WITHOUT_REVIEW_RECORD" in {i.code for i in issues_no_review}


def test_validator_rejects_synthetic_source_in_release_pack_and_invalid_conditions():
    pack = PackSpec(
        pack_id=CertificateType.INCOME,
        certificate_type=CertificateType.INCOME,
        version="2026.1",
        status=PackStatus.DRAFT,
        sources=("src_syn",),
        rules=(
            RuleSpec(
                code="bad_rule",
                when=Condition(field="nonexistent_field", op=Op.EQ, value="x"),
                requires=(
                    RequirementSpec(document="aadhaar", level=RequirementLevel.CONDITIONAL),
                ),
            ),
        ),
    )
    issues = validate_pack(
        pack,
        PackContext(catalog=_valid_catalog(), sources=_valid_sources(), reviews=empty_ledger()),
    )
    codes = {i.code for i in issues}
    assert "SYNTHETIC_SOURCE_IN_RELEASE_PACK" in codes
    assert "UNKNOWN_FIELD" in codes
    assert "CONDITIONAL_WITHOUT_WHEN" in codes
