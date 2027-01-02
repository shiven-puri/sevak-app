from datetime import date
from unittest.mock import MagicMock

import psycopg
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from backend.app import db
from backend.app.config import Settings
from backend.app.main import create_app

API = "/api/v1"


@pytest.fixture
def api_client(monkeypatch):
    connection = MagicMock()
    cursor = connection.__enter__.return_value.cursor.return_value.__enter__.return_value
    cursor.fetchall.return_value = []
    monkeypatch.setattr(db, "connect_database", lambda _url: connection)
    settings = Settings(
        _env_file=None, database_url=SecretStr("fixture-connection"),
        cors_origins="http://localhost:5173, https://farm.example.test",
    )
    with TestClient(create_app(settings)) as client:
        yield client, cursor


def test_health_checks_readiness_even_with_no_rows(api_client):
    client, cursor = api_client
    response = client.get(f"{API}/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok", "db_connected": True,
        "stt_provider": "unavailable", "tts_provider": "unavailable",
    }
    assert "public.schemes" in cursor.execute.call_args.args[0]


def test_schemes_returns_localized_summary(api_client):
    client, cursor = api_client
    crm = {
        "id": "punjab-crm", "name": "ਪੰਜਾਬ ਪਰਾਲੀ ਪ੍ਰਬੰਧਨ",
        "short_summary": "ਪਰਾਲੀ ਸੰਭਾਲਣ ਲਈ ਸਹਾਇਤਾ", "benefit_summary": "ਮਸ਼ੀਨਾਂ ਲਈ ਸਹਾਇਤਾ",
        "apply_url": None, "applications_open": False,
    }
    cursor.fetchall.return_value = [crm]

    response = client.get(f"{API}/schemes", params={"lang": "pa"})

    assert response.status_code == 200
    assert response.json() == {"schemes": [crm]}
    query, params = cursor.execute.call_args.args
    assert "WHERE is_active" in query
    assert "extra_rules ->> 'applications_open'" in query
    assert params == ("pa", "pa", "pa")


def test_checklist_localizes_documents_from_row(api_client):
    client, cursor = api_client
    cursor.fetchall.return_value = [{
        "scheme_id": "pm-kisan", "scheme_name": "ਪੀਐੱਮ-ਕਿਸਾਨ", "department": None,
        "apply_url": "https://pmkisan.gov.in/", "verified_at": date(2026, 12, 25),
        "required_documents": [{
            "id": "aadhaar", "required": True,
            "label": {"en": "Aadhaar", "hi": "आधार", "pa": "ਆਧਾਰ ਕਾਰਡ"},
            "note": {"en": "Check e-KYC", "hi": "ई-केवाईसी देखें", "pa": "ਈ-ਕੇਵਾਈਸੀ ਵੇਖੋ"},
        }, {
            "id": "example", "required": False,
            "label": {"en": "Example", "hi": "उदाहरण", "pa": "ਉਦਾਹਰਨ"},
        }],
    }]

    response = client.get(f"{API}/schemes/pm-kisan/checklist", params={"lang": "pa"})

    assert response.status_code == 200
    assert response.json() == {
        "scheme_id": "pm-kisan", "scheme_name": "ਪੀਐੱਮ-ਕਿਸਾਨ", "department": None,
        "apply_url": "https://pmkisan.gov.in/", "verified_at": "2026-12-25",
        "documents": [
            {"id": "aadhaar", "required": True, "label": "ਆਧਾਰ ਕਾਰਡ", "note": "ਈ-ਕੇਵਾਈਸੀ ਵੇਖੋ"},
            {"id": "example", "required": False, "label": "ਉਦਾਹਰਨ", "note": None},
        ],
    }


def test_missing_or_inactive_checklist_returns_not_found(api_client):
    client, cursor = api_client
    response = client.get(f"{API}/schemes/bad-id/checklist")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "SCHEME_NOT_FOUND"
    query, params = cursor.execute.call_args.args
    assert "WHERE id = %s AND is_active" in query
    assert params == ("en", "bad-id")


def test_invalid_language_is_rejected_before_database_access(api_client):
    client, cursor = api_client
    response = client.get(f"{API}/schemes", params={"lang": "fr"})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "INVALID_INPUT"
    cursor.execute.assert_not_called()


def test_database_error_is_redacted_and_health_returns_unavailable(api_client):
    client, cursor = api_client
    cursor.execute.side_effect = psycopg.OperationalError("Private database detail")

    health = client.get(f"{API}/health")
    assert health.status_code == 503
    assert health.json()["db_connected"] is False
    listing = client.get(f"{API}/schemes")
    assert listing.status_code == 503
    assert listing.json()["error"]["code"] == "DB_UNAVAILABLE"
    assert "Private database detail" not in listing.text


def test_cors_only_allows_origins_from_settings(api_client):
    client, _ = api_client
    allowed = "https://farm.example.test"
    assert client.get(f"{API}/health", headers={"Origin": allowed}).headers["access-control-allow-origin"] == allowed
    denied = client.get(f"{API}/health", headers={"Origin": "https://other.example.test"})
    assert "access-control-allow-origin" not in denied.headers
