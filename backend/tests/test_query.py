from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from backend.app import main
from backend.app.config import Settings
from backend.app.crm import LIMITS, machine_check
from backend.app.db import SchemeDatabase
from backend.app.ingestion import load_scheme
from backend.app.models import FarmerProfile
from backend.app.providers.gemini import FactExtraction, GeminiClient, GroundedAnswer
from backend.app.providers.gemini_http import GeminiError
from scripts.ingest import ROOT

URL = "/api/v1/query"


def scheme(scheme_id, *, passes_sql=True, **rules):
    seed = load_scheme(ROOT / "data/schemes/pm-kisan.yaml")
    return seed.model_dump(mode="json") | {
        "id": scheme_id, "is_active": True, "passes_sql": passes_sql, "eligible_states": None, "extra_rules": {},
    } | rules


def extract(**facts):
    return FactExtraction(
        extracted_facts=FarmerProfile(**facts), detected_language="pa",
        normalized_query_en="Find a farming scheme", intent="find scheme", wants_eligibility_check=True,
    )


@pytest.fixture
def query_client(monkeypatch):
    database = MagicMock(spec=SchemeDatabase)
    gemini = MagicMock(spec=GeminiClient)
    gemini.embeddings = SimpleNamespace(model="fixture-embedding")
    gemini.extract_facts.return_value = extract()
    gemini.embed_query.return_value = [1.0] + [0.0] * 767
    database.eligibility_rows.return_value = []
    database.search_chunks.return_value = []
    gemini.generate_answer.return_value = GroundedAnswer(answer="ਤਸਦੀਕਸ਼ੁਦਾ ਜਾਣਕਾਰੀ", citation_ids=[])

    monkeypatch.setattr(main, "SchemeDatabase", lambda _url: database)
    monkeypatch.setattr(main.GeminiClient, "from_settings", lambda _settings: gemini)
    with TestClient(main.create_app(Settings(_env_file=None))) as client:
        yield client, database, gemini


def cite_scheme(database, gemini, scheme_id):
    chunk_id = f"{scheme_id}::eligibility::01"
    database.search_chunks.return_value = [{
        "id": chunk_id, "scheme_id": scheme_id, "section": "eligibility",
        "title": "Eligibility", "content": "Verified fixture passage", "similarity": 0.9,
    }]
    gemini.generate_answer.return_value = GroundedAnswer(answer="Verified answer", citation_ids=[chunk_id])


def test_machine_advice_never_starts_an_eligibility_interview(query_client):
    client, database, gemini = query_client
    payload = {"language": "en", "machine": "happy:10", "transcript": "Would that be the right choice for me?",
               "history": [{"farmer": "Happy Seeder", "assistant": "Which version?"}]}
    gemini.machine_question.return_value = {"message": "Do you want straw on top?", "new_topic": False}
    assert client.post("/api/v1/interview/machine", json=payload).json() == gemini.machine_question.return_value
    gemini.machine_question.assert_called_once_with(**payload)
    gemini.machine_question.side_effect = GeminiError("offline")
    assert client.post("/api/v1/interview/machine", json=payload).status_code == 503
    database.eligibility_rows.assert_not_called()
    gemini.extract_facts.assert_not_called()


def test_recall_cannot_change_eligibility(query_client):
    client, database, gemini = query_client
    payload = {"language": "en", "transcript": "What machine did I want to buy?",
               "history": [{"farmer": "Happy Seeder", "assistant": "Which version?"}]}
    gemini.interview_recall.return_value = {"message": "You picked the Happy Seeder."}
    assert client.post("/api/v1/interview/recall", json=payload).json() == gemini.interview_recall.return_value
    assert client.post("/api/v1/interview/recall", json=payload | {"farmer_profile": {}}).status_code == 422
    gemini.interview_recall.assert_called_once_with(**payload)
    database.eligibility_rows.assert_not_called()
    gemini.extract_facts.assert_not_called()


