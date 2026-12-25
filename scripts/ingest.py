import argparse
import sys
from pathlib import Path

import psycopg
from psycopg.conninfo import conninfo_to_dict
from pydantic import ValidationError

ROOT = Path(__file__).resolve().parents[1]
if __package__ in (None, ""):
    sys.path.insert(0, str(ROOT))

from backend.app.config import Settings
from backend.app.ingestion import SchemeChunk, SchemeSeed, chunk_markdown, load_scheme
from backend.app.ingestion_store import write_schemes
from backend.app.providers.gemini_embeddings import EmbeddingError, GeminiEmbeddings

SCHEMA_EMBEDDING_DIM = 768


def _write(prepared: list[tuple[SchemeSeed, list[SchemeChunk]]], *, force: bool) -> int:
    try:
        settings = Settings()
    except ValidationError:
        print("Invalid ingestion settings. Check the local environment configuration.", file=sys.stderr)
        return 1
    if settings.database_url is None or settings.gemini_api_key is None:
        print("Set DATABASE_URL and GEMINI_API_KEY in your local .env, or use --dry-run.", file=sys.stderr)
        return 1
    if settings.embedding_dim != SCHEMA_EMBEDDING_DIM:
        print(f"EMBEDDING_DIM must be {SCHEMA_EMBEDDING_DIM} for the current schema.", file=sys.stderr)
        return 1

    embedder = GeminiEmbeddings(
        model=settings.gemini_embedding_model,
        dimensions=settings.embedding_dim,
        credential=settings.gemini_api_key.get_secret_value(),
    )
    try:
        options = conninfo_to_dict(settings.database_url.get_secret_value())
        options.setdefault("sslmode", "require")
        options.setdefault("connect_timeout", "10")
        with psycopg.connect(**options, autocommit=True) as connection:
            stats = write_schemes(connection, prepared, embedder, force=force)
    except EmbeddingError as error:
        print(error, file=sys.stderr)
        return 1
    except psycopg.Error as error:
        state = f" ({error.sqlstate})" if error.sqlstate else ""
        print(f"Database ingestion failed{state}. Check DATABASE_URL and the schema migration.", file=sys.stderr)
        return 1

    print(
        f"Schemes written: {stats.schemes_written}. "
        f"Chunks created: {stats.chunks_created}, updated: {stats.chunks_updated}, "
        f"skipped: {stats.chunks_skipped}, removed: {stats.chunks_removed}. "
        f"Embeddings generated: {stats.embeddings_created}."
    )
    return 0


def main(argv: list[str] | None = None, *, data_dir: Path = ROOT / "data") -> int:
    parser = argparse.ArgumentParser(description="Ingest scheme seeds and Markdown into PostgreSQL.")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="Validate and chunk locally without external calls.")
    mode.add_argument("--force", action="store_true", help="Regenerate all embeddings for selected schemes.")
    parser.add_argument("--scheme", metavar="ID", help="Process a single scheme.")
    args = parser.parse_args(argv)

    paths = sorted((data_dir / "schemes").glob("*.yaml"))
    if args.scheme is not None:
        paths = [path for path in paths if path.stem == args.scheme]
    if not paths:
        message = f"Unknown scheme: {args.scheme}" if args.scheme is not None else "No scheme YAML files found"
        print(message, file=sys.stderr)
        return 1

    try:
        seeds = [load_scheme(path) for path in paths]
        prepared = [
            (seed, chunk_markdown(seed, data_dir / "docs" / f"{seed.id}.md"))
            for seed in seeds
        ]
    except ValueError as error:
        print(error, file=sys.stderr)
        return 1

    if not args.dry_run:
        return _write(prepared, force=args.force)

    for seed, chunks in prepared:
        print(f"{seed.id}: {len(chunks)} chunks")
    scheme_label = "scheme" if len(prepared) == 1 else "schemes"
    total = sum(len(chunks) for _, chunks in prepared)
    print(f"Dry run: {len(prepared)} {scheme_label} validated, {total} chunks prepared.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
