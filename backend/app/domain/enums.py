"""Closed vocabularies for the profile and the rule language.

Every value here is *vocabulary*, never a claim. Naming a community category or an income
band says nothing about which documents a citizen must bring. Requirements exist only in
rule packs, and every pack requirement must cite a source and be human-reviewed.

Income is expressed in coarse bands, not exact amounts, because a specific rupee threshold
is itself a legal claim. A pack that genuinely needs a statutory threshold must cite the
source that defines it and introduce a new field rather than assuming these boundaries.
"""

from __future__ import annotations

from enum import StrEnum


class CertificateType(StrEnum):
    INCOME = "income"
    COMMUNITY = "community"
    NATIVITY = "nativity"


class ApplicantType(StrEnum):
    SELF = "self"
    FAMILY_MEMBER = "family_member"
    OTHER = "other"


class Occupation(StrEnum):
    SALARIED_PRIVATE = "salaried_private"
    SALARIED_GOVERNMENT = "salaried_government"
    SELF_EMPLOYED = "self_employed"
    DAILY_WAGE = "daily_wage"
    AGRICULTURE = "agriculture"
    STUDENT = "student"
    UNEMPLOYED = "unemployed"
    RETIRED = "retired"
    OTHER = "other"


class IncomeBand(StrEnum):
    """Coarse bands for matching. NOT statutory income limits."""

    BELOW_1L = "below_1l"
    BAND_1L_2_5L = "band_1l_2_5l"
    BAND_2_5L_5L = "band_2_5l_5l"
    ABOVE_5L = "above_5l"


class Community(StrEnum):
    """Categories a citizen may self-identify with, for matching only.

    A pack that relies on a classification must cite the source that defines it.
    """

    BC = "bc"
    BCM = "bcm"
    MBC = "mbc"
    DNC = "dnc"
    SC = "sc"
    SCA = "sca"
    ST = "st"
    OTHER = "other"


class NativityClaim(StrEnum):
    BORN_IN_TAMIL_NADU = "born_in_tamil_nadu"
    BORN_OUTSIDE_TAMIL_NADU = "born_outside_tamil_nadu"
    MOVED_TO_TAMIL_NADU = "moved_to_tamil_nadu"


class ResidencyDuration(StrEnum):
    """Bands rather than a year count, for the same reason as income."""

    SINCE_BIRTH = "since_birth"
    OVER_10_YEARS = "over_10_years"
    YEARS_5_10 = "years_5_10"
    UNDER_5_YEARS = "under_5_years"


class Purpose(StrEnum):
    EDUCATION = "education"
    EMPLOYMENT = "employment"
    WELFARE_SCHEME = "welfare_scheme"
    BANK_OR_LOAN = "bank_or_loan"
    OTHER = "other"


class RequirementLevel(StrEnum):
    MANDATORY = "mandatory"
    CONDITIONAL = "conditional"
    ALTERNATIVE = "alternative"


class Necessity(StrEnum):
    """Tri-state necessity of a single document, mirroring Truth.

    ``uncertain`` exists so an UNKNOWN condition never has to be reported as required.
    """

    REQUIRED = "required"
    UNCERTAIN = "uncertain"
    NOT_REQUIRED = "not_required"


class Truth(StrEnum):
    TRUE = "true"
    FALSE = "false"
    UNKNOWN = "unknown"


class Op(StrEnum):
    EQ = "eq"
    IN_ = "in"
    EXISTS = "exists"
    CONTAINS = "contains"


class PackStatus(StrEnum):
    SYNTHETIC = "synthetic"
    DRAFT = "draft"
    VERIFIED = "verified"
    RETIRED = "retired"


class EvaluationStatus(StrEnum):
    OK = "ok"
    NO_RULES_PUBLISHED = "no_rules_published"
    NO_VERIFIED_RULES = "no_verified_rules"


class RuleEngineStatus(StrEnum):
    READY = "ready"
    DEGRADED = "degraded"
    NOT_INITIALISED = "not_initialised"