def test_interview_help_is_read_only_and_has_no_eligibility_path(query_client):
    client, database, gemini = query_client
    payload = {"field": "applicant_type", "language": "en", "transcript": "I don't know",
               "question": "Who is applying?", "options": ["Individual farmer", "Cooperative"], "explanation": ""}
    turn = {"farmer": "I think I qualify", "assistant": "Who is applying?"}
    payload["history"] = [turn, {"farmer": "Actually I am unsure", "assistant": "In whose name?"}]
    gemini.interview_help.return_value = {"message": "Whose name will be on the form?"}
    response = client.post("/api/v1/interview/help", json=payload)
    assert response.json() == gemini.interview_help.return_value
    assert gemini.interview_help.call_args.kwargs["history"] == payload["history"]
    for invalid in [[turn | {"farmer_profile": {}}], [turn] * 513, [turn | {"assistant": "x" * 11000}] * 6]:
        assert client.post("/api/v1/interview/help", json=payload | {"history": invalid}).status_code == 422
    gemini.interview_help.assert_called_once()
    assert client.post("/api/v1/interview/help", json=payload | {"farmer_profile": {}}).status_code == 422
    gemini.interview_help.side_effect = GeminiError("offline")
    assert client.post("/api/v1/interview/help", json=payload).status_code == 503
    database.eligibility_rows.assert_not_called()
    gemini.extract_facts.assert_not_called()
    gemini.interview_replies.assert_not_called()


def test_query_cites_only_schemes_that_pass_sql_and_extra_rules(query_client):
    client, database, gemini = query_client
    gemini.extract_facts.return_value = extract(land_acres=3)
    database.eligibility_rows.return_value = [
        scheme("eligible"),
        scheme("potential", requires_land_ownership=True),
        scheme("sql-failure", passes_sql=False),
        scheme("extra-rule-failure", extra_rules={"has_existing_electric_pump": False}),
    ]
    database.search_chunks.return_value = [{
        "id": "eligible::benefit::01", "scheme_id": "eligible", "section": "benefit",
        "title": "Benefit", "content": "Verified fixture passage", "similarity": 0.9,
    }]
    gemini.generate_answer.return_value = GroundedAnswer(
        answer="ਤਸਦੀਕਸ਼ੁਦਾ ਜਾਣਕਾਰੀ", citation_ids=["eligible::benefit::01"],
    )

    response = client.post(URL, json={
        "query": "ਮੇਰੇ ਕੋਲ 3 ਏਕੜ ਹੈ", "ui_language": "en",
        "farmer_profile": {"state": "PB", "has_existing_electric_pump": True},
    })

    assert response.status_code == 200
    result = response.json()
    assert result["response_language"] == "pa"
    assert result["farmer_profile"]["state"] == "PB"
    assert result["farmer_profile"]["land_acres"] == 3
    assert result["ineligible_count"] == 2
    assert [match["id"] for match in result["eligible_schemes"]] == ["eligible"]
    assert result["potentially_eligible_schemes"] == []
    assert result["eligible_schemes"][0]["required_documents"][0]["label"] == "ਆਧਾਰ ਕਾਰਡ"
    assert result["missing_facts"] == []
    assert result["citations"] == [{
        "chunk_id": "eligible::benefit::01", "scheme_id": "eligible", "title": "Benefit",
        "section": "benefit", "similarity": 0.9,
    }]
    database.search_chunks.assert_called_once_with(
        ["eligible", "potential"], gemini.embed_query.return_value, "fixture-embedding",
    )
    assert [chunk.scheme_id for chunk in gemini.generate_answer.call_args.args[3]] == ["eligible"]


def test_query_skips_embeddings_and_generation_when_no_scheme_matches(query_client):
    client, database, gemini = query_client
    database.eligibility_rows.return_value = [scheme("excluded", passes_sql=False)]

    response = client.post(URL, json={"query": "Find a scheme"})

    assert response.status_code == 200
    assert response.json()["ineligible_count"] == 1
    assert response.json()["eligible_schemes"] == []
    assert response.json()["citations"] == []
    database.search_chunks.assert_not_called()
    gemini.embed_query.assert_not_called()
    gemini.generate_answer.assert_not_called()


