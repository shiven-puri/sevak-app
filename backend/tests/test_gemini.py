import io
import json
from urllib.error import HTTPError

import pytest
from pydantic import SecretStr

from backend.app.config import Settings
from backend.app.models import SchemeMatch
from backend.app.providers import gemini_http
from backend.app.providers.gemini import GeminiClient, GroundingChunk
from backend.app.providers.gemini_http import GeminiError


@pytest.fixture
def client():
    return GeminiClient.from_settings(Settings(
        _env_file=None, gemini_api_key=SecretStr("fixture-credential"), gemini_model="fixture-flash",
        gemini_embedding_model="fixture-embedding", embedding_dim=768,
    ))


def fake_response(monkeypatch, payload):
    calls = []

    def fake_open(request, *, timeout):
        calls.append((request.full_url, json.loads(request.data)))
        return io.BytesIO(json.dumps(payload).encode())

    monkeypatch.setattr(gemini_http, "urlopen", fake_open)
    return calls


def generated(value, *, finish_reason="STOP"):
    return {"candidates": [{
        "finishReason": finish_reason,
        "content": {"parts": [{"text": json.dumps(value)}]},
    }]}


def test_extracts_validated_punjabi_facts_without_filling_unknowns(client, monkeypatch):
    query = "ਮੇਰੇ ਕੋਲ ਤਿੰਨ ਏਕੜ ਹੈ। ਪਰਾਲੀ ਲਈ ਕਿਹੜੀ ਸਬਸਿਡੀ ਹੈ?"
    calls = fake_response(monkeypatch, generated({
        "extracted_facts": {"land_acres": 3}, "detected_language": "pa",
        "normalized_query_en": "Subsidy for crop residue management on three acres", "intent": "find subsidy",
    }))

    result = client.extract_facts(query, "en")

    assert result.detected_language == "pa"
    assert result.extracted_facts.land_acres == 3
    assert result.extracted_facts.owns_land is None
    assert result.extracted_facts.state is None
    assert result.extracted_facts.crops is None
    endpoint, body = calls[0]
    assert endpoint.endswith("/fixture-flash:generateContent")
    assert json.loads(body["contents"][0]["parts"][0]["text"]) == {"query": query, "ui_language": "en"}
    config = body["generationConfig"]
    assert config["temperature"] == 0.0
    assert config["responseMimeType"] == "application/json"
    assert "extracted_facts" in config["responseJsonSchema"]["required"]


@pytest.mark.parametrize("payload", [
    {"candidates": []},
    generated({}, finish_reason="MAX_TOKENS"),
    generated({"extracted_facts": {"owns_land": "false"}, "detected_language": "pa",
               "normalized_query_en": "Land ownership", "intent": "check eligibility"}),
    generated({"extracted_facts": {}, "detected_language": "fr",
               "normalized_query_en": "Land ownership", "intent": "check eligibility"}),
])
def test_invalid_or_truncated_extraction_is_rejected(client, monkeypatch, payload):
    fake_response(monkeypatch, payload)
    with pytest.raises(GeminiError, match="invalid structured response"):
        client.extract_facts("fixture query", "en")


@pytest.mark.parametrize(("status", "attempts"), [(503, 2), (429, 1)])
def test_transient_provider_failure_retries_without_retrying_rate_limit(monkeypatch, status, attempts):
    calls = []

    def fake_open(request, *, timeout):
        calls.append(request)
        if len(calls) == 1:
            raise HTTPError(request.full_url, status, "private upstream detail", {}, io.BytesIO())
        return io.BytesIO(b'{"ok": true}')

    monkeypatch.setattr(gemini_http, "urlopen", fake_open)
    monkeypatch.setattr(gemini_http, "sleep", lambda _: None)
    if status == 429:
        with pytest.raises(GeminiError) as failure:
            gemini_http.post_json("model", "generateContent", {}, "fixture-key", purpose="generation")
        assert failure.value.status_code == 429
    else:
        assert gemini_http.post_json("model", "generateContent", {}, "fixture-key", purpose="generation") == {"ok": True}
    assert len(calls) == attempts


def test_query_embedding_uses_retrieval_query_and_normalizes(client, monkeypatch):
    calls = fake_response(monkeypatch, {"embedding": {"values": [3, 4] + [0] * 766}})

    assert client.embed_query("Crop residue subsidy") == [0.6, 0.8] + [0] * 766
    endpoint, payload = calls[0]
    assert endpoint.endswith("/fixture-embedding:embedContent")
    assert payload["taskType"] == "RETRIEVAL_QUERY"
    assert payload["outputDimensionality"] == 768
    assert payload["content"]["parts"] == [{"text": "Crop residue subsidy"}]


