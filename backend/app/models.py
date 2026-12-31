from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool

LanguageCode = Literal["en", "hi", "pa"]
ApplicantType = Literal["individual", "fpo", "cooperative", "panchayat"]
EligibilityStatus = Literal["eligible", "potentially_eligible", "ineligible"]
FarmerField = Literal[
    "state",
    "land_acres",
    "owns_land",
    "crops",
    "is_income_tax_payer",
    "is_govt_employee",
    "applicant_type",
    "has_existing_electric_pump",
    "wants_crop_diversification",
    "has_aadhaar_seeded_bank",
    "pm_kisan_family_land",
    "pm_kisan_land_history",
    "pm_kisan_no_exclusions",
]


class ConversationContext(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=1, max_length=3000)
    answer: str = Field(max_length=3000)
    follow_up: str | None = Field(default=None, max_length=1500)
    scheme_id: str | None = Field(default=None, max_length=100)


class ExtractedFarmerFacts(BaseModel):
    model_config = ConfigDict(extra="forbid")

    state: str | None = Field(default=None, pattern=r"^[A-Z]{2}$")
    land_acres: float | None = Field(default=None, ge=0, allow_inf_nan=False, strict=True)
    owns_land: StrictBool | None = None
    crops: list[str] | None = None
    is_income_tax_payer: StrictBool | None = None
    is_govt_employee: StrictBool | None = None
    applicant_type: ApplicantType | None = None
    has_existing_electric_pump: StrictBool | None = None
    wants_crop_diversification: StrictBool | None = None
    has_aadhaar_seeded_bank: StrictBool | None = None


class FarmerProfile(ExtractedFarmerFacts):
    # Only the profile submitted by the user can supply these confirmations.
    pm_kisan_family_land: StrictBool | None = None
    pm_kisan_land_history: StrictBool | None = None
    pm_kisan_no_exclusions: StrictBool | None = None


class MissingFactOption(BaseModel):
    value: StrictBool | str
    label: str


class MissingFact(BaseModel):
    field: FarmerField | Literal["crm_machine", "crm_variant"]
    type: Literal["boolean", "number", "select", "text"]
    options: list[MissingFactOption] = Field(default_factory=list)
    prompt: str
    scheme_ids: list[str]


class DocumentItem(BaseModel):
    id: str
    required: bool
    label: str
    note: str | None = None


class SchemeMatch(BaseModel):
    id: str
    status: EligibilityStatus
    name: str
    short_summary: str
    benefit_summary: str
    apply_url: str | None = None
    matched_criteria: list[str] = Field(default_factory=list)
    missing_fields: list[FarmerField] = Field(default_factory=list)
    required_documents: list[DocumentItem] = Field(default_factory=list)


class Citation(BaseModel):
    chunk_id: str
    scheme_id: str
    title: str
    section: str
    similarity: float = Field(ge=-1, le=1)