@pytest.mark.parametrize(("lang", "question", "closed", "documents"), [
    ("en", "Can I get help paying for a machine to manage paddy straw?", "closed", "documents"),
    ("hi", "क्या पराली मशीन के लिए सब्सिडी मिल सकती है?", "बंद", "दस्तावेज़"),
    ("pa", "ਕੀ ਪਰਾਲੀ ਸੰਭਾਲਣ ਵਾਲੀ ਮਸ਼ੀਨ ਲਈ ਸਬਸਿਡੀ ਮਿਲ ਸਕਦੀ ਹੈ?", "ਬੰਦ", "ਕਾਗਜ਼"),
])
def test_closed_crm_is_information_only(query_client, lang, question, closed, documents):
    client, database, gemini = query_client
    seed = load_scheme(ROOT / "data/schemes/punjab-crm.yaml")
    database.eligibility_rows.return_value = [
        scheme("pm-kisan"), seed.model_dump(mode="json") | {"passes_sql": False},
    ]
    gemini.extract_facts.return_value = extract(state="PB", applicant_type="individual", crops=["paddy"])
    request = {"query": question, "response_language": lang}
    result = client.post(URL, json=request).json()
    assert result["closed_scheme"]["id"] == "punjab-crm"
    assert closed in result["answer"] and "50%" in result["answer"] and "31" in result["answer"]
    assert not result["eligible_schemes"] and not result["potentially_eligible_schemes"]
    assert not result["missing_facts"] and not result["citations"]
    gemini.extract_facts.side_effect = GeminiError("offline")
    result = client.post(URL, json=request | {"query": question + " " + documents}).json()
    assert result["used_fallback"] and closed in result["answer"]
    for doc in seed.required_documents:
        assert getattr(doc.label, lang) in result["answer"]
    database.search_chunks.assert_not_called()
    gemini.embed_query.assert_not_called()


@pytest.mark.parametrize(("lang", "question", "matched", "closed"), [
    ("en", "It's okay, I just want to know if I would be eligible for it", "two basic conditions", "closed"),
    ("hi", "क्या मैं इसके लिए पात्र हूँ?", "दोनों बुनियादी", "बंद"),
    ("pa", "ਕੀ ਮੈਂ ਇਸ ਲਈ ਯੋਗ ਹਾਂ?", "ਦੋਵੇਂ ਮੁੱਢਲੀਆਂ", "ਬੰਦ"),
])
def test_crm_follow_up_keeps_topic_and_checks_only_known_rules(query_client, lang, question, matched, closed):
    client, database, gemini = query_client
    row = load_scheme(ROOT / "data/schemes/punjab-crm.yaml").model_dump(mode="json")
    row.update(passes_sql=False, crm_scope="state")
    database.eligibility_rows.return_value = [scheme("pm-kisan"), row]
    gemini.extract_facts.side_effect = GeminiError("offline")
    first = client.post(URL, json={"query": "Tell me about PM CRM", "ui_language": lang}).json()
    assert closed in first["answer"] and not first["missing_facts"]
    request = {"query": question, "ui_language": lang,
               "context": {"question": first["normalized_query_en"], "answer": first["answer"]}}
    for field, value in [("state", "PB"), ("applicant_type", "individual")]:
        row["crm_scope"] = field
        result = client.post(URL, json=request).json()
        assert [fact["field"] for fact in result["missing_facts"]] == [field]
        assert result["missing_facts"][0]["scheme_ids"] == ["punjab-crm"]
        request.setdefault("farmer_profile", {})[field] = value
    row["crm_scope"] = "basic_match"
    result = client.post(URL, json=request).json()
    assert matched in result["answer"] and closed in result["answer"]
    assert [fact["field"] for fact in result["missing_facts"]] == ["crm_machine"]
    assert not result["eligible_schemes"]
    assert not result["potentially_eligible_schemes"] and result["closed_scheme"]["id"] == "punjab-crm"
    database.search_chunks.assert_not_called()
    gemini.generate_answer.assert_not_called()