@pytest.mark.parametrize(("question", "transcript", "value"), [
    ("Did anyone in the family pay tax?", "I did not pay income tax.", False),
    ("क्या परिवार में किसी ने आयकर दिया?", "मैंने आयकर नहीं दिया।", False),
    ("ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕਿਸੇ ਨੇ ਕਰ ਭਰਿਆ?", "ਮੈਂ ਕਰ ਨਹੀਂ ਭਰਿਆ।", False),
    ("Did your family own land on 1 February 2019?", "Since 2019", True),
    ("Did anyone in your family get a pension?", "Nobody in our family gets a pension.", False),
])
def test_family_scope_and_cutoff(client, monkeypatch, question, transcript, value):
    reply = {"question": 0, "value": value, "quote": transcript}
    fake_response(monkeypatch, generated({"replies": [reply]}))
    expected = {0: False} if transcript.startswith("Nobody") else {}
    assert client.interview_replies(transcript, [question]) == expected


@pytest.mark.parametrize("hedge", ["maybe", "शायद", "ਸ਼ਾਇਦ", "I'm not sure"])
def test_uncertainty_blocks_even_a_confident_quote(client, monkeypatch, hedge):
    calls = fake_response(monkeypatch, generated({"replies": [{"question": 0, "value": True, "quote": "Yes"}]}))
    assert client.interview_replies(f"Yes, {hedge}", ["Owned in 2019?"]) == {}
    assert not calls


def test_individual_denial_does_not_hide_a_separate_correction(client, monkeypatch):
    personal = "I never held office."
    correction = "I was wrong, my wife paid income tax last assessment year."
    fake_response(monkeypatch, generated({"replies": [
        {"question": 0, "value": False, "quote": personal},
        {"question": 1, "value": True, "quote": correction},
    ]}))
    questions = ["Has anyone in your family held office?", "Did anyone in the family pay tax?"]
    assert client.interview_replies(f"{personal} {correction}", questions) == {1: True}


def test_machine_fit_uses_selected_variant_and_verified_notes(client, monkeypatch):
    message = "Happy Seeder leaves straw on top while sowing wheat. Is that your goal?"
    calls = fake_response(monkeypatch, generated({"message": message, "new_topic": False}))
    history = [{"farmer": "I want to sow wheat", "assistant": "Which machine?"}]
    answer = client.machine_question("en", "Would that be the right choice for me?", history, "happy:10")
    assert answer.message == message
    payload = json.loads(calls[0][1]["contents"][0]["parts"][0]["text"])
    assert payload["selected_machine"] == "Happy Seeder, 10 tines"
    assert payload["history"] == history
    assert "surface mulch" in payload["notes"]
    assert "Ask what job" not in payload["notes"]


def test_machine_fit_rejects_eligibility_claims(client, monkeypatch):
    fake_response(monkeypatch, generated({"message": "You are eligible.", "new_topic": False}))
    with pytest.raises(GeminiError):
        client.machine_question("en", "Is that right for me?", [], "happy")


def test_recall_returns_natural_answer_without_exposing_evidence(client, monkeypatch):
    history = [
        {"farmer": "Happy Seeder", "assistant": "Which version?"},
        {"farmer": "what machine had i selected", "assistant": "You chose Happy Seeder."},
    ]
    message = "You were looking at buying a Happy Seeder."
    calls = fake_response(monkeypatch, generated({"message": message, "evidence": ["Happy Seeder"]}))
    answer = client.interview_recall("en", "what machine did i want to buy", history)
    assert answer.model_dump() == {"message": message}
    payload = json.loads(calls[0][1]["contents"][0]["parts"][0]["text"])
    assert payload == {"history": history, "question": "what machine did i want to buy"}


@pytest.mark.parametrize("evidence", [[], ["Super Seeder"], ["Happy Seeder"], ["what machine had i selected"]])
def test_recall_rejects_inventions_suggestions_and_questions(client, monkeypatch, evidence):
    fake_response(monkeypatch, generated({"message": "You chose a machine.", "evidence": evidence}))
    history = [{"farmer": "what machine had i selected", "assistant": "Happy Seeder"}]
    answer = client.interview_recall("en", "what machine did i want to buy", history)
    assert "couldn’t confirm" in answer.message


def test_interview_guidance_uses_current_options_and_session_history(client, monkeypatch):
    guidance = {"message": "Would you like to keep the straw on the surface?", "proposed_machine": None}
    calls = fake_response(monkeypatch, generated(guidance))
    history = [
        {"farmer": "I have paddy straw", "assistant": "Which machine?"},
        {"farmer": "Not sure", "assistant": "What job do you want to do?"},
    ]
    reply = client.interview_help(
        "crm_machine", "en", question="Which machine?", options=["Happy Seeder", "Super Seeder"],
        transcript="Sow wheat", history=history,
    )
    assert reply.model_dump() == guidance
    payload = json.loads(calls[0][1]["contents"][0]["parts"][0]["text"])
    assert payload["turn"]["history"] == history
    assert payload["turn"]["transcript"] == "Sow wheat"
    assert "surface mulch" in payload["notes"]
    assert "presses it into compact" in payload["notes"]
    assert "straw rake" in payload["notes"]
    assert "A baler makes bales" not in payload["notes"]


