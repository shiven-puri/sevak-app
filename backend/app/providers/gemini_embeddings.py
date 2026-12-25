import json
from dataclasses import dataclass, field
from math import hypot, isfinite
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

API_URL = "https://generativelanguage.googleapis.com/v1beta/models"
BATCH_SIZE = 64
DOCUMENT_TASK = "RETRIEVAL_DOCUMENT"


class EmbeddingError(RuntimeError):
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
        model = self.model.removeprefix("models/")
        requests = [
            {
                "model": f"models/{model}",
                "content": {"parts": [{"text": text}]},
                "taskType": DOCUMENT_TASK,
                "outputDimensionality": self.dimensions,
            }
            for text in texts
        ]
        request = Request(
            f"{API_URL}/{quote(model, safe='')}:batchEmbedContents",
            data=json.dumps({"requests": requests}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        request.add_unredirected_header("x-goog-api-key", self.credential)
        try:
            with urlopen(request, timeout=30) as response:
                embeddings = json.load(response)["embeddings"]
            if not isinstance(embeddings, list) or len(embeddings) != len(texts):
                raise ValueError("Unexpected number of embeddings")
            return [self._normalize(item["values"]) for item in embeddings]
        except HTTPError as error:
            raise EmbeddingError(f"Gemini embedding request failed (HTTP {error.code}).") from None
        except (URLError, TimeoutError):
            raise EmbeddingError("Could not reach the Gemini embedding API.") from None
        except (KeyError, OverflowError, TypeError, ValueError):
            raise EmbeddingError("Gemini returned an invalid embedding response.") from None

    def _normalize(self, values: list[float]) -> list[float]:
        if not isinstance(values, list) or len(values) != self.dimensions or any(
            type(value) not in (float, int) or not isfinite(value) for value in values
        ):
            raise ValueError("Expected a finite vector of the configured dimension")
        magnitude = hypot(*values)
        if not magnitude or not isfinite(magnitude):
            raise ValueError("Expected a finite, nonzero vector magnitude")
        return [value / magnitude for value in values]