@pytest.mark.parametrize(("scope", "phrase"), [
    ("outside_state", "outside Punjab"), ("group", "separate rules"), ("basic_match", "cannot confirm full eligibility"),
])
def test_crm_uses_sql_scope_even_if_extractor_misses_intent(query_client, scope, phrase):
    client, database, gemini = query_client
    row = load_scheme(ROOT / "data/schemes/punjab-crm.yaml").model_dump(mode="json")
    database.eligibility_rows.return_value = [row | {"passes_sql": False, "crm_scope": scope}]
    gemini.extract_facts.return_value = extract().model_copy(update={"wants_eligibility_check": False})
    result = client.post(URL, json={
        "query": "Would I qualify?", "response_language": "en",
        "context": {"question": "Punjab CRM", "answer": "Applications are closed."},
    }).json()
    assert phrase in result["answer"] and "closed" in result["answer"]
    assert bool(result["missing_facts"]) == (scope == "basic_match")
    assert not result["eligible_schemes"]


@pytest.mark.parametrize(("lang", "name", "closed"), [
    ("en", "Happy Seeder", "closed"), ("hi", "हैप्पी सीडर", "बंद"), ("pa", "ਹੈਪੀ ਸੀਡਰ", "ਬੰਦ"),
])
def test_crm_machine_selection_needs_exact_variant_and_sql_match(query_client, lang, name, closed):
    client, database, gemini = query_client
    row = load_scheme(ROOT / "data/schemes/punjab-crm.yaml").model_dump(mode="json")
    row.update(passes_sql=False, crm_scope="basic_match", crm_limit=None)
    database.eligibility_rows.return_value = [row]
    request = {"query": name, "response_language": lang, "crm_machine": "happy",
               "context": {"scheme_id": "punjab-crm", "question": "Punjab CRM", "answer": "Closed."},
               "farmer_profile": {"state": "PB", "applicant_type": "individual"}}
    result = client.post(URL, json=request).json()
    fact, = result["missing_facts"]
    assert fact["field"] == "crm_variant" and name in fact["prompt"]
    assert [opt["value"] for opt in fact["options"]] == ["happy:9", "happy:10", "happy:11", "happy:12", "other"]
    assert set(result["interview_translations"]) == {"en", "hi", "pa"} - {lang}
    for code, view in result["interview_translations"].items():
        translated, = view["missing_facts"]
        assert translated["prompt"] != fact["prompt"]
        assert [o["value"] for o in translated["options"]] == [o["value"] for o in fact["options"]]
        assert view["closed_scheme"]["name"] == row["name"][code]
    database.eligibility_rows.assert_called_once()
    for choice in ("happy:9", "happy:13", "tractor", "other"):
        result = client.post(URL, json=request | {"crm_machine": choice}).json()
        assert closed in result["answer"] and "₹" not in result["answer"]
        assert not result["eligible_schemes"] and not result["missing_facts"]
    row["crm_limit"] = 81400
    result = client.post(URL, json=request | {"crm_machine": "happy:9"}).json()
    assert database.eligibility_rows.call_args.kwargs["crm_machine"] == "happy:9"
    assert all(part in result["answer"] for part in (name, "₹81,400", closed))
    assert not result["eligible_schemes"] and not result["potentially_eligible_schemes"]
    assert "crm_machine" not in result["farmer_profile"]
    assert result["closed_scheme"]["source_url"].endswith("CRM_Guidelines_2026-27.pdf#page=25")
    gemini.extract_facts.assert_not_called()
    database.search_chunks.assert_not_called()


def test_crm_individual_annexure_limits_and_localized_choices():
    # Annexure I in printed order, pp. 23–24. Do not use hiring-centre rates.
    assert list(LIMITS.values()) == [
        59700, 81400, 84150, 86350, 90200, 110000, 72500, 85800, 90200, 95700, 147100, 27500,
        70500, 91500, 125400, 24800, 28200, 30800, 33000, 120000, 150000, 44000,
        220000, 239500, 990000, 660000, 165000, 82500, 90000, 192500, 260000, 305000, 262000,
    ]
    for index in range(3):
        _, questions = machine_check(None, None, index)
        seen = set()
        for option in questions[0].options:
            if option.value == "other":
                continue
            _, variants = machine_check(option.value, LIMITS.get(option.value), index)
            for item in variants[0].options if variants else [option]:
                if item.value == "other":
                    continue
                answer, pending = machine_check(item.value, LIMITS[item.value], index)
                assert item.label in answer and "₹" in answer and not pending
                seen.add(item.value)
        assert seen == set(LIMITS)


