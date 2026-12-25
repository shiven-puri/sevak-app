import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if __package__ in (None, ""):
    sys.path.insert(0, str(ROOT))

from backend.app.ingestion import chunk_markdown, load_scheme


def main(argv: list[str] | None = None, *, data_dir: Path = ROOT / "data") -> int:
    parser = argparse.ArgumentParser(description="Validate scheme seeds and chunk Markdown locally.")
    parser.add_argument("--dry-run", action="store_true", required=True)
    parser.add_argument("--scheme", metavar="ID", help="Validate and chunk a single scheme.")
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
        counts = [
            (seed.id, len(chunk_markdown(seed, data_dir / "docs" / f"{seed.id}.md")))
            for seed in seeds
        ]
    except ValueError as error:
        print(error, file=sys.stderr)
        return 1

    for scheme_id, count in counts:
        print(f"{scheme_id}: {count} chunks")
    scheme_label = "scheme" if len(counts) == 1 else "schemes"
    print(f"Dry run: {len(counts)} {scheme_label} validated, {sum(count for _, count in counts)} chunks prepared.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
