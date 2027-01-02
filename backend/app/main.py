from datetime import date
from typing import Annotated, Literal

from fastapi import FastAPI, File, Form, Request, Response, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from backend.app.config import Settings
from backend.app.db import DatabaseUnavailable, SchemeDatabase
from backend.app.models import DocumentItem, LanguageCode
from backend.app.providers.gemini import GeminiClient, InterviewGuidance, MachineHelp, MachineReply
from backend.app.providers.gemini_http import GeminiError
from backend.app.providers.sarvam import SarvamSpeech
from backend.app.providers.speech import AUDIO_EXTENSIONS, SpeechUnavailable, STTProvider, Transcript, TTSProvider
from backend.app.query import QueryRequest, QueryResponse, localized_documents, run_query


class HealthStatus(BaseModel):
    status: Literal["ok", "unavailable"]
    db_connected: bool
    stt_provider: str = "unavailable"
    tts_provider: str = "unavailable"


class SchemeSummary(BaseModel):
    id: str
    name: str
    short_summary: str
    benefit_summary: str
    apply_url: str | None
    applications_open: bool | None = None


class SchemeList(BaseModel):
    schemes: list[SchemeSummary]


class SchemeChecklist(BaseModel):
    scheme_id: str
    scheme_name: str
    department: str | None
    apply_url: str | None
    verified_at: date
    documents: list[DocumentItem]


class InterviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    transcript: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1500)]
    questions: list[Annotated[str, StringConstraints(min_length=1, max_length=600)]] = Field(min_length=1, max_length=20)


class DialogueTurn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    farmer: str = Field(min_length=1, max_length=3000)
    assistant: str = Field(min_length=1, max_length=12000)


class RecallRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    language: LanguageCode
    transcript: str = Field(min_length=1, max_length=1500)
    history: list[DialogueTurn] = Field(default_factory=list, max_length=512)

    @field_validator("history")
    @classmethod
    def bound_history(cls, history: list[DialogueTurn]) -> list[DialogueTurn]:
        if sum(len(turn.farmer) + len(turn.assistant) for turn in history) > 64000:
            raise ValueError("Conversation exceeds the guidance budget")
        return history


class MachineQuestion(RecallRequest):
    machine: str = Field(min_length=1, max_length=64)


class InterviewHelpRequest(RecallRequest):
    field: str = Field(min_length=1, max_length=60)
    question: str = Field(min_length=1, max_length=1500)
    options: list[Annotated[str, StringConstraints(min_length=1, max_length=160)]] = Field(max_length=20)
    explanation: str = Field(max_length=1000)


class TTSRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2500)]
    language: LanguageCode


def speech_fallback(code: str, fallback: str) -> JSONResponse:
    return JSONResponse(status_code=503, content={"code": code, "fallback": fallback}, headers={"Cache-Control": "no-store"})