@pytest.mark.parametrize("query", ["I am eligible for this scheme?", "Am I eligible for this scheme?",
                                   "Eligibility for this scheme?", "Can I apply for it?"])
def test_crm_context_beats_wrong_pm_kisan_rewrite(query_client, query):
    client, database, gemini = query_client
    gemini.extract_facts.return_value = extract().model_copy(update={"normalized_query_en": "Am I eligible for PM-KISAN?"})
    crm = load_scheme(ROOT / "data/schemes/punjab-crm.yaml").model_dump(mode="json")
    database.eligibility_rows.return_value = [
        scheme("pm-kisan"), crm | {"passes_sql": False, "crm_scope": "state"},
    ]
    request = {"query": query, "response_language": "en",
               "context": {"scheme_id": "punjab-crm", "question": "Machinery support", "answer": "Applications closed."}}
    result = client.post(URL, json=request).json()
    assert result["closed_scheme"]["id"] == "punjab-crm"
    assert result["missing_facts"][0]["scheme_ids"] == ["punjab-crm"]
    database.eligibility_rows.return_value = [scheme("pm-kisan")]
    result = client.post(URL, json=request).json()
    assert not result["missing_facts"] and not result["eligible_schemes"]
    database.search_chunks.assert_not_called()


def test_closed_crm_cannot_enter_pm_kisan_retrieval(query_client):
    client, database, gemini = query_client
    crm = load_scheme(ROOT / "data/schemes/punjab-crm.yaml")
    database.eligibility_rows.return_value = [
        crm.model_dump(mode="json") | {"passes_sql": True}, scheme("pm-kisan"),
    ]
    cite_scheme(database, gemini, "pm-kisan")
    result = client.post(URL, json={"query": "Am I eligible for PM-KISAN?",
                                    "context": {"scheme_id": "punjab-crm", "question": "Punjab CRM", "answer": "Closed."}}).json()
    assert result["closed_scheme"] is None and result["ineligible_count"] == 0
    assert database.search_chunks.call_args.args[0] == ["pm-kisan"]


def test_pm_kisan_requires_explicit_family_confirmations(query_client):
    client, database, gemini = query_client
    cite_scheme(database, gemini, "pm-kisan")
    seed = load_scheme(ROOT / "data/schemes/pm-kisan.yaml")
    database.eligibility_rows.return_value = [seed.model_dump(mode="json") | {"passes_sql": True}]
    gemini.extract_facts.return_value = extract(
        state="PB", owns_land=True, is_govt_employee=False, is_income_tax_payer=False,
        pm_kisan_family_land=True, pm_kisan_land_history=True, pm_kisan_no_exclusions=True,
    )
    request = {"query": "Can I receive PM-KISAN?"}

    unconfirmed = client.post(URL, json=request).json()
    assert unconfirmed["eligible_schemes"] == []
    assert unconfirmed["potentially_eligible_schemes"][0]["id"] == "pm-kisan"
    assert {fact["field"] for fact in unconfirmed["missing_facts"]} == {
        "pm_kisan_family_land", "pm_kisan_land_history", "pm_kisan_no_exclusions",
    }

    facts = dict.fromkeys((fact["field"] for fact in unconfirmed["missing_facts"]), True)
    confirmed = client.post(URL, json=request | {"farmer_profile": facts}).json()
    assert confirmed["eligible_schemes"][0]["id"] == "pm-kisan"
    assert confirmed["missing_facts"] == []

    for field in facts:
        rejected = client.post(URL, json=request | {"farmer_profile": facts | {field: False}}).json()
        assert rejected["ineligible_count"] == 1
        assert rejected["eligible_schemes"] == rejected["potentially_eligible_schemes"] == []


