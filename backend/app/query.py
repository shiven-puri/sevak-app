import logging
import re
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from backend.app.config import Settings
from backend.app.db import SchemeDatabase
from backend.app.eligibility import SchemeRules, evaluate_eligibility, merge_profiles
from backend.app.models import Citation, ConversationContext, DocumentItem, FarmerField, FarmerProfile, LanguageCode, MissingFact, SchemeMatch
from backend.app.providers.gemini import GeminiClient, GroundingChunk, NO_EVIDENCE
from backend.app.providers.gemini_http import GeminiError


class QueryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    query: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=3000)]
    ui_language: LanguageCode = "en"
    response_language: LanguageCode | None = None
    farmer_profile: FarmerProfile = Field(default_factory=FarmerProfile)
    context: ConversationContext | None = None


class ClosedScheme(BaseModel):
    id: str
    name: str
    source_url: str


class QueryResponse(BaseModel):
    response_language: LanguageCode
    normalized_query_en: str
    farmer_profile: FarmerProfile
    answer: str
    used_fallback: bool = False
    closed_scheme: ClosedScheme | None = None
    answer_error: Literal["LLM_UNAVAILABLE", "RATE_LIMITED"] | None = None
    eligible_schemes: list[SchemeMatch]
    potentially_eligible_schemes: list[SchemeMatch]
    ineligible_count: int
    missing_facts: list[MissingFact]
    citations: list[Citation]


LANGUAGE_INDEX = {"en": 0, "hi": 1, "pa": 2}
DOCUMENT_REQUEST = re.compile(
    r"\b(?:documents?|documentation|papers?|paperwork|checklist)\b|दस्तावेज|कागज|कागज़|चेकलिस्ट|"
    r"ਦਸਤਾਵੇਜ਼?|ਕਾਗਜ਼?|ਚੈੱਕਲਿਸਟ", re.I,
)
CHECKLIST_INTRO = (
    "You need the following documents for {name}.",
    "{name} के लिए ये दस्तावेज़ चाहिए।",
    "{name} ਲਈ ਇਹ ਕਾਗਜ਼ ਚਾਹੀਦੇ ਹਨ।",
)
CHECKLIST_STATUS = {
    "eligible": (
        "Based on your answers, you qualify for {name}.",
        "आपके जवाबों के अनुसार आप {name} के लिए पात्र हैं।",
        "ਤੁਹਾਡੇ ਜਵਾਬਾਂ ਮੁਤਾਬਕ ਤੁਸੀਂ {name} ਲਈ ਯੋਗ ਹੋ।",
    ),
    "potentially_eligible": (
        "Your eligibility for {name} is still unconfirmed.",
        "{name} के लिए आपकी पात्रता अभी तय नहीं हुई है।",
        "{name} ਲਈ ਤੁਹਾਡੀ ਯੋਗਤਾ ਅਜੇ ਪੱਕੀ ਨਹੀਂ ਹੈ।",
    ),
}
REQUIRED_INTRO = ("Required documents.", "ज़रूरी दस्तावेज़।", "ਲੋੜੀਂਦੇ ਕਾਗਜ਼।")
CHUNK_ID = r"[a-z0-9-]+::[a-z0-9_-]+::[0-9]+"
INLINE_SOURCE = re.compile(
    rf"[ \t]*(?:[\[(]\s*(?:source:\s*)?{CHUNK_ID}(?:\s*[,;]\s*{CHUNK_ID})*\s*[\])]|"
    rf"\[\d+(?:\s*,\s*\d+)*\]|{CHUNK_ID})", re.I,
)