def error_response(status_code: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={
        "error": {"code": code, "message": message, "details": {}},
    })


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings if settings is not None else Settings()
    database = SchemeDatabase(settings.database_url)
    speech = SarvamSpeech(settings.sarvam_api_key, settings.sarvam_timeout_seconds) if settings.sarvam_api_key else None
    stt_provider: STTProvider | None = speech
    tts_provider: TTSProvider | None = speech
    provider_names = {
        "stt_provider": stt_provider.name if stt_provider else "unavailable",
        "tts_provider": tts_provider.name if tts_provider else "unavailable",
    }
    app = FastAPI(title="Punjab Kisan Sahayak")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()],
        allow_methods=["GET", "POST"],
        expose_headers=["X-TTS-Provider"],
    )

    @app.exception_handler(DatabaseUnavailable)
    async def database_error(_request: Request, _error: DatabaseUnavailable) -> JSONResponse:
        return error_response(503, "DB_UNAVAILABLE", "The scheme database is temporarily unavailable.")

    @app.exception_handler(GeminiError)
    async def gemini_error(_request: Request, error: GeminiError) -> JSONResponse:
        if error.status_code == 429:
            return error_response(429, "RATE_LIMITED", "The language service has reached a request limit.")
        return error_response(503, "LLM_UNAVAILABLE", "The language service is temporarily unavailable.")

    @app.exception_handler(RequestValidationError)
    async def invalid_input(_request: Request, _error: RequestValidationError) -> JSONResponse:
        return error_response(422, "INVALID_INPUT", "The request contains an unsupported value.")

    @app.get("/api/v1/health", response_model=HealthStatus, responses={503: {"model": HealthStatus}})
    def health(response: Response) -> HealthStatus:
        try:
            database.check_ready()
        except DatabaseUnavailable:
            response.status_code = 503
            return HealthStatus(status="unavailable", db_connected=False, **provider_names)
        return HealthStatus(status="ok", db_connected=True, **provider_names)

    @app.get("/api/v1/schemes", response_model=SchemeList)
    def list_schemes(lang: LanguageCode = "en") -> SchemeList:
        return SchemeList(schemes=[SchemeSummary.model_validate(row) for row in database.list_schemes(lang)])

    @app.get("/api/v1/schemes/{scheme_id}/checklist", response_model=SchemeChecklist)
    def checklist(scheme_id: str, lang: LanguageCode = "en") -> SchemeChecklist | JSONResponse:
        row = database.get_checklist(scheme_id, lang)
        if row is None:
            return error_response(404, "SCHEME_NOT_FOUND", "The requested scheme was not found.")

        return SchemeChecklist(**row, documents=localized_documents(row["required_documents"], lang))

    @app.post("/api/v1/query", response_model=QueryResponse)
    def query(request: QueryRequest) -> QueryResponse:
        return run_query(request, database, settings)

    @app.post("/api/v1/pm-kisan/replies")
    def interview_replies(request: InterviewRequest) -> dict[int, bool]:
        return GeminiClient.from_settings(settings).interview_replies(request.transcript, request.questions)

    @app.post("/api/v1/interview/machine", response_model=MachineReply)
    def machine_question(request: MachineQuestion) -> MachineReply:
        return GeminiClient.from_settings(settings).machine_question(**request.model_dump())

    @app.post("/api/v1/interview/recall", response_model=InterviewGuidance)
    def interview_recall(request: RecallRequest) -> InterviewGuidance:
        return GeminiClient.from_settings(settings).interview_recall(**request.model_dump())

    @app.post("/api/v1/interview/help", response_model=MachineHelp | InterviewGuidance)
    def interview_help(request: InterviewHelpRequest) -> InterviewGuidance:
        return GeminiClient.from_settings(settings).interview_help(**request.model_dump())

    @app.post("/api/v1/stt", response_model=Transcript)
    async def stt(
        response: Response, audio: Annotated[UploadFile, File()],
        language_hint: Annotated[LanguageCode | None, Form()] = None,
    ) -> Transcript | JSONResponse:
        content_type = (audio.content_type or "").split(";", 1)[0].strip().lower()
        if content_type not in AUDIO_EXTENSIONS:
            return error_response(415, "INVALID_INPUT", "Upload a WebM, WAV, or MP4 audio file.")
        if audio.size is not None and audio.size > settings.max_audio_bytes:
            return error_response(413, "INVALID_INPUT", "The audio file exceeds the upload limit.")
        clip = await audio.read(settings.max_audio_bytes + 1)
        if not clip:
            return error_response(422, "INVALID_INPUT", "The audio file is empty.")
        if len(clip) > settings.max_audio_bytes:
            return error_response(413, "INVALID_INPUT", "The audio file exceeds the upload limit.")
        if stt_provider is None:
            return speech_fallback("STT_UNAVAILABLE", "browser_web_speech")
        try:
            result = await stt_provider.transcribe(clip, content_type, language_hint)
        except SpeechUnavailable:
            return speech_fallback("STT_UNAVAILABLE", "browser_web_speech")
        response.headers["Cache-Control"] = "no-store"
        return result

    @app.post("/api/v1/tts", response_class=Response,
              responses={200: {"content": {"audio/wav": {}}}, 503: {"content": {"application/json": {}}}})
    async def tts(request: TTSRequest) -> Response:
        if tts_provider is None:
            return speech_fallback("TTS_UNAVAILABLE", "browser_speech_synthesis")
        try:
            audio = await tts_provider.synthesize(request.text, request.language)
        except SpeechUnavailable:
            return speech_fallback("TTS_UNAVAILABLE", "browser_speech_synthesis")
        return Response(audio, media_type="audio/wav", headers={"X-TTS-Provider": tts_provider.name, "Cache-Control": "no-store"})

    return app


app = create_app()
