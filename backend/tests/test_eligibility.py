import pytest
from pydantic import ValidationError

from backend.app.eligibility import SchemeRules, evaluate_eligibility, merge_profiles, to_acres
from backend.app.models import FarmerProfile


# Simplified rule combinations from the test plan, separate from the inactive
# starter rows. Passing these fixtures is a test of the evaluator's logic.
@pytest.mark.parametrize(
    ("facts", "status", "missing", "failures"),
    [
        ({"owns_land": True, "is_income_tax_payer": False, "is_govt_employee": False},
         "eligible", [], []),
        ({"is_income_tax_payer": True}, "ineligible",
         ["owns_land", "is_govt_employee"], ["excludes_income_tax_payers"]),
        ({"is_govt_employee": True}, "ineligible",
         ["owns_land", "is_income_tax_payer"], ["excludes_govt_employees"]),
        ({"owns_land": False}, "ineligible",
         ["is_income_tax_payer", "is_govt_employee"], ["requires_land_ownership"]),
        ({"land_acres": 2.0}, "potentially_eligible",
         ["owns_land", "is_income_tax_payer", "is_govt_employee"], []),
    ],
)
def test_landholding_and_exclusion_rules(facts, status, missing, failures):
    rules = SchemeRules(
        is_active=True, requires_land_ownership=True,
        excludes_income_tax_payers=True, excludes_govt_employees=True,
    )
    result = evaluate_eligibility(FarmerProfile(**facts), rules)

    assert result is not None
    assert result.status == status
    assert result.missing_fields == missing
    assert result.disqualifying_reasons == failures


@pytest.mark.parametrize(
    ("state", "crops", "applicant", "status", "missing"),
    [
        ("PB", ["wheat", "paddy"], "individual", "eligible", []),
        ("HR", ["paddy"], "individual", "ineligible", []),
        ("PB", ["paddy"], None, "potentially_eligible", ["applicant_type"]),
        ("PB", [], "individual", "potentially_eligible", ["crops"]),
        ("PB", ["wheat"], "individual", "ineligible", []),
        ("PB", ["paddy"], "panchayat", "ineligible", []),
    ],
)
def test_state_crop_and_applicant_rules(state, crops, applicant, status, missing):
    rules = SchemeRules.model_validate({
        "is_active": True, "eligible_states": ["PB"], "eligible_crops": ["paddy"],
        "extra_rules": {"applicant_types": ["individual", "cooperative"]},
    })
    result = evaluate_eligibility(FarmerProfile(state=state, crops=crops, applicant_type=applicant), rules)

    assert result is not None
    assert result.status == status
    assert result.missing_fields == missing


@pytest.mark.parametrize(
    ("acres", "status", "missing", "matched", "failures"),
    [
        (None, "potentially_eligible", ["land_acres"], [], []),
        (0.99, "ineligible", [], ["max_land_acres"], ["min_land_acres"]),
        (1.0, "eligible", [], ["min_land_acres", "max_land_acres"], []),
        (2.0, "eligible", [], ["min_land_acres", "max_land_acres"], []),
        (2.01, "ineligible", [], ["min_land_acres"], ["max_land_acres"]),
    ],
)
def test_land_bounds(acres, status, missing, matched, failures):
    rules = SchemeRules.model_validate({"is_active": True, "min_land_acres": 1, "max_land_acres": 2})
    result = evaluate_eligibility(FarmerProfile(land_acres=acres), rules)

    assert result is not None
    assert result.status == status
    assert result.missing_fields == missing
    assert result.matched_criteria == matched
    assert result.disqualifying_reasons == failures


@pytest.mark.parametrize("field_name", [
    "has_existing_electric_pump", "wants_crop_diversification", "has_aadhaar_seeded_bank",
])
@pytest.mark.parametrize(
    ("fact", "status"), [(None, "potentially_eligible"), (False, "eligible"), (True, "ineligible")],
)
def test_extra_boolean_rule_treats_false_as_an_active_requirement(field_name, fact, status):
    rules = SchemeRules.model_validate({"is_active": True, "extra_rules": {field_name: False}})
    result = evaluate_eligibility(FarmerProfile.model_validate({field_name: fact}), rules)

    assert result is not None
    assert result.status == status


def test_inactive_scheme_has_no_result():
    assert evaluate_eligibility(FarmerProfile(), SchemeRules(is_active=False)) is None


@pytest.mark.parametrize("invalid_rules", [
    {"extra_rules": {"unsupported_rule": True}},
    {"extra_rules": {"has_existing_electric_pump": "false"}},
    {"min_land_acres": 2, "max_land_acres": 1},
])
def test_invalid_rules_fail_validation(invalid_rules):
    with pytest.raises(ValidationError):
        SchemeRules.model_validate({"is_active": True, **invalid_rules})


def test_merge_preserves_unknowns_and_applies_explicit_changes():
    prior = FarmerProfile(land_acres=3.0, owns_land=True)
    merged = merge_profiles(prior, FarmerProfile(land_acres=None, is_income_tax_payer=False))
    assert merged == FarmerProfile(land_acres=3.0, owns_land=True, is_income_tax_payer=False)

    revised = merge_profiles(merged, FarmerProfile(land_acres=5.0, owns_land=False))
    assert revised == FarmerProfile(land_acres=5.0, owns_land=False, is_income_tax_payer=False)
    assert prior == FarmerProfile(land_acres=3.0, owns_land=True)


@pytest.mark.parametrize(("amount", "unit", "expected"), [(1, "hectare", 2.471), (16, "kanal", 2), (3, "acre", 3)])
def test_land_conversion(amount, unit, expected):
    assert to_acres(amount, unit) == pytest.approx(expected)


@pytest.mark.parametrize(("amount", "unit"), [(1, "bigha"), (-1, "acre"), (float("inf"), "acre")])
def test_land_conversion_rejects_ambiguous_units_and_invalid_values(amount, unit):
    with pytest.raises(ValueError):
        to_acres(amount, unit)
