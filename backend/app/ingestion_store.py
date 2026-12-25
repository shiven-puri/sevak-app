import json
from dataclasses import dataclass
from hashlib import sha256

from psycopg import Connection, Cursor, sql
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from backend.app.ingestion import SchemeChunk, SchemeSeed
from backend.app.providers.gemini_embeddings import DOCUMENT_TASK, GeminiEmbeddings


@dataclass
class IngestionStats:
    schemes_written: int = 0
    chunks_created: int = 0
    chunks_updated: int = 0
    chunks_skipped: int = 0
    chunks_removed: int = 0
    embeddings_created: int = 0


def _upsert_scheme(cursor: Cursor, seed: SchemeSeed) -> int:
    row = seed.model_dump(mode="json")
    for column in ("name", "short_summary", "benefit_summary", "extra_rules", "required_documents"):
        row[column] = Jsonb(row[column])
    fields = [sql.Identifier(key) for key in row]
    mutable = [sql.Identifier(key) for key in row if key != "id"]
    join = sql.SQL(", ").join
    cursor.execute(
        sql.SQL("""
            INSERT INTO public.schemes AS stored ({columns}) VALUES ({values})
            ON CONFLICT (id) DO UPDATE SET {assignments}, updated_at = NOW()
            WHERE ({stored}) IS DISTINCT FROM ({incoming})
        """).format(
            columns=join(fields),
            values=join(sql.Placeholder() for _ in fields),
            assignments=join(sql.SQL("{} = EXCLUDED.{}").format(key, key) for key in mutable),
            stored=join(sql.SQL("stored.{}").format(key) for key in mutable),
            incoming=join(sql.SQL("EXCLUDED.{}").format(key) for key in mutable),
        ),
        tuple(row.values()),
    )
    return cursor.rowcount


def write_schemes(
    connection: Connection,
    prepared: list[tuple[SchemeSeed, list[SchemeChunk]]],
    embedder: GeminiEmbeddings,
    *,
    force: bool = False,
) -> IngestionStats:
    """Write only selected schemes and replace their chunks atomically."""
    stats = IngestionStats()
    scheme_ids = [seed.id for seed, _ in prepared]
    with connection.transaction(), connection.cursor(row_factory=dict_row) as cursor:
        cursor.execute("SET LOCAL search_path = public, extensions")
        cursor.execute("SET LOCAL lock_timeout = '10s'")
        # Serialize ingestion runs so the cache read and stale-row deletion see consistent data.
        cursor.execute("SELECT pg_advisory_xact_lock(hashtext('pks.scheme_ingestion'))")
        cursor.execute("""
            SELECT id, section, title, content, source_ref, metadata, embedding::text AS embedding
            FROM public.scheme_chunks WHERE scheme_id = ANY(%s::text[])
        """, (scheme_ids,))
        existing = {row["id"]: row for row in cursor.fetchall()}

        pending = []
        writes = []
        for _, chunks in prepared:
            for chunk in chunks:
                old = existing.get(chunk.id)
                saved_metadata = old["metadata"] if old and isinstance(old["metadata"], dict) else {}
                metadata = {
                    "content_sha256": sha256(chunk.content.encode("utf-8")).hexdigest(),
                    "embedding_model": embedder.model.removeprefix("models/"),
                    "embedding_dimensions": embedder.dimensions,
                    "embedding_task": DOCUMENT_TASK,
                }
                cache_hit = old is not None and not force and old["content"] == chunk.content and all(
                    saved_metadata.get(key) == value for key, value in metadata.items()
                )
                if cache_hit and all(old[key] == getattr(chunk, key) for key in ("section", "title", "source_ref")):
                    stats.chunks_skipped += 1
                    continue
                if not cache_hit:
                    pending.append(chunk)
                writes.append((chunk, saved_metadata | metadata, old["embedding"] if cache_hit else None))

        vectors = embedder.embed_documents([chunk.content for chunk in pending]) if pending else []
        embeddings = {chunk.id: json.dumps(vector) for chunk, vector in zip(pending, vectors, strict=True)}
        stats.embeddings_created = len(embeddings)

        for seed, _ in prepared:
            stats.schemes_written += _upsert_scheme(cursor, seed)
        for chunk, metadata, cached in writes:
            cursor.execute("""
                INSERT INTO public.scheme_chunks (id, scheme_id, section, title, content, source_ref, metadata, embedding)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s::vector)
                ON CONFLICT (id) DO UPDATE SET section = EXCLUDED.section, title = EXCLUDED.title,
                    content = EXCLUDED.content, source_ref = EXCLUDED.source_ref,
                    metadata = EXCLUDED.metadata, embedding = EXCLUDED.embedding
            """, (
                chunk.id, chunk.scheme_id, chunk.section, chunk.title, chunk.content,
                chunk.source_ref, Jsonb(metadata), cached if cached is not None else embeddings[chunk.id],
            ))
            if chunk.id in existing:
                stats.chunks_updated += 1
            else:
                stats.chunks_created += 1
        for seed, chunks in prepared:
            cursor.execute("""
                DELETE FROM public.scheme_chunks WHERE scheme_id = %s AND NOT (id = ANY(%s::text[]))
            """, (seed.id, [chunk.id for chunk in chunks]))
            stats.chunks_removed += cursor.rowcount

    return stats
