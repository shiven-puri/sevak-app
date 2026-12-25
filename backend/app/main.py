from datetime import date
from typing import Literal

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from backend.app.config import Settings
from backend.app.db import DatabaseUnavailable, SchemeDatabase
from backend.app.models import DocumentItem, LanguageCode
from backend.app.providers.gemini import GeminiClient
from backend.app.providers.gemini_http import GeminiError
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


class SchemeList(BaseModel):
    schemes: list[SchemeSummary]


class SchemeChecklist(BaseModel):
    scheme_id: str
    scheme_name: str
    department: str | None
    apply_url: str | None
    verified_at: date
    documents: list[DocumentItem]


def error_response(status_code: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={
        "error": {"code": code, "message": message, "details": {}},
    })


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings if settings is not None else Settings()
    database = SchemeDatabase(settings.database_url)
    app = FastAPI(title="Punjab Kisan Sahayak")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()],
        allow_methods=["GET", "POST"],
    )

    @app.exception_handler(DatabaseUnavailable)
    async def database_error(_request: Request, _error: DatabaseUnavailable) -> JSONResponse:
        return error_response(503, "DB_UNAVAILABLE", "The scheme database is temporarily unavailable.")

    @app.exception_handler(GeminiError)
    async def gemini_error(_request: Request, _error: GeminiError) -> JSONResponse:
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
            return HealthStatus(status="unavailable", db_connected=False)
        return HealthStatus(status="ok", db_connected=True)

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
        return run_query(request, database, GeminiClient.from_settings(settings))

    return app


app = create_app()
