import re
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Annotated

import yaml
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, StrictBool, StringConstraints, field_validator

from backend.app.eligibility import SchemeRules

Slug = Annotated[str, StringConstraints(pattern=r"^[a-z0-9-]+$")]
NonBlank = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]

SECTION_KEYS = {
    "Overview": "overview",
    "Eligibility": "eligibility",
    "Benefits": "benefit",
    "Documents": "documents",
    "How to Apply": "application",
    "FAQ": "faq",
}
MAX_ESTIMATED_TOKENS = 600
OVERLAP_ESTIMATED_TOKENS = 50


class LocalizedText(BaseModel):
    model_config = ConfigDict(extra="forbid")

    en: NonBlank
    hi: NonBlank
    pa: NonBlank


class SeedDocument(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: Slug
    required: StrictBool
    label: LocalizedText
    note: LocalizedText | None = None


class SchemeSeed(SchemeRules):
    model_config = ConfigDict(hide_input_in_errors=True)

    id: Slug
    name: LocalizedText
    short_summary: LocalizedText
    benefit_summary: LocalizedText
    apply_url: HttpUrl | None = None
    department: NonBlank | None = None
    required_documents: list[SeedDocument] = Field(default_factory=list)
    source_name: NonBlank
    source_url: HttpUrl
    verified_at: date

    @field_validator("source_url", "apply_url")
    @classmethod
    def reject_url_credentials(cls, url: HttpUrl | None) -> HttpUrl | None:
        if url is not None and (url.username is not None or url.password is not None):
            raise ValueError("Source and application URLs must not contain credentials")
        return url

    @field_validator("verified_at", mode="before")
    @classmethod
    def require_iso_date(cls, value: object) -> object:
        if type(value) is date:
            return value
        if isinstance(value, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
            return value
        raise ValueError("Use a date in YYYY-MM-DD format")


class UniqueKeyLoader(yaml.SafeLoader):
    def construct_mapping(self, node, deep=False):
        seen = set()
        for key_node, _ in node.value:
            key = self.construct_object(key_node, deep=deep)
            if not isinstance(key, str) or key in seen:
                raise yaml.constructor.ConstructorError(
                    None, None, "YAML requires unique string keys", key_node.start_mark,
                )
            seen.add(key)
        return super().construct_mapping(node, deep)


@dataclass(frozen=True)
class SchemeChunk:
    id: str
    scheme_id: str
    section: str
    title: str
    content: str
    source_ref: str


def load_scheme(path: Path) -> SchemeSeed:
    try:
        payload = yaml.load(path.read_text(encoding="utf-8"), Loader=UniqueKeyLoader)
        seed = SchemeSeed.model_validate(payload)
        if seed.id != path.stem:
            raise ValueError("Scheme ID must match the YAML filename")
    except yaml.YAMLError as error:
        mark = getattr(error, "problem_mark", None)
        location = f" at line {mark.line + 1}, column {mark.column + 1}" if mark else ""
        raise ValueError(f"{path.name}: invalid YAML{location}") from error
    except (OSError, ValueError) as error:
        raise ValueError(f"{path.name}: {error}") from error
    return seed


def _split_section(content: str) -> Iterator[str]:
    """Use a rough four-characters-per-token budget and preserve original whitespace."""
    words = list(re.finditer(r"\S+", content))
    costs = [(len(word.group()) + 3) // 4 for word in words]
    if any(cost > MAX_ESTIMATED_TOKENS for cost in costs):
        raise ValueError("Section contains unbroken text longer than the chunk budget")

    start = 0
    while start < len(words):
        end = start
        size = 0
        while end < len(words) and size + costs[end] <= MAX_ESTIMATED_TOKENS:
            size += costs[end]
            end += 1
        yield content[words[start].start():words[end - 1].end()]
        if end == len(words):
            break

        # Keep whole words from the previous chunk and always move forward.
        next_start = end
        overlap = 0
        budget = min(OVERLAP_ESTIMATED_TOKENS, MAX_ESTIMATED_TOKENS - costs[end])
        while next_start > start + 1 and overlap + costs[next_start - 1] <= budget:
            overlap += costs[next_start - 1]
            next_start -= 1
        start = next_start


def chunk_markdown(seed: SchemeSeed, path: Path) -> list[SchemeChunk]:
    try:
        markdown = path.read_text(encoding="utf-8")
        parts = re.split(r"^##[ \t]+(.+)$", markdown, flags=re.MULTILINE)
        chunks = []
        seen_sections = set()
        for heading, body in zip(parts[1::2], parts[2::2]):
            heading = heading.strip()
            if heading not in SECTION_KEYS or heading in seen_sections or not body.strip():
                raise ValueError(f"Unsupported, repeated, or empty section: {heading}")
            seen_sections.add(heading)
            section = SECTION_KEYS[heading]
            for index, content in enumerate(_split_section(body), start=1):
                chunks.append(SchemeChunk(
                    id=f"{seed.id}::{section}::{index:02d}",
                    scheme_id=seed.id,
                    section=section,
                    title=f"{seed.name.en} — {heading}",
                    content=content,
                    source_ref=f"data/docs/{path.name}",
                ))
        if not chunks:
            raise ValueError("Expected at least one supported level-two section")
    except (OSError, ValueError) as error:
        raise ValueError(f"{path.name}: {error}") from error
    return chunks