def _answer_text(answer: str, lang: LanguageCode, checklists: list[SchemeMatch], interview: bool) -> str:
    # Both speech providers read this text. Source metadata stays separate.
    clean = INLINE_SOURCE.sub("", answer).strip()
    index = LANGUAGE_INDEX[lang]
    parts = []
    for match in checklists:
        labels = [doc.label for doc in match.required_documents if doc.required]
        if labels:
            if interview:
                parts.append(CHECKLIST_STATUS[match.status][index].format(name=match.name))
                parts.append(REQUIRED_INTRO[index])
            else:
                parts.append(CHECKLIST_INTRO[index].format(name=match.name))
            parts.append(", ".join(labels) + ("." if lang == "en" else "।"))
    # For personal checklist requests only the evaluated status may describe eligibility.
    if not (interview and parts) and any(char.isalnum() for char in clean):
        parts.insert(0, clean)
    return " ".join(parts) or NO_EVIDENCE[lang]


NO_MATCH = (
    "I found no matching active schemes based on the information provided.",
    "दी गई जानकारी के आधार पर कोई सक्रिय योजना नहीं मिली।",
    "ਦਿੱਤੀ ਜਾਣਕਾਰੀ ਦੇ ਆਧਾਰ ਉੱਤੇ ਕੋਈ ਮਿਲਦੀ ਸਰਗਰਮ ਯੋਜਨਾ ਨਹੀਂ ਮਿਲੀ।",
)
FACT_PROMPTS = {
    "state": ("Which state is your farm in?", "आपका खेत किस राज्य में है?", "ਤੁਹਾਡਾ ਖੇਤ ਕਿਹੜੇ ਸੂਬੇ ਵਿੱਚ ਹੈ?"),
    "land_acres": ("How many acres do you farm?", "आप कितने एकड़ में खेती करते हैं?", "ਤੁਸੀਂ ਕਿੰਨੇ ਏਕੜ ਵਿੱਚ ਖੇਤੀ ਕਰਦੇ ਹੋ?"),
    "crops": ("What crops do you grow?", "आप कौन सी फसलें उगाते हैं?", "ਤੁਸੀਂ ਕਿਹੜੀਆਂ ਫ਼ਸਲਾਂ ਉਗਾਉਂਦੇ ਹੋ?"),
    "owns_land": ("Do you own the land?", "क्या ज़मीन आपकी है?", "ਕੀ ਜ਼ਮੀਨ ਤੁਹਾਡੀ ਆਪਣੀ ਹੈ?"),
    "is_income_tax_payer": ("Do you pay income tax?", "क्या आप आयकर देते हैं?", "ਕੀ ਤੁਸੀਂ ਆਮਦਨ ਕਰ ਭਰਦੇ ਹੋ?"),
    "is_govt_employee": ("Are you a government employee?", "क्या आप सरकारी कर्मचारी हैं?", "ਕੀ ਤੁਸੀਂ ਸਰਕਾਰੀ ਕਰਮਚਾਰੀ ਹੋ?"),
    "applicant_type": ("What type of applicant are you?", "आप किस श्रेणी के आवेदक हैं?", "ਤੁਸੀਂ ਕਿਸ ਸ਼੍ਰੇਣੀ ਦੇ ਬਿਨੈਕਾਰ ਹੋ?"),
    "has_existing_electric_pump": ("Do you have an electric pump?", "क्या आपके पास बिजली का पंप है?", "ਕੀ ਤੁਹਾਡੇ ਕੋਲ ਬਿਜਲੀ ਦਾ ਪੰਪ ਹੈ?"),
    "wants_crop_diversification": ("Do you want to switch from paddy to another crop?", "क्या आप धान की जगह दूसरी फसल उगाना चाहते हैं?", "ਕੀ ਤੁਸੀਂ ਝੋਨੇ ਦੀ ਥਾਂ ਕੋਈ ਹੋਰ ਫ਼ਸਲ ਉਗਾਉਣਾ ਚਾਹੁੰਦੇ ਹੋ?"),
    "has_aadhaar_seeded_bank": ("Is your bank account linked to Aadhaar?", "क्या आपका बैंक खाता आधार से जुड़ा है?", "ਕੀ ਤੁਹਾਡਾ ਬੈਂਕ ਖਾਤਾ ਆਧਾਰ ਨਾਲ ਜੁੜਿਆ ਹੈ?"),
    "pm_kisan_family_land": (
        "Do Punjab land records show cultivable land owned by you, your spouse, or your minor children?",
        "क्या पंजाब के भूमि अभिलेखों में आपके, आपके जीवनसाथी या आपके नाबालिग बच्चों के नाम खेती योग्य ज़मीन है?",
        "ਕੀ ਪੰਜਾਬ ਦੇ ਜ਼ਮੀਨੀ ਰਿਕਾਰਡ ਵਿੱਚ ਤੁਹਾਡੇ, ਤੁਹਾਡੇ ਜੀਵਨ ਸਾਥੀ ਜਾਂ ਤੁਹਾਡੇ ਨਾਬਾਲਗ ਬੱਚਿਆਂ ਦੇ ਨਾਮ ਖੇਤੀਯੋਗ ਜ਼ਮੀਨ ਹੈ?",
    ),
    "pm_kisan_land_history": (
        "Did your family own that land on 1 February 2019, or inherit it after the owner's death and record the transfer?",
        "क्या 1 फ़रवरी 2019 को वह ज़मीन आपके परिवार की थी, या मालिक की मृत्यु के बाद विरासत में मिली और हस्तांतरण दर्ज हुआ?",
        "ਕੀ 1 ਫ਼ਰਵਰੀ 2019 ਨੂੰ ਉਹ ਜ਼ਮੀਨ ਤੁਹਾਡੇ ਪਰਿਵਾਰ ਦੀ ਸੀ, ਜਾਂ ਮਾਲਕ ਦੀ ਮੌਤ ਤੋਂ ਬਾਅਦ ਵਿਰਾਸਤ ਵਿੱਚ ਮਿਲੀ ਅਤੇ ਨਾਮ ਬਦਲੀ ਦਰਜ ਹੋਈ?",
    ),
    "pm_kisan_no_exclusions": (
        "Can you confirm none of these apply? The land is held by an institution; someone in your family holds or held a constitutional or specified elected office, has a covered government or public-sector job (current or retired), receives a covered monthly pension of ₹10,000 or more, paid income tax last assessment year, is a practising registered professional, or is an NRI applying as a new beneficiary; or another family member already receives PM-KISAN. MTS, Class IV and Group D exceptions apply to the employment and pension rules.",
        "क्या आप पुष्टि कर सकते हैं कि इनमें से कोई बात लागू नहीं होती? भूमि किसी संस्था की है; परिवार में कोई वर्तमान या पूर्व संवैधानिक या निर्दिष्ट निर्वाचित पदधारी है, सरकारी या सार्वजनिक क्षेत्र की नियम में आने वाली सेवा में है या उससे सेवानिवृत्त है, ₹10,000 या अधिक की नियम में आने वाली मासिक पेंशन पाता है, पिछले निर्धारण वर्ष में आयकर दिया है, पंजीकृत पेशे में कार्यरत है या नया लाभार्थी बनने वाला अनिवासी भारतीय है; या परिवार का कोई अन्य सदस्य पहले से पीएम-किसान ले रहा है। नौकरी और पेंशन के नियमों में एमटीएस, चतुर्थ श्रेणी और समूह डी के अपवाद हैं।",
        "ਕੀ ਤੁਸੀਂ ਪੁਸ਼ਟੀ ਕਰ ਸਕਦੇ ਹੋ ਕਿ ਇਨ੍ਹਾਂ ਵਿੱਚੋਂ ਕੋਈ ਗੱਲ ਲਾਗੂ ਨਹੀਂ ਹੁੰਦੀ? ਜ਼ਮੀਨ ਕਿਸੇ ਸੰਸਥਾ ਦੀ ਹੈ; ਪਰਿਵਾਰ ਵਿੱਚ ਕੋਈ ਮੌਜੂਦਾ ਜਾਂ ਸਾਬਕਾ ਸੰਵਿਧਾਨਕ ਜਾਂ ਨਿਰਧਾਰਤ ਚੁਣਿਆ ਹੋਇਆ ਅਹੁਦੇਦਾਰ ਹੈ, ਨਿਯਮ ਅਧੀਨ ਸਰਕਾਰੀ ਜਾਂ ਜਨਤਕ ਖੇਤਰ ਦੀ ਨੌਕਰੀ ਕਰਦਾ ਹੈ ਜਾਂ ਉਸ ਤੋਂ ਸੇਵਾਮੁਕਤ ਹੈ, ₹10,000 ਜਾਂ ਵੱਧ ਨਿਯਮ ਅਧੀਨ ਮਹੀਨਾਵਾਰ ਪੈਨਸ਼ਨ ਲੈਂਦਾ ਹੈ, ਪਿਛਲੇ ਕਰ-ਨਿਰਧਾਰਨ ਸਾਲ ਵਿੱਚ ਆਮਦਨ ਕਰ ਭਰਿਆ ਹੈ, ਰਜਿਸਟਰਡ ਪੇਸ਼ੇ ਵਿੱਚ ਕੰਮ ਕਰਦਾ ਹੈ ਜਾਂ ਨਵਾਂ ਲਾਭਪਾਤਰੀ ਬਣਨ ਵਾਲਾ ਪਰਵਾਸੀ ਭਾਰਤੀ ਹੈ; ਜਾਂ ਪਰਿਵਾਰ ਦਾ ਕੋਈ ਹੋਰ ਮੈਂਬਰ ਪਹਿਲਾਂ ਹੀ ਪੀਐੱਮ-ਕਿਸਾਨ ਲੈਂਦਾ ਹੈ। ਨੌਕਰੀ ਅਤੇ ਪੈਨਸ਼ਨ ਦੇ ਨਿਯਮਾਂ ਵਿੱਚ ਐੱਮਟੀਐੱਸ, ਚੌਥੀ ਸ਼੍ਰੇਣੀ ਅਤੇ ਗਰੁੱਪ ਡੀ ਲਈ ਛੋਟਾਂ ਹਨ।",
    ),
}
APPLICANT_LABELS = {
    "individual": ("Individual farmer", "व्यक्तिगत किसान", "ਵਿਅਕਤੀਗਤ ਕਿਸਾਨ"),
    "fpo": ("Farmer producer organisation", "किसान उत्पादक संगठन", "ਕਿਸਾਨ ਉਤਪਾਦਕ ਸੰਗਠਨ"),
    "cooperative": ("Cooperative", "सहकारी समिति", "ਸਹਿਕਾਰੀ ਸਭਾ"),
    "panchayat": ("Panchayat", "पंचायत", "ਪੰਚਾਇਤ"),
}


