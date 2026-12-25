from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from backend.app import main
from backend.app.config import Settings
from backend.app.db import SchemeDatabase
from backend.app.ingestion import load_scheme
from backend.app.models import FarmerProfile
from backend.app.providers.gemini import FactExtraction, GeminiClient, GroundedAnswer
from backend.app.providers.gemini_http import GeminiError
from scripts.ingest import ROOT

URL = "/api/v1/query"


def scheme(scheme_id, *, passes_sql=True, **rules):
    seed = load_scheme(ROOT / "data/schemes/pm-kisan.yaml")
    return seed.model_dump(mode="json") | {"id": scheme_id, "is_active": True, "passes_sql": passes_sql} | rules


def extract(**facts):
    return FactExtraction(
        extracted_facts=FarmerProfile(**facts), detected_language="pa",
        normalized_query_en="Find a farming scheme", intent="find scheme",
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
    assert [match["id"] for match in result["potentially_eligible_schemes"]] == ["potential"]
    assert result["eligible_schemes"][0]["required_documents"][0]["label"] == "ਆਧਾਰ ਕਾਰਡ"
    assert result["missing_facts"] == [{
        "field": "owns_land", "type": "boolean", "prompt": "ਕੀ ਜ਼ਮੀਨ ਤੁਹਾਡੀ ਆਪਣੀ ਹੈ?",
        "options": [{"value": False, "label": "ਨਹੀਂ"}, {"value": True, "label": "ਹਾਂ"}],
        "scheme_ids": ["potential"],
    }]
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


def test_confirmed_fact_promotes_a_potential_match(query_client):
    client, database, gemini = query_client
    database.eligibility_rows.return_value = [scheme("land-scheme", requires_land_ownership=True)]
    first = client.post(URL, json={"query": "Find a scheme"}).json()
    assert first["potentially_eligible_schemes"][0]["id"] == "land-scheme"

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
