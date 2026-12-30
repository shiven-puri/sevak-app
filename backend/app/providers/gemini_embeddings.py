from dataclasses import dataclass, field
from math import hypot, isfinite

from backend.app.providers.gemini_http import GeminiError, post_json

BATCH_SIZE = 64
DOCUMENT_TASK = "RETRIEVAL_DOCUMENT"
QUERY_TASK = "RETRIEVAL_QUERY"


class EmbeddingError(GeminiError):
    pass


@dataclass(frozen=True)
class GeminiEmbeddings:
    model: str
    dimensions: int
    credential: str = field(repr=False)

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        vectors = []
        for start in range(0, len(texts), BATCH_SIZE):
            vectors.extend(self._embed_batch(texts[start:start + BATCH_SIZE]))
        return vectors

    def _embed_batch(self, texts: list[str]) -> list[list[float]]:
        requests = [self._embedding_request(text, DOCUMENT_TASK) for text in texts]
        try:
            embeddings = self._post("batchEmbedContents", {"requests": requests})["embeddings"]
            if not isinstance(embeddings, list) or len(embeddings) != len(texts):
                raise ValueError("Unexpected number of embeddings")
            return [self._normalize(item["values"]) for item in embeddings]
        except (KeyError, OverflowError, TypeError, ValueError):
            raise EmbeddingError("Gemini returned an invalid embedding response.") from None

    def embed_query(self, normalized_query_en: str) -> list[float]:
        try:
            result = self._post("embedContent", self._embedding_request(normalized_query_en, QUERY_TASK))
            return self._normalize(result["embedding"]["values"])
        except (KeyError, OverflowError, TypeError, ValueError):
            raise EmbeddingError("Gemini returned an invalid embedding response.") from None

    def _embedding_request(self, text: str, task: str) -> dict:
        return {
            "model": f"models/{self.model.removeprefix('models/')}",
            "content": {"parts": [{"text": text}]},
            "taskType": task,
            "outputDimensionality": self.dimensions,
        }

    def _post(self, operation: str, payload: dict) -> dict:
        try:
            return post_json(self.model, operation, payload, self.credential, purpose="embedding")
        except GeminiError as error:
            raise EmbeddingError(str(error), status_code=error.status_code, reason=error.reason) from None

    def _normalize(self, values: list[float]) -> list[float]:
        if not isinstance(values, list) or len(values) != self.dimensions or any(
            type(value) not in (float, int) or not isfinite(value) for value in values
        ):
            raise ValueError("Expected a finite vector of the configured dimension")
        magnitude = hypot(*values)
        if not magnitude or not isfinite(magnitude):
            raise ValueError("Expected a finite, nonzero vector magnitude")
        return [value / magnitude for value in values]
