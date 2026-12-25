import io
import json
import wave
from base64 import b64encode

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from backend.app.config import Settings
from backend.app.main import create_app
from backend.app.providers import sarvam

STT = "/api/v1/stt"
TTS = "/api/v1/tts"
PUNJABI = "ਮੇਰੇ ਕੋਲ ਤਿੰਨ ਏਕੜ ਜ਼ਮੀਨ ਹੈ।"


def make_client(*, configured=True, max_audio_bytes=1024):
    return TestClient(create_app(Settings(
        _env_file=None, database_url=None, max_audio_bytes=max_audio_bytes,
        sarvam_api_key=SecretStr("fixture-credential") if configured else None,
    )))


def fake_sarvam(monkeypatch, handler):
    transport = httpx.MockTransport(handler)
    monkeypatch.setattr(sarvam, "AsyncClient", lambda **kwargs: httpx.AsyncClient(transport=transport, **kwargs))


def test_missing_key_returns_browser_fallbacks():
    with make_client(configured=False) as client:
        stt = client.post(STT, files={"audio": ("clip.webm", b"fixture", "audio/webm")})
        tts = client.post(TTS, json={"text": PUNJABI, "language": "pa"})

    assert stt.status_code == tts.status_code == 503
    assert stt.json() == {"code": "STT_UNAVAILABLE", "fallback": "browser_web_speech"}
    assert tts.json() == {"code": "TTS_UNAVAILABLE", "fallback": "browser_speech_synthesis"}


def test_stt_submits_audio_and_returns_detected_punjabi(monkeypatch):
    def respond(request):
        assert request.url == "https://api.sarvam.ai/speech-to-text"
        assert request.headers["api-subscription-key"] == "fixture-credential"
        assert b'name="file"; filename="recording.webm"' in request.content
        assert b"saaras:v4" in request.content
        assert b"pa-IN" in request.content
        return httpx.Response(200, json={"transcript": PUNJABI, "language_code": "pa-IN"})

    fake_sarvam(monkeypatch, respond)
    with make_client() as client:
        result = client.post(STT, data={"language_hint": "pa"}, files={
            "audio": ("clip.webm", b"fixture", "audio/webm;codecs=opus"),
        })

    assert result.status_code == 200
    assert result.json() == {"transcript": PUNJABI, "detected_language": "pa", "provider": "sarvam"}


def test_tts_returns_decoded_wav_and_exposes_the_provider_header(monkeypatch):
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as wav:
        wav.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
        wav.writeframes(b"\x00\x00")
    audio = buffer.getvalue()

    def respond(request):
        assert request.url == "https://api.sarvam.ai/text-to-speech"
        assert json.loads(request.content) == {
            "text": PUNJABI, "language_code": "pa-IN", "model": "bulbul:v3",
            "speaker": "roopa", "output_audio_codec": "wav",
        }
        return httpx.Response(200, json={"audios": [b64encode(audio).decode()]})

    fake_sarvam(monkeypatch, respond)
    with make_client() as client:
        result = client.post(TTS, json={"text": PUNJABI, "language": "pa"}, headers={"Origin": "http://localhost:5173"})

    assert result.status_code == 200
    assert result.content == audio
    assert result.headers["content-type"] == "audio/wav"
    assert result.headers["x-tts-provider"] == "sarvam"
    assert result.headers["access-control-expose-headers"] == "X-TTS-Provider"
    assert result.headers["cache-control"] == "no-store"


@pytest.mark.parametrize("failure", [402, 403, 429, 503, "timeout", "malformed"])
def test_provider_failure_returns_fallback_without_upstream_details(monkeypatch, failure):
    def respond(request):
        if failure == "timeout":
            raise httpx.ReadTimeout("Private transport detail", request=request)
        if failure == "malformed":
            return httpx.Response(200, json={"audios": ["not valid base64"]})
        return httpx.Response(failure, text="Private upstream detail")

    fake_sarvam(monkeypatch, respond)
    with make_client() as client:
        result = client.post(TTS, json={"text": PUNJABI, "language": "pa"})

    assert result.status_code == 503
    assert result.json() == {"code": "TTS_UNAVAILABLE", "fallback": "browser_speech_synthesis"}


def test_invalid_uploads_and_text_are_rejected_before_sarvam(monkeypatch):
    def unexpected(_request):
        pytest.fail("Invalid input must not reach Sarvam")

    fake_sarvam(monkeypatch, unexpected)
    with make_client(max_audio_bytes=8) as client:
        oversized = client.post(STT, files={"audio": ("clip.wav", b"x" * 9, "audio/wav")})
        empty = client.post(STT, files={"audio": ("clip.wav", b"", "audio/wav")})
        bad_type = client.post(STT, files={"audio": ("data.txt", b"fixture", "text/plain")})
        bad_lang = client.post(TTS, json={"text": "Example", "language": "fr"})
        long_text = client.post(TTS, json={"text": "a" * 2501, "language": "en"})

    assert [result.status_code for result in (oversized, empty, bad_type, bad_lang, long_text)] == [413, 422, 415, 422, 422]
