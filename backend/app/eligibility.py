from collections.abc import Callable
from dataclasses import dataclass, field
from decimal import Decimal
from math import isfinite
from typing import Annotated, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, Field, StrictBool, model_validator

from backend.app.models import ApplicantType, EligibilityStatus, ExtractedFarmerFacts, FarmerField, FarmerProfile

StateCode = Annotated[str, Field(pattern=r"^[A-Z]{2}$")]
Acres = Annotated[Decimal, Field(ge=0, allow_inf_nan=False)]
FactValue = TypeVar("FactValue")


class ExtraRules(BaseModel):
    model_config = ConfigDict(extra="forbid")

    applications_open: StrictBool | None = None
    applicant_types: list[ApplicantType] | None = Field(default=None, min_length=1)
    has_existing_electric_pump: StrictBool | None = None
    wants_crop_diversification: StrictBool | None = None
    has_aadhaar_seeded_bank: StrictBool | None = None
    pm_kisan_family_land: StrictBool | None = None
    pm_kisan_land_history: StrictBool | None = None
    pm_kisan_no_exclusions: StrictBool | None = None


class SchemeRules(BaseModel):
    """Eligibility columns selected from a scheme row."""

    model_config = ConfigDict(extra="forbid")

    is_active: StrictBool
    eligible_states: list[StateCode] | None = Field(default=None, min_length=1)
    min_land_acres: Acres | None = None
    max_land_acres: Acres | None = None
    eligible_crops: list[str] | None = Field(default=None, min_length=1)
    requires_land_ownership: StrictBool | None = None
    excludes_income_tax_payers: StrictBool | None = None
    excludes_govt_employees: StrictBool | None = None
    extra_rules: ExtraRules = Field(default_factory=ExtraRules)

    @model_validator(mode="after")
    def check_land_bounds(self) -> "SchemeRules":
        if (
            self.min_land_acres is not None
            and self.max_land_acres is not None
            and self.min_land_acres > self.max_land_acres
        ):
            raise ValueError("min_land_acres cannot exceed max_land_acres")
        return self


@dataclass
class EligibilityResult:
    status: EligibilityStatus
    missing_fields: list[FarmerField] = field(default_factory=list)
    matched_criteria: list[str] = field(default_factory=list)
    disqualifying_reasons: list[str] = field(default_factory=list)


def evaluate_eligibility(profile: FarmerProfile, rules: SchemeRules) -> EligibilityResult | None:
    """Skip inactive schemes and closed rounds, as in the SQL filter."""
    if not rules.is_active or rules.extra_rules.applications_open is False:
        return None

    result = EligibilityResult(status="eligible")

    def check(
        field_name: FarmerField,
        criterion: str,
        value: FactValue | None,
        passes: Callable[[FactValue], bool],
    ) -> None:
        if value is None:
            if field_name not in result.missing_fields:
                result.missing_fields.append(field_name)
        elif passes(value):
            result.matched_criteria.append(criterion)
        else:
            result.disqualifying_reasons.append(criterion)

    states = rules.eligible_states
    if states is not None:
        check("state", "eligible_states", profile.state, lambda state: state in states)

    land = Decimal(str(profile.land_acres)) if profile.land_acres is not None else None
    minimum = rules.min_land_acres
    maximum = rules.max_land_acres
    if minimum is not None:
        check("land_acres", "min_land_acres", land, lambda acres: acres >= minimum)
    if maximum is not None:
        check("land_acres", "max_land_acres", land, lambda acres: acres <= maximum)

    crops = rules.eligible_crops
    if crops is not None:
        check(
            "crops", "eligible_crops", profile.crops or None,
            lambda value: bool(set(crops).intersection(value)),
        )

    if rules.requires_land_ownership:
        check("owns_land", "requires_land_ownership", profile.owns_land, lambda owns: owns)
    if rules.excludes_income_tax_payers:
        check(
            "is_income_tax_payer", "excludes_income_tax_payers",
            profile.is_income_tax_payer, lambda pays: not pays,
        )
    if rules.excludes_govt_employees:
        check(
            "is_govt_employee", "excludes_govt_employees",
            profile.is_govt_employee, lambda employed: not employed,
        )

    applicant_types = rules.extra_rules.applicant_types
    if applicant_types is not None:
        check(
            "applicant_type", "applicant_types", profile.applicant_type,
            lambda applicant: applicant in applicant_types,
        )

    boolean_rules: tuple[FarmerField, ...] = (
        "has_existing_electric_pump",
        "wants_crop_diversification",
        "has_aadhaar_seeded_bank",
        "pm_kisan_family_land",
        "pm_kisan_land_history",
        "pm_kisan_no_exclusions",
    )
    for field_name in boolean_rules:
        expected = getattr(rules.extra_rules, field_name)
        if expected is not None:
            value = getattr(profile, field_name)
            check(field_name, field_name, value, lambda fact, expected=expected: fact == expected)

    if result.disqualifying_reasons:
        result.status = "ineligible"
    elif result.missing_fields:
        result.status = "potentially_eligible"
    return result


def merge_profiles(prior: FarmerProfile, new: ExtractedFarmerFacts) -> FarmerProfile:
    """Apply known new facts while keeping prior values for unknown facts."""
    extracted = new.model_dump(include=set(ExtractedFarmerFacts.model_fields), exclude_none=True)
    return FarmerProfile.model_validate(prior.model_dump() | extracted)


def to_acres(area: float, unit: Literal["acre", "hectare", "kanal"]) -> float:
    if not isfinite(area) or area < 0:
        raise ValueError("Land area must be finite and non-negative")
    factors = {"acre": 1.0, "hectare": 2.471, "kanal": 0.125}
    if unit not in factors:
        raise ValueError(f"Unsupported land unit: {unit}")
    acres = area * factors[unit]
    if not isfinite(acres):
        raise ValueError("Converted land area must be finite")
    return acres
