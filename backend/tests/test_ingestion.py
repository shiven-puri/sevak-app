import subprocess
import sys

import pytest
import yaml

from backend.app.ingestion import chunk_markdown, load_scheme
from scripts.ingest import ROOT, main


def test_cli_dry_run_validates_all_starter_seeds(tmp_path):
    result = subprocess.run(
        [sys.executable, str(ROOT / "scripts/ingest.py"), "--dry-run"],
        cwd=tmp_path, capture_output=True, text=True, check=True, timeout=15,
    )

    assert "Dry run: 5 schemes validated, 20 chunks prepared." in result.stdout


@pytest.mark.parametrize(("invalid", "message"), [
    ({"name": {"en": "Name", "hi": "नाम"}}, "name.pa"),
    ({"verified_at": None}, "verified_at"),
    ({"verified_at": "2026-02-30"}, "verified_at"),
    ({"id": "Bad slug"}, "id"),
    ({"id": "different-slug"}, "must match the YAML filename"),
    ({"extra_rules": {"unsupported_rule": True}}, "extra_rules.unsupported_rule"),
])
def test_dry_run_rejects_invalid_seed(tmp_path, capsys, invalid, message):
    path = tmp_path / "schemes" / "pm-kisan.yaml"
    path.parent.mkdir()
    starter = yaml.safe_load((ROOT / "data" / "schemes" / path.name).read_text(encoding="utf-8"))
    if invalid == {"verified_at": None}:
        del starter["verified_at"]
    else:
        starter.update(invalid)
    path.write_text(yaml.safe_dump(starter, allow_unicode=True), encoding="utf-8")

    assert main(["--dry-run"], data_dir=tmp_path) == 1
    result = capsys.readouterr()
    assert result.out == ""
    assert path.name in result.err
    assert message in result.err


def test_duplicate_rule_is_rejected_before_it_can_override_first_value(tmp_path):
    path = tmp_path / "example.yaml"
    path.write_text("is_active: false\nis_active: true\n", encoding="utf-8")

    with pytest.raises(ValueError, match="example.yaml: invalid YAML at line 2"):
        load_scheme(path)


def test_markdown_chunk_ids_sections_and_overlap(tmp_path):
    seed = load_scheme(ROOT / "data/schemes/pm-kisan.yaml")
    words = [f"word{index:04}" for index in range(700)]
    path = tmp_path / "pm-kisan.md"
    path.write_text("# Demo\n\n## Overview\nShort section.\n\n## Eligibility\n" + " ".join(words), encoding="utf-8")

    chunks = chunk_markdown(seed, path)

    assert [chunk.id for chunk in chunks] == [
        "pm-kisan::overview::01", "pm-kisan::eligibility::01",
        "pm-kisan::eligibility::02", "pm-kisan::eligibility::03",
    ]
    assert chunks[0].content == "Short section."
    assert chunks[-1].source_ref == "data/docs/pm-kisan.md"
    first, second, third = [chunk.content.split() for chunk in chunks[1:]]
    assert first == words[:300]
    assert second[:25] == first[-25:]
    assert third[:25] == second[-25:]
    assert first + second[25:] + third[25:] == words
    assert chunk_markdown(seed, path) == chunks