def test_only_an_offered_machine_can_be_proposed(client, monkeypatch):
    for name in ["Super Seeder", "Baler", "Other", "Imaginary", "Super Seeder or Baler"]:
        proposal = {"message": "Super Seeder mixes straw into the soil.", "proposed_machine": name}
        fake_response(monkeypatch, generated(proposal))
        options = ["Happy Seeder", "Super Seeder", "Other", "Imaginary"]
        if name == "Super Seeder":
            assert client.interview_help("crm_machine", "en", options=options).model_dump() == proposal
        else:
            with pytest.raises(GeminiError):
                client.interview_help("crm_machine", "en", options=options)


@pytest.mark.parametrize("output", [
    {"message": "You are eligible."}, {"message": "आपको ₹500 मिलेंगे।"}, {"message": "ਸਬਸਿਡੀ ਮਿਲੇਗੀ।"},
    {"message": "Sure", "choice": "happy"}, {"message": "Okay", "farmer_profile": {"state": "PB"}},
    {"message": ""}, {"message": "a" * 501}, {"message": "What job? ਤੁਸੀਂ ਕੀ ਕਰਨਾ ਹੈ?"},
])
def test_guidance_rejects_invalid_outputs(client, monkeypatch, output):
    fake_response(monkeypatch, generated(output | {"proposed_machine": None}))
    with pytest.raises(GeminiError):
        client.interview_help("crm_machine", "en", transcript="I'm not sure")


def test_interview_replies_require_transcript_evidence(client, monkeypatch):
    questions = ["Is the land registered in your name?", "Did you own it in 2019?"]
    transcript = "Yes, it has been mine since 2015."
    first = {"question": 0, "value": True, "quote": "Yes"}
    second = {"question": 1, "value": True, "quote": "mine since 2015"}
    fake_response(monkeypatch, generated({"replies": [first, second]}))
    assert client.interview_replies(transcript, questions) == {0: True, 1: True}
    for invalid in [first | {"value": False}, second | {"question": 2}, second | {"quote": "invented"}]:
        fake_response(monkeypatch, generated({"replies": [first, invalid]}))
        assert client.interview_replies(transcript, questions) == {}


@pytest.fixture
def groundwork():
    schemes = [
        SchemeMatch(id="crm", status="potentially_eligible", name="CRM", short_summary="", benefit_summary="",
                    missing_fields=["applicant_type"]),
        SchemeMatch(id="excluded", status="ineligible", name="Excluded", short_summary="", benefit_summary=""),
    ]
    return schemes, [GroundingChunk("crm::overview::01", "crm", "Overview", "Support for crop residue machinery.")]


def test_answer_gets_sql_status_and_only_uses_supplied_passage_ids(client, monkeypatch, groundwork):
    schemes, chunks = groundwork
    answer = "ਮਸ਼ੀਨ ਲਈ ਸਹਾਇਤਾ ਮਿਲ ਸਕਦੀ ਹੈ। ਆਪਣੀ ਅਰਜ਼ੀ ਦੀ ਸ਼੍ਰੇਣੀ ਦੱਸੋ।"
    calls = fake_response(monkeypatch, generated({"answer": answer, "citation_ids": [chunks[0].id]}))

    result = client.generate_answer("Crop residue subsidy", "pa", schemes, chunks)

    assert result.answer == answer
    assert result.citation_ids == [chunks[0].id]
    body = calls[0][1]
    assert body["generationConfig"]["temperature"] == 0.2
    payload = json.loads(body["contents"][0]["parts"][0]["text"])
    assert payload["response_language"] == "pa"
    assert payload["schemes"] == [{
        "id": "crm", "name": "CRM", "status": "potentially_eligible", "missing_fields": ["applicant_type"],
    }]
    assert [passage["id"] for passage in payload["passages"]] == [chunks[0].id]


def test_answer_rejects_an_invented_citation(client, monkeypatch, groundwork):
    schemes, chunks = groundwork
    fake_response(monkeypatch, generated({"answer": "An unsupported answer", "citation_ids": ["unknown"]}))
    with pytest.raises(GeminiError, match="outside the supplied evidence"):
        client.generate_answer("Crop residue subsidy", "en", schemes, chunks)


def test_no_evidence_uses_localized_fallback_without_a_gemini_call(client, monkeypatch, groundwork):
    calls = fake_response(monkeypatch, {})
    schemes, _ = groundwork

    result = client.generate_answer("Crop residue subsidy", "hi", schemes, [])

    assert "सत्यापित" in result.answer
    assert result.citation_ids == []
    assert not calls


def test_answer_disallows_ineligible_passages_before_calling_gemini(client, monkeypatch, groundwork):
    calls = fake_response(monkeypatch, {})
    schemes, _ = groundwork
    bound = [GroundingChunk("excluded::overview::01", "excluded", "Overview", "Restricted by eligibility.")]
    with pytest.raises(ValueError, match="eligible or potentially eligible"):
        client.generate_answer("Crop residue subsidy", "en", schemes, bound)
    assert not calls


def test_empty_citations_use_fallback_instead_of_generated_claims(client, monkeypatch, groundwork):
    schemes, chunks = groundwork
    fake_response(monkeypatch, generated({"answer": "An unsupported claim", "citation_ids": []}))
    result = client.generate_answer("Crop residue subsidy", "en", schemes, chunks)
    assert "verified information" in result.answer
    assert result.citation_ids == []