def test_confirmed_fact_promotes_a_potential_match(query_client):
    client, database, gemini = query_client
    cite_scheme(database, gemini, "land-scheme")
    database.eligibility_rows.return_value = [scheme("land-scheme", requires_land_ownership=True)]
    first = client.post(URL, json={"query": "Find a scheme"}).json()
    assert first["potentially_eligible_schemes"][0]["id"] == "land-scheme"
    assert first["missing_facts"] == [{
        "field": "owns_land", "type": "boolean", "prompt": "ਕੀ ਜ਼ਮੀਨ ਤੁਹਾਡੀ ਆਪਣੀ ਹੈ?",
        "options": [{"value": False, "label": "ਨਹੀਂ"}, {"value": True, "label": "ਹਾਂ"}],
        "scheme_ids": ["land-scheme"],
    }]

    follow_up = first["farmer_profile"] | {"owns_land": True}
    second = client.post(URL, json={"query": "Find a scheme", "farmer_profile": follow_up}).json()

    assert second["potentially_eligible_schemes"] == []
    assert second["missing_facts"] == []
    assert second["eligible_schemes"][0]["id"] == "land-scheme"
    assert database.eligibility_rows.call_args.args[0].owns_land is True


def test_query_rejects_blank_input_before_llm_and_hides_provider_errors(query_client):
    client, _, gemini = query_client
    invalid = client.post(URL, json={"query": "  "})
    assert invalid.status_code == 422
    gemini.extract_facts.assert_not_called()

    gemini.extract_facts.side_effect = GeminiError("Private provider detail")
    unavailable = client.post(URL, json={"query": "Find a scheme"})
    assert unavailable.status_code == 503
    assert unavailable.json()["error"]["code"] == "LLM_UNAVAILABLE"
    assert "Private provider detail" not in unavailable.text

    gemini.extract_facts.side_effect = GeminiError("Private quota detail", status_code=429)
    limited = client.post(URL, json={"query": "Find a scheme"})
    assert limited.status_code == 429
    assert limited.json()["error"]["code"] == "RATE_LIMITED"
    assert "Private quota detail" not in limited.text


def test_context_and_explicit_language_are_used_for_grounded_follow_up(query_client):
    client, database, gemini = query_client
    database.eligibility_rows.return_value = [scheme("eligible")]
    facts = extract(land_acres=3.0).model_copy(update={"normalized_query_en": "Find irrigation support for three acres"})
    gemini.extract_facts.return_value = facts
    gemini.generate_answer.return_value = GroundedAnswer(answer="सत्यापित जवाब", citation_ids=[])
    context = {"question": "Find irrigation support", "answer": "How many acres?", "follow_up": "How many acres?"}

    response = client.post(URL, json={
        "query": "Three acres", "response_language": "hi", "context": context,
        "farmer_profile": {"state": "PB"},
    })
    assert response.status_code == 200
    result = response.json()
    assert result["response_language"] == "hi"
    assert result["answer"] == "सत्यापित जवाब"
    assert result["farmer_profile"]["state"] == "PB"
    assert result["farmer_profile"]["land_acres"] == 3
    assert gemini.extract_facts.call_args.args[2].model_dump(exclude_none=True) == context
    assert gemini.generate_answer.call_args.args[:2] == (facts.normalized_query_en, "hi")


def test_unanswered_solar_pump_query_never_starts_pm_kisan_interview(query_client):
    client, database, gemini = query_client
    database.eligibility_rows.return_value = [scheme("pm-kisan", requires_land_ownership=True)]
    cite_scheme(database, gemini, "pm-kisan")
    gemini.generate_answer.return_value = GroundedAnswer(answer="Insufficient evidence", citation_ids=[])
    result = client.post(URL, json={"query": "Do I qualify for a solar pump subsidy?"}).json()
    assert result["missing_facts"] == []
    assert result["potentially_eligible_schemes"] == []
    assert result["eligible_schemes"] == []