def localized_documents(items: list[dict], lang: LanguageCode) -> list[DocumentItem]:
    return [
        DocumentItem(id=item["id"], required=item["required"], label=item["label"][lang],
                     note=item["note"][lang] if item.get("note") is not None else None)
        for item in items
    ]


def _follow_ups(matches: list[SchemeMatch], lang: LanguageCode) -> list[MissingFact]:
    index = LANGUAGE_INDEX[lang]
    by_field: dict[FarmerField, list[str]] = {}
    for match in matches:
        for field in match.missing_fields:
            by_field.setdefault(field, []).append(match.id)

    prompts = []
    for field, scheme_ids in by_field.items():
        kind: Literal["boolean", "number", "select", "text"]
        if field == "applicant_type":
            kind = "select"
            options = [{"value": value, "label": labels[index]} for value, labels in APPLICANT_LABELS.items()]
        elif field in ("state", "crops", "land_acres"):
            kind = "number" if field == "land_acres" else "text"
            options = []
        else:
            kind = "boolean"
            no, yes = ("No", "नहीं", "ਨਹੀਂ"), ("Yes", "हाँ", "ਹਾਂ")
            if field == "pm_kisan_no_exclusions":
                no = ("An exclusion applies", "कोई अपवर्जन लागू है", "ਕੋਈ ਅਪਵਾਦ ਲਾਗੂ ਹੈ")
                yes = ("None apply", "कोई लागू नहीं है", "ਕੋਈ ਲਾਗੂ ਨਹੀਂ ਹੁੰਦਾ")
            options = [
                {"value": False, "label": no[index]},
                {"value": True, "label": yes[index]},
            ]
        prompts.append(MissingFact(field=field, type=kind, options=options,
                                   prompt=FACT_PROMPTS[field][index], scheme_ids=scheme_ids))
    return prompts


