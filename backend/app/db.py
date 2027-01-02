import json
from contextlib import nullcontext
from decimal import Decimal
from typing import Any

import psycopg
from psycopg.conninfo import conninfo_to_dict
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from pydantic import SecretStr

from backend.app.crm import LIMITS
from backend.app.models import FarmerProfile, LanguageCode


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

    def _read(
        self, query: str, params: tuple[Any, ...] | dict[str, Any] = (), *, use_vector: bool = False,
    ) -> list[dict]:
        if self._database_url is None:
            raise DatabaseUnavailable
        try:
            with connect_database(self._database_url) as connection:
                with connection.transaction() if use_vector else nullcontext():
                    with connection.cursor(row_factory=dict_row) as cursor:
                        if use_vector:
                            cursor.execute("SET LOCAL search_path = public, extensions")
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
                   benefit_summary ->> %s::text AS benefit_summary, apply_url,
                   (extra_rules ->> 'applications_open')::boolean AS applications_open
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

    def eligibility_rows(self, profile: FarmerProfile, *, crm_machine: str | None = None) -> list[dict]:
        facts = profile.model_dump()
        facts.update(machine=crm_machine, limits=Jsonb(LIMITS if crm_machine else {}))
        if profile.land_acres is not None:
            facts["land_acres"] = Decimal(str(profile.land_acres))
        # Return the SQL decision alongside each active row so failures are counted
        # without including them in the retrieval candidates.
        return self._read("""
            WITH candidates AS (
                SELECT id FROM public.schemes
                WHERE is_active
                  AND (extra_rules->>'applications_open')::boolean IS NOT FALSE
                  AND (eligible_states IS NULL OR %(state)s::text IS NULL
                       OR %(state)s::text = ANY(eligible_states))
                  AND (min_land_acres IS NULL OR %(land_acres)s::numeric IS NULL
                       OR %(land_acres)s::numeric >= min_land_acres)
                  AND (max_land_acres IS NULL OR %(land_acres)s::numeric IS NULL
                       OR %(land_acres)s::numeric <= max_land_acres)
                  AND (eligible_crops IS NULL OR %(crops)s::text[] IS NULL
                       OR cardinality(%(crops)s::text[]) = 0 OR eligible_crops && %(crops)s::text[])
                  AND (requires_land_ownership IS NOT TRUE OR %(owns_land)s::boolean IS NULL
                       OR %(owns_land)s::boolean IS TRUE)
                  AND (excludes_income_tax_payers IS NOT TRUE OR %(is_income_tax_payer)s::boolean IS NULL
                       OR %(is_income_tax_payer)s::boolean IS FALSE)
                  AND (excludes_govt_employees IS NOT TRUE OR %(is_govt_employee)s::boolean IS NULL
                       OR %(is_govt_employee)s::boolean IS FALSE)
                  AND (extra_rules->>'pm_kisan_family_land' IS NULL OR %(pm_kisan_family_land)s::boolean IS NULL
                       OR (extra_rules->>'pm_kisan_family_land')::boolean = %(pm_kisan_family_land)s::boolean)
                  AND (extra_rules->>'pm_kisan_land_history' IS NULL OR %(pm_kisan_land_history)s::boolean IS NULL
                       OR (extra_rules->>'pm_kisan_land_history')::boolean = %(pm_kisan_land_history)s::boolean)
                  AND (extra_rules->>'pm_kisan_no_exclusions' IS NULL OR %(pm_kisan_no_exclusions)s::boolean IS NULL
                       OR (extra_rules->>'pm_kisan_no_exclusions')::boolean = %(pm_kisan_no_exclusions)s::boolean)
            )
              SELECT schemes.*, candidates.id IS NOT NULL AS passes_sql,
                     -- A closed round can explain its scope without passing the application filter.
                     CASE WHEN schemes.id = 'punjab-crm' THEN
                       CASE
                         WHEN NOT (%(state)s::text = ANY(eligible_states)) THEN 'outside_state'
                         WHEN NOT ((extra_rules->'applicant_types') ? %(applicant_type)s::text) THEN 'group'
                         WHEN %(state)s::text IS NULL THEN 'state'
                         WHEN %(applicant_type)s::text IS NULL THEN 'applicant_type'
                         WHEN %(state)s::text = ANY(eligible_states)
                           AND (extra_rules->'applicant_types') ? %(applicant_type)s::text THEN 'basic_match'
                       END
                     END AS crm_scope,
                     (SELECT cap::int FROM jsonb_each_text(%(limits)s::jsonb) AS catalogue(code, cap)
                      WHERE schemes.id = 'punjab-crm' AND code = %(machine)s::text
                        AND extra_rules->>'applications_open' = 'false'
                        AND %(state)s::text = ANY(eligible_states)
                        AND %(applicant_type)s::text = 'individual'
                        AND (extra_rules->'applicant_types') ? %(applicant_type)s::text
                     ) AS crm_limit
            FROM public.schemes AS schemes LEFT JOIN candidates USING (id)
            WHERE schemes.is_active
            ORDER BY schemes.id
        """, facts)

    def search_chunks(self, scheme_ids: list[str], embedding: list[float], model: str) -> list[dict]:
        if not scheme_ids:
            return []
        vector = json.dumps(embedding)
        return self._read("""
            SELECT chunks.id, chunks.scheme_id, chunks.section, chunks.title, chunks.content,
                   1 - (chunks.embedding <=> %(vector)s::vector(768)) AS similarity
            FROM public.scheme_chunks AS chunks
            JOIN public.schemes AS schemes ON schemes.id = chunks.scheme_id
            WHERE schemes.is_active AND chunks.scheme_id = ANY(%(scheme_ids)s::text[])
              AND (schemes.extra_rules->>'applications_open')::boolean IS NOT FALSE
              AND chunks.metadata ->> 'embedding_model' = %(model)s::text
            ORDER BY chunks.embedding <=> %(vector)s::vector(768)
            LIMIT 6
        """, {"scheme_ids": scheme_ids, "vector": vector, "model": model.removeprefix("models/")}, use_vector=True)
