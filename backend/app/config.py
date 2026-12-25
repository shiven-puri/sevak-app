from pathlib import Path

from pydantic import PositiveFloat, PositiveInt, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[2] / ".env",
        env_file_encoding="utf-8",
        env_ignore_empty=True,
        extra="ignore",
    )

    database_url: SecretStr | None = None
    gemini_api_key: SecretStr | None = None
    gemini_model: str = "gemini-2.5-flash"
    gemini_embedding_model: str = "gemini-embedding-001"
    embedding_dim: PositiveInt = 768
    sarvam_api_key: SecretStr | None = None
    sarvam_timeout_seconds: PositiveFloat = 8
    bhashini_api_key: SecretStr | None = None
    bhashini_user_id: str | None = None
    cors_origins: str = "http://localhost:5173"
    max_audio_bytes: PositiveInt = 10_485_760