PM_KISAN = re.compile(r"\bp[. ]*m[. -]*kisan\b|पी[. ]*एम[. -]*किसान|ਪੀ[. ]*ਐੱ?ਮ[. -]*ਕਿਸਾਨ", re.I)
CRM = re.compile(
    r"\bcrm\b|crop residue|paddy straw|stubble|happy seeder|super seeder|पराली|फसल अवशेष|सी आर एम|"
    r"ਪਰਾਲੀ|ਫ਼?ਸਲ ਦੀ ਰਹਿੰਦ|ਸੀ ਆਰ ਐਮ", re.I,
)
CRM_DOCUMENTS = (
    "For individual registration, not bill uploads, the portal listed",
    "व्यक्तिगत पंजीकरण के लिए ये कागज़ थे, बिल अपलोड करने के लिए नहीं।",
    "ਇਹ ਕਾਗਜ਼ ਵਿਅਕਤੀਗਤ ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਲਈ ਸਨ, ਬਿੱਲ ਅਪਲੋਡ ਕਰਨ ਲਈ ਨਹੀਂ।",
)
OTHER_SCHEME = re.compile(r"maan?[- ]?dhan|मानधन|ਮਾਨਧਨ|kusum|कुसुम|ਕੁਸੁਮ|solar pump|सोलर पंप|ਸੋਲਰ ਪੰਪ", re.I)
PERSONAL = re.compile(
    r"\b(?:am i eligible|do i qualify|can i (?:apply|get|receive)|my eligibility)\b|"
    r"क्या मैं.*(?:पात्र|योग्य|आवेदन)|ਕੀ ਮੈਂ.*(?:ਯੋਗ|ਅਰਜ਼ੀ)", re.I,
)


