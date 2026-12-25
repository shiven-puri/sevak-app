import psycopg
from psycopg.conninfo import conninfo_to_dict
from psycopg.rows import dict_row
from pydantic import SecretStr

from backend.app.models import LanguageCode


class DatabaseUnavailable(RuntimeError):
    pass


def connect_database(database_url: SecretStr) -> psycopg.Connection:
    options = conninfo_to_dict(database_url.get_secret_value())
    options.setdefault("sslmode", "require")
    options.setdefault("connect_timeout", "10")
    return psycopg.connect(**options, autocommit=True)


class SchemeDatabase:
    def __init__(self, database_url: SecretStr | None):
        self._database_url = database_url

    def _read(self, query: str, params: tuple[str, ...] = ()) -> list[dict]:
        if self._database_url is None:
            raise DatabaseUnavailable
        try:
            with connect_database(self._database_url) as connection, connection.cursor(row_factory=dict_row) as cursor:
                cursor.execute(query, params)
                return cursor.fetchall()
        except psycopg.Error:
            raise DatabaseUnavailable from None

    def check_ready(self) -> None:
        # The relation must be readable even when there are no scheme rows yet.
        self._read("SELECT 1 FROM public.schemes LIMIT 0")

    def list_schemes(self, lang: LanguageCode) -> list[dict]:
        return self._read("""
            SELECT id, name ->> %s::text AS name,
                   short_summary ->> %s::text AS short_summary,
                   benefit_summary ->> %s::text AS benefit_summary, apply_url
            FROM public.schemes
            WHERE is_active
            ORDER BY id
        """, (lang, lang, lang))

    def get_checklist(self, scheme_id: str, lang: LanguageCode) -> dict | None:
        rows = self._read("""
            SELECT id AS scheme_id, name ->> %s::text AS scheme_name,
                   department, apply_url, verified_at, required_documents
            FROM public.schemes
            WHERE id = %s AND is_active
        """, (lang, scheme_id))
        return rows[0] if rows else None
