from typing import Protocol

from pydantic import BaseModel

from backend.app.models import LanguageCode

AUDIO_EXTENSIONS = {"audio/webm": "webm", "audio/wav": "wav", "audio/x-wav": "wav", "audio/mp4": "mp4"}


class SpeechUnavailable(RuntimeError):
    pass


class Transcript(BaseModel):
    transcript: str
    detected_language: LanguageCode
    provider: str


class STTProvider(Protocol):
    name: str

    async def transcribe(self, audio: bytes, content_type: str, language_hint: LanguageCode | None) -> Transcript: ...


class TTSProvider(Protocol):
    name: str

    async def synthesize(self, text: str, language: LanguageCode) -> bytes: ...
