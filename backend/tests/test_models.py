import pytest
from pydantic import ValidationError

from backend.app.models import FarmerProfile, MissingFact


def test_profile_distinguishes_unknown_from_explicit_false():
    profile = FarmerProfile.model_validate({"state": "PB", "owns_land": False})

    assert profile.owns_land is False
    assert profile.is_income_tax_payer is None
    assert profile.crops is None


@pytest.mark.parametrize(
    "facts",
    [
        {"owns_land": "false"},
        {"land_acres": -1},
        {"land_acres": float("inf")},
        {"applicant_type": "unknown"},
        {"is_income_taxpayer": False},
    ],
)
def test_profile_rejects_invalid_eligibility_facts(facts):
    with pytest.raises(ValidationError):
        FarmerProfile.model_validate(facts)


def test_missing_fact_serializes_boolean_choice_as_boolean():
    fact = MissingFact.model_validate(
        {
            "field": "owns_land",
            "type": "boolean",
            "options": [{"value": False, "label": "No"}],
            "prompt": "Do you own the land?",
            "scheme_ids": ["pm-kisan"],
        }
    )

    assert fact.model_dump(mode="json")["options"][0]["value"] is False
