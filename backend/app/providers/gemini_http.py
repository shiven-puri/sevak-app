import json
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

API_URL = "https://generativelanguage.googleapis.com/v1beta/models"


class GeminiError(RuntimeError):
    pass


def post_json(model: str, operation: str, payload: dict, credential: str, *, purpose: str) -> dict:
    model_id = quote(model.removeprefix("models/"), safe="")
    request = Request(
        f"{API_URL}/{model_id}:{operation}",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    request.add_unredirected_header("x-goog-api-key", credential)
    try:
        with urlopen(request, timeout=30) as response:
            result = json.load(response)
        if not isinstance(result, dict):
            raise ValueError("Expected a response object")
        return result
    except HTTPError as error:
        raise GeminiError(f"Gemini {purpose} request failed (HTTP {error.code}).") from None
    except (URLError, TimeoutError):
        raise GeminiError(f"Could not reach the Gemini {purpose} API.") from None
    except ValueError:
        raise GeminiError(f"Gemini returned an invalid {purpose} response.") from None
