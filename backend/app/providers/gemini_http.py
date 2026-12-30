import json
from time import sleep
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

API_URL = "https://generativelanguage.googleapis.com/v1beta/models"


class GeminiError(RuntimeError):
    def __init__(self, message: str, *, status_code: int | None = None, reason: str = "invalid_response"):
        super().__init__(message)
        self.status_code = status_code
        self.reason = "http" if status_code is not None else reason


def post_json(model: str, operation: str, payload: dict, credential: str, *, purpose: str) -> dict:
    model_id = quote(model.removeprefix("models/"), safe="")
    request = Request(
        f"{API_URL}/{model_id}:{operation}",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    request.add_unredirected_header("x-goog-api-key", credential)
    for attempt in range(2):
        try:
            with urlopen(request, timeout=30) as response:
                result = json.load(response)
            if not isinstance(result, dict):
                raise ValueError("Expected a response object")
            return result
        except HTTPError as error:
            error.close()
            if attempt or error.code not in (500, 502, 503, 504):
                raise GeminiError(
                    f"Gemini {purpose} request failed (HTTP {error.code}).", status_code=error.code,
                ) from None
        except (URLError, TimeoutError):
            if attempt:
                raise GeminiError(f"Could not reach the Gemini {purpose} API.", reason="connection") from None
        except ValueError:
            raise GeminiError(f"Gemini returned an invalid {purpose} response.") from None
        sleep(1)