@pytest.mark.parametrize(("language", "question"), [
    ("en", "What documents do I need for PM-KISAN?"),
    ("hi", "पीएम किसान के लिए कौन से दस्तावेज़ चाहिए?"),
    ("pa", "ਪੀਐੱਮ ਕਿਸਾਨ ਲਈ ਕਿਹੜੇ ਕਾਗਜ਼ ਚਾਹੀਦੇ ਹਨ?"),
])
@pytest.mark.parametrize("owner", [None, True])
def test_documents_question_keeps_checklist_without_interview(query_client, language, question, owner):
    client, database, gemini = query_client
    row = scheme("pm-kisan", requires_land_ownership=True)
    row["required_documents"].append({
        "id": "optional", "required": False, "label": {language: "Optional form"},
    })
    database.eligibility_rows.return_value = [row, scheme("uncited")]
    cite_scheme(database, gemini, "pm-kisan")
    gemini.extract_facts.return_value = extract(owns_land=owner).model_copy(update={"wants_eligibility_check": False})
    result = client.post(URL, json={"query": question, "response_language": language}).json()
    group = "eligible_schemes" if owner else "potentially_eligible_schemes"
    docs = result[group][0]["required_documents"]
    assert len([doc for doc in docs if doc["required"]]) == 4
    for doc in docs:
        assert result["answer"].count(doc["label"]) == int(doc["required"])
    assert gemini.generate_answer.call_args.kwargs["include_checklist"]
    assert result["missing_facts"] == []


@pytest.mark.parametrize(("language", "confirmed", "pending"), [
    ("en", "you qualify", "still unconfirmed"),
    ("hi", "पात्र हैं", "तय नहीं"),
    ("pa", "ਯੋਗ ਹੋ", "ਪੱਕੀ ਨਹੀਂ"),
])
@pytest.mark.parametrize("owner", [None, True])
def test_combined_checklist_uses_evaluated_status(query_client, language, confirmed, pending, owner):
    client, database, gemini = query_client
    database.eligibility_rows.return_value = [scheme("pm-kisan", requires_land_ownership=True)]
    cite_scheme(database, gemini, "pm-kisan")
    gemini.extract_facts.return_value = extract(owns_land=owner).model_copy(update={
        "normalized_query_en": "Am I eligible for PM-KISAN and which documents do I need?",
    })
    gemini.generate_answer.return_value.answer = "Wrong status (pm-kisan::eligibility::01)"
    result = client.post(URL, json={"query": "And what do I need?", "response_language": language}).json()
    assert (confirmed if owner else pending) in result["answer"]
    assert "Wrong status" not in result["answer"] and "::" not in result["answer"]
    assert bool(result["missing_facts"]) == (owner is None)
    group = "eligible_schemes" if owner else "potentially_eligible_schemes"
    for doc in result[group][0]["required_documents"]:
        assert result["answer"].count(doc["label"]) == 1


@pytest.mark.parametrize(("language", "text"), [
    ("en", "You may receive ₹6,000 [1]."),
    ("hi", "आपको ₹6,000 मिल सकते हैं [pm-kisan::eligibility::01]।"),
    ("pa", "ਤੁਹਾਨੂੰ ₹6,000 ਮਿਲ ਸਕਦੇ ਹਨ (pm-kisan::documents::01)।"),
])
def test_clean_answer_preserves_amount_and_source_metadata(query_client, language, text):
    client, database, gemini = query_client
    database.eligibility_rows.return_value = [scheme("pm-kisan")]
    cite_scheme(database, gemini, "pm-kisan")
    gemini.generate_answer.return_value.answer = text
    result = client.post(URL, json={"query": "PM-KISAN benefits", "response_language": language}).json()
    assert result["answer"] == text.rsplit(" ", 1)[0] + text[-1]
    assert result["citations"][0]["chunk_id"] == "pm-kisan::eligibility::01"
    assert not gemini.generate_answer.call_args.kwargs["include_checklist"]


def test_answer_failure_keeps_verified_scheme_results(query_client):
    client, database, gemini = query_client
    database.eligibility_rows.return_value = [scheme("eligible"), scheme("potential", requires_land_ownership=True)]
    gemini.generate_answer.side_effect = GeminiError("Private quota detail", status_code=429)
    response = client.post(URL, json={"query": "Find a scheme"})
    assert response.status_code == 200
    result = response.json()
    assert [item["id"] for item in result["eligible_schemes"]] == ["eligible"]
    assert result["answer_error"] == "RATE_LIMITED"
    assert result["missing_facts"] == []
    assert result["answer"] == ""
    assert result["citations"] == []
    assert "Private quota detail" not in response.text


