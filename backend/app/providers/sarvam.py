import asyncio
from base64 import b64decode
from binascii import Error as Base64Error
from dataclasses import dataclass, field
from typing import cast

from httpx import AsyncClient, HTTPError
from pydantic import SecretStr

from backend.app.models import LanguageCode
from backend.app.providers.speech import AUDIO_EXTENSIONS, SpeechUnavailable, Transcript

API_URL = "https://api.sarvam.ai"
LOCALES = {"en": "en-IN", "hi": "hi-IN", "pa": "pa-IN"}
VOICES = {"en": "ishita", "hi": "priya", "pa": "roopa"}


@dataclass(frozen=True)
class SarvamSpeech:
    name = "sarvam"

    credential: SecretStr = field(repr=False)
    timeout_seconds: float = 8

    async def transcribe(self, audio: bytes, content_type: str, language_hint: LanguageCode | None) -> Transcript:
        response = await self._post(
            "/speech-to-text",
            data={"model": "saaras:v4", "mode": "transcribe", "language_code": LOCALES[language_hint] if language_hint else "unknown"},
            files={"file": (f"recording.{AUDIO_EXTENSIONS[content_type]}", audio, content_type)},
        )
        transcript = response.get("transcript")
        locale = response.get("language_code")
        language = locale.lower().split("-", 1)[0] if isinstance(locale, str) else None
        if not isinstance(transcript, str) or not transcript.strip() or language not in LOCALES:
            raise SpeechUnavailable
        return Transcript(transcript=transcript.strip(), detected_language=cast(LanguageCode, language), provider=self.name)

    async def synthesize(self, text: str, language: LanguageCode) -> bytes:
        response = await self._post("/text-to-speech", json={
            "text": text, "language_code": LOCALES[language], "model": "bulbul:v3",
            "speaker": VOICES[language], "output_audio_codec": "wav",
        })
        audios = response.get("audios")
        if not isinstance(audios, list) or len(audios) != 1 or not isinstance(audios[0], str):
            raise SpeechUnavailable
        try:
            audio = b64decode(audios[0], validate=True)
        except (Base64Error, ValueError):
            raise SpeechUnavailable from None
        if audio[:4] != b"RIFF" or audio[8:12] != b"WAVE":
            raise SpeechUnavailable
        return audio

    async def _post(self, path: str, **kwargs) -> dict:
        try:
            async with asyncio.timeout(self.timeout_seconds), AsyncClient(timeout=self.timeout_seconds) as client:
                response = await client.post(
                    f"{API_URL}{path}", headers={"api-subscription-key": self.credential.get_secret_value()}, **kwargs,
                )
                response.raise_for_status()
                result = response.json()
        except (TimeoutError, HTTPError, ValueError):
            raise SpeechUnavailable from None
        if not isinstance(result, dict):
            raise SpeechUnavailable
        return result
