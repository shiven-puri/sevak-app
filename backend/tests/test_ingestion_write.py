import io
import json
from hashlib import sha256
from unittest.mock import MagicMock
from urllib.error import HTTPError

import pytest

from backend.app.ingestion import chunk_markdown, load_scheme
from backend.app.ingestion_store import write_schemes
from backend.app.providers import gemini_embeddings
from backend.app.providers.gemini_embeddings import EmbeddingError, GeminiEmbeddings
from scripts.ingest import ROOT, main


def test_gemini_batches_document_vectors_with_dimensions_and_normalizes(monkeypatch):
    requests = []

    def fake_open(request, *, timeout):
        requests.append(request)
        batch = json.loads(request.data)["requests"]
        return io.BytesIO(json.dumps({"embeddings": [{"values": [3, 4]} for _ in batch]}).encode())

    monkeypatch.setattr(gemini_embeddings, "urlopen", fake_open)
    client = GeminiEmbeddings("gemini-embedding-001", 2, "fixture-credential")
    texts = [f"Document {i}" for i in range(65)]

    assert client.embed_documents(texts) == [[0.6, 0.8]] * 65
    batches = [json.loads(request.data)["requests"] for request in requests]
    assert [len(batch) for batch in batches] == [64, 1]
    assert batches[0][0] == {
        "model": "models/gemini-embedding-001",
        "content": {"parts": [{"text": "Document 0"}]},
        "taskType": "RETRIEVAL_DOCUMENT",
        "outputDimensionality": 2,
    }
    assert batches[1][0]["content"]["parts"] == [{"text": "Document 64"}]
    assert requests[0].full_url.endswith("/gemini-embedding-001:batchEmbedContents")
    assert requests[0].get_header("X-goog-api-key") == "fixture-credential"


@pytest.mark.parametrize("values", [[1], [0, 0], [True, 1], [float("nan"), 1]])
def test_gemini_rejects_malformed_vectors(monkeypatch, values):
    response = json.dumps({"embeddings": [{"values": values}]}).encode()
    monkeypatch.setattr(gemini_embeddings, "urlopen", lambda *a, **kw: io.BytesIO(response))
    with pytest.raises(EmbeddingError, match="invalid embedding response"):
        GeminiEmbeddings("test-model", 2, "fixture-credential").embed_documents(["summary"])


def test_gemini_error_hides_upstream_response(monkeypatch):
    def fake_open(request, **kwargs):
        raise HTTPError(request.full_url, 429, "quota", None, io.BytesIO(b"private response"))

    monkeypatch.setattr(gemini_embeddings, "urlopen", fake_open)
    with pytest.raises(EmbeddingError, match=r"^Gemini embedding request failed \(HTTP 429\)\.$"):
        GeminiEmbeddings("test-model", 2, "fixture-credential").embed_documents(["summary"])


@pytest.fixture
def db_case():
    seed = load_scheme(ROOT / "data/schemes/pm-kisan.yaml")
    chunk = chunk_markdown(seed, ROOT / "data/docs/pm-kisan.md")[0]
    connection = MagicMock()
    cursor = connection.cursor.return_value.__enter__.return_value
    cursor.rowcount = 0
    cursor.fetchall.return_value = []
    embedder = MagicMock(spec=GeminiEmbeddings)
    embedder.model = "test-model"
    embedder.dimensions = 768
    embedder.embed_documents.return_value = [[1] + [0] * 767]
    return seed, chunk, connection, cursor, embedder


@pytest.mark.parametrize(("stored_model", "force", "embeds"), [
    ("test-model", False, False),
    ("old-model", False, True),
    ("test-model", True, True),
])
def test_embedding_reuse_depends_on_model_and_force(db_case, stored_model, force, embeds):
    seed, chunk, connection, cursor, embedder = db_case
    cursor.fetchall.return_value = [{
        "id": chunk.id, "title": chunk.title, "content": chunk.content,
        "section": chunk.section, "source_ref": chunk.source_ref, "embedding": "[1]",
        "metadata": {
            "content_sha256": sha256(chunk.content.encode()).hexdigest(),
            "embedding_model": stored_model,
            "embedding_dimensions": 768,
            "embedding_task": "RETRIEVAL_DOCUMENT",
        },
    }]

    stats = write_schemes(connection, [(seed, [chunk])], embedder, force=force)

    if embeds:
        embedder.embed_documents.assert_called_once_with([chunk.content])
        assert (stats.embeddings_created, stats.chunks_updated, stats.chunks_skipped) == (1, 1, 0)
    else:
        embedder.embed_documents.assert_not_called()
        assert (stats.embeddings_created, stats.chunks_updated, stats.chunks_skipped) == (0, 0, 1)
    assert cursor.execute.call_args.args[1] == (seed.id, [chunk.id])


def test_provider_failure_exits_the_transaction_before_any_write(db_case):
    seed, chunk, connection, cursor, embedder = db_case
    embedder.embed_documents.side_effect = EmbeddingError("Fixture failure")
    with pytest.raises(EmbeddingError, match="Fixture failure"):
        write_schemes(connection, [(seed, [chunk])], embedder)

    exit_args = connection.transaction.return_value.__exit__.call_args.args
    assert exit_args[0] is EmbeddingError
    assert all("INSERT" not in str(call.args[0]) for call in cursor.execute.call_args_list)


def test_write_mode_needs_local_credentials(monkeypatch, capsys):
    from scripts import ingest

    settings_type = ingest.Settings
    monkeypatch.setattr(ingest, "Settings", lambda: settings_type(_env_file=None))
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    assert main(["--scheme", "pm-kisan"]) == 1
    assert "Set DATABASE_URL and GEMINI_API_KEY" in capsys.readouterr().err