@pytest.mark.parametrize(("lang", "question", "pending"), [
    ("en", "Am I eligible for PM-KISAN? What documents do I need?", "still unconfirmed"),
    ("hi", "क्या मैं पी एम किसान के लिए पात्र हूँ? कौन से दस्तावेज़ चाहिए?", "तय नहीं"),
    ("pa", "ਕੀ ਮੈਂ ਪੀ.ਐੱਮ. ਕਿਸਾਨ ਲਈ ਯੋਗ ਹਾਂ? ਕਿਹੜੇ ਕਾਗਜ਼ ਚਾਹੀਦੇ ਹਨ?", "ਪੱਕੀ ਨਹੀਂ"),
])
@pytest.mark.parametrize(("method", "stage", "status"), [
    ("extract_facts", "extraction", 503), ("embed_query", "embedding", 429),
    ("generate_answer", "generation", None),
])
def test_pm_kisan_record_fallback(query_client, caplog, lang, question, pending, method, stage, status):
    client, database, gemini = query_client
    seed = load_scheme(ROOT / "data/schemes/pm-kisan.yaml")
    database.eligibility_rows.return_value = [
        scheme("unrelated"), seed.model_dump(mode="json") | {"passes_sql": True},
    ]
    getattr(gemini, method).side_effect = GeminiError("private provider text", status_code=status)
    request = {"query": question, "ui_language": lang, "response_language": lang, "farmer_profile": {"state": "PB"}}
    response = client.post(URL, json=request)
    assert response.status_code == 200
    result = response.json()
    assert result["used_fallback"] and not result["answer_error"] and not result["citations"]
    assert pending in result["answer"] and result["eligible_schemes"] == []
    assert [m["id"] for m in result["potentially_eligible_schemes"]] == ["pm-kisan"]
    assert len(result["missing_facts"]) == 3
    assert set(result["interview_translations"]) == {"en", "hi", "pa"} - {lang}
    for code, view in result["interview_translations"].items():
        assert [f["field"] for f in view["missing_facts"]] == [f["field"] for f in result["missing_facts"]]
        assert view["potentially_eligible_schemes"][0]["name"] == getattr(seed.name, code)
        assert getattr(seed.required_documents[0].label, code) in view["answer"]
    database.eligibility_rows.assert_called_once()
    for doc in seed.required_documents:
        assert result["answer"].count(getattr(doc.label, lang)) == 1
    assert f"stage={stage}" in caplog.text and question not in caplog.text
    assert "private provider text" not in caplog.text + response.text
    if method == "extract_facts":
        gemini.embed_query.assert_not_called()
    if method != "generate_answer":
        gemini.generate_answer.assert_not_called()

    profile = request["farmer_profile"]
    profile.update({fact["field"]: True for fact in result["missing_facts"]})
    confirmed = client.post(URL, json=request).json()
    assert [m["id"] for m in confirmed["eligible_schemes"]] == ["pm-kisan"]
    assert not confirmed["missing_facts"] and pending not in confirmed["answer"]
    assert not confirmed["interview_translations"]
    profile["pm_kisan_no_exclusions"] = False
    excluded = client.post(URL, json=request).json()
    assert not excluded["eligible_schemes"] and not excluded["potentially_eligible_schemes"]
    assert not excluded["missing_facts"] and excluded["ineligible_count"] == 1


def test_outage_without_extraction_uses_only_named_active_sql_matches(query_client):
    client, database, gemini = query_client
    gemini.extract_facts.side_effect = GeminiError("offline")
    for question in ("Am I eligible for solar pumps?", "Can I apply for PM Kisan Maandhan?"):
        assert client.post(URL, json={"query": question}).status_code == 503
    database.eligibility_rows.assert_not_called()
    database.eligibility_rows.return_value = [scheme("pm-kisan", passes_sql=False)]
    result = client.post(URL, json={"query": "PM Kisan benefits?"}).json()
    assert not result["eligible_schemes"] and not result["missing_facts"]
    database.eligibility_rows.return_value = [scheme("pm-kisan")]
    result = client.post(URL, json={"query": "PM Kisan benefits?", "response_language": "hi"}).json()
    assert result["answer"].endswith(result["eligible_schemes"][0]["benefit_summary"])
    assert result["response_language"] == "hi" and not result["missing_facts"]