def _log_failure(stage: str, error: GeminiError) -> None:
    # Never log the provider body, query, profile or request URL.
    logging.getLogger(__name__).warning("Gemini stage=%s reason=%s status=%s", stage, error.reason, error.status_code)


def run_query(request: QueryRequest, database: SchemeDatabase, settings: Settings) -> QueryResponse:
    named = bool(PM_KISAN.search(request.query) and not OTHER_SCHEME.search(request.query))
    crm = bool(CRM.search(request.query) and not named)
    try:
        gemini = GeminiClient.from_settings(settings)
        extracted = gemini.extract_facts(request.query, request.ui_language, request.context)
    except GeminiError as error:
        _log_failure("extraction", error)
        if not (named or crm):
            raise
        # Only reuse submitted facts. Never infer a location or a confirmation.
        extracted = None
    profile = request.farmer_profile
    if extracted:
        profile = merge_profiles(profile, extracted.extracted_facts)
    normalized = extracted.normalized_query_en if extracted else ""
    lang = request.response_language or (extracted.detected_language if extracted else request.ui_language)
    eligible = []
    potential = []
    ineligible_count = 0
    wants_documents = bool(DOCUMENT_REQUEST.search(f"{request.query} {normalized}"))

    for row in database.eligibility_rows(profile):
        # Published notices remain readable, but are never personal recommendations.
        if row["extra_rules"].get("applications_open") is False:
            if row["is_active"] and row["id"] == "punjab-crm" and (crm or (not named and CRM.search(normalized))):
                answer = row["short_summary"][lang]
                if wants_documents:
                    labels = [doc.label for doc in localized_documents(row["required_documents"], lang)]
                    answer += f" {CRM_DOCUMENTS[LANGUAGE_INDEX[lang]]} " + ", ".join(labels)
                else:
                    answer += " " + row["benefit_summary"][lang]
                return QueryResponse(
                    response_language=lang, normalized_query_en=normalized, farmer_profile=profile,
                    answer=answer, used_fallback=extracted is None,
                    closed_scheme=ClosedScheme(id=row["id"], name=row["name"][lang], source_url=row["source_url"]),
                    eligible_schemes=[], potentially_eligible_schemes=[], ineligible_count=0,
                    missing_facts=[], citations=[],
                )
            continue
        if not row["passes_sql"]:
            ineligible_count += 1
            continue
        rules = SchemeRules.model_validate({name: row[name] for name in SchemeRules.model_fields})
        decision = evaluate_eligibility(profile, rules)
        if decision is None:
            continue
        if decision.status == "ineligible":
            ineligible_count += 1
            continue
        match = SchemeMatch(
            id=row["id"], status=decision.status, name=row["name"][lang],
            short_summary=row["short_summary"][lang], benefit_summary=row["benefit_summary"][lang],
            apply_url=row["apply_url"], matched_criteria=decision.matched_criteria,
            missing_fields=decision.missing_fields,
            required_documents=localized_documents(row["required_documents"], lang),
        )
        (eligible if decision.status == "eligible" else potential).append(match)

    matches = eligible + potential
    answer = NO_MATCH[LANGUAGE_INDEX[lang]]
    answer_error = None
    citations = []
    fallback = extracted is None
    if matches and extracted:
        stage = "embedding"
        try:
            embedding = gemini.embed_query(extracted.normalized_query_en)
            rows = database.search_chunks([match.id for match in matches], embedding, gemini.embeddings.model)
            chunks = [GroundingChunk(row["id"], row["scheme_id"], row["title"], row["content"]) for row in rows]
            question = extracted.normalized_query_en if request.context is not None else request.query
            stage = "generation"
            grounded = gemini.generate_answer(question, lang, matches, chunks, include_checklist=wants_documents)
        except GeminiError as error:
            _log_failure(stage, error)
            fallback = named
            if not fallback:
                answer = ""
                answer_error = "RATE_LIMITED" if error.status_code == 429 else "LLM_UNAVAILABLE"
        else:
            answer = grounded.answer
            by_id = {row["id"]: row for row in rows}
            for chunk_id in dict.fromkeys(grounded.citation_ids):
                row = by_id[chunk_id]
                citations.append(Citation(chunk_id=chunk_id, scheme_id=row["scheme_id"], title=row["title"],
                                          section=row["section"], similarity=row["similarity"]))

    # The fallback relies on the active SQL record, never a fabricated passage citation.
    personal = extracted.wants_eligibility_check if extracted else bool(PERSONAL.search(request.query))
    supported = {"pm-kisan"} if fallback else {citation.scheme_id for citation in citations}
    interview = False
    if not answer_error:
        eligible = [match for match in eligible if match.id in supported]
        potential = [match for match in potential if match.id in supported]
        selected = eligible + potential
        interview = personal and bool(selected)
        if fallback and selected:
            match = selected[0]
            if interview:
                answer = CHECKLIST_STATUS[match.status][LANGUAGE_INDEX[lang]].format(name=match.name)
            else:
                answer = "" if wants_documents else f"{match.name}. {match.short_summary} {match.benefit_summary}"
        answer = _answer_text(answer, lang, selected if wants_documents else [], interview)

    return QueryResponse(
        response_language=lang, normalized_query_en=normalized, used_fallback=fallback,
        farmer_profile=profile, answer=answer, answer_error=answer_error, eligible_schemes=eligible,
        potentially_eligible_schemes=potential, ineligible_count=ineligible_count,
        missing_facts=_follow_ups(potential, lang) if interview else [], citations=citations,
    )
