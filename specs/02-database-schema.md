# 02 — Database Schema & Deterministic Eligibility Contract

## 1. Platform & Extensions
- **Database:** Supabase PostgreSQL (free tier) with `pgvector`.
- **Embedding constant:** `EMBEDDING_DIM = 768` (configured via Gemini embedding model `output_dimensionality=768`; verify against active Gemini API model in Milestone 0 before running first migration).

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

## 2. Table: `schemes`
Stores **verified structured eligibility rules** and localized metadata. Never populated by unverified LLM output.

```sql
CREATE TABLE schemes (
    id                          TEXT PRIMARY KEY,          -- slug, e.g. 'pm-kisan'
    is_active                   BOOLEAN NOT NULL DEFAULT TRUE,

    -- Localized display metadata: {"en": "...", "hi": "...", "pa": "..."}
    name                        JSONB NOT NULL,
    short_summary               JSONB NOT NULL,
    benefit_summary             JSONB NOT NULL,
    apply_url                   TEXT,
    department                  TEXT,

    -- Common typed eligibility filters (NULL = no restriction on this criterion)
    eligible_states             TEXT[],                    -- e.g. ARRAY['PB'], NULL = all India
    min_land_acres              NUMERIC(10, 2),            -- inclusive lower bound
    max_land_acres              NUMERIC(10, 2),            -- inclusive upper bound
    eligible_crops              TEXT[],                    -- lowercase canonical tags, e.g. ARRAY['paddy','wheat']
    requires_land_ownership     BOOLEAN,                   -- TRUE = must own land; NULL/FALSE = no check
    excludes_income_tax_payers  BOOLEAN,                   -- TRUE = tax payers ineligible
    excludes_govt_employees     BOOLEAN,                   -- TRUE = govt employees ineligible

    -- Rare scheme-specific rules evaluated deterministically in Python/SQL
    -- Example: {"applicant_types": ["individual", "fpo", "cooperative"]}
    -- Example: {"has_existing_electric_pump": false}
    extra_rules                 JSONB NOT NULL DEFAULT '{}'::jsonb,

    -- Checklist items rendered directly in UI & @media print view
    -- Array of: {"id": "aadhaar", "required": true, "label": {"en": "...", "hi": "...", "pa": "..."}, "note": {...}}
    required_documents          JSONB NOT NULL DEFAULT '[]'::jsonb,

    -- Provenance & audit
    source_name                 TEXT NOT NULL,
    source_url                  TEXT,
    verified_at                 DATE NOT NULL,
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### Column Constraints & Indexing
- `id` must match `^[a-z0-9-]+$`.
- `name`, `short_summary`, `benefit_summary` must contain keys `en`, `hi`, `pa`.
- Add B-tree index on `is_active` for fast filtering (with 5–50 schemes, sequential scan is already instant).

## 3. Table: `scheme_chunks`
Stores English-normalized text chunks and their `pgvector` embeddings for grounded RAG retrieval.

```sql
CREATE TABLE scheme_chunks (
    id              TEXT PRIMARY KEY,               -- e.g. 'pm-kisan::eligibility::01'
    scheme_id       TEXT NOT NULL REFERENCES schemes(id) ON DELETE CASCADE,
    section         TEXT NOT NULL,                  -- 'overview' | 'eligibility' | 'benefit' | 'documents' | 'application' | 'faq'
    title           TEXT NOT NULL,                  -- human-readable citation label
    content         TEXT NOT NULL,                  -- English normalized passage (300–600 tokens target)
    source_ref      TEXT,                           -- filename, URL, or page range
    metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
    embedding       vector(768) NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX scheme_chunks_scheme_id_idx
    ON scheme_chunks (scheme_id);

CREATE INDEX scheme_chunks_embedding_hnsw_idx
    ON scheme_chunks
    USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);
```

## 4. Deterministic Eligibility Evaluation Contract

### Three-State Logic
Because farmers frequently omit facts, every criterion resolves to one of three states:
- **PASS:** Fact is known and satisfies the scheme's rule (or rule is `NULL`).
- **FAIL:** Fact is known and violates the scheme's rule.
- **UNKNOWN:** Rule is active (`NOT NULL`), and the farmer has not provided that fact yet.

### Scheme Classification
| Status | Condition |
| --- | --- |
| `ineligible` | **Any** rule evaluates to `FAIL` |
| `eligible` | **Zero** rules evaluate to `FAIL` AND **zero** rules evaluate to `UNKNOWN` |
| `potentially_eligible` | **Zero** rules evaluate to `FAIL` AND **at least one** rule evaluates to `UNKNOWN` |

### SQL `WHERE` Clause (Candidate Pre-Filter)
Unknown (`NULL`) parameters in the incoming `FarmerProfile` MUST **not** exclude a scheme; they only pass through as `potentially_eligible`.

```sql
SELECT *
FROM schemes
WHERE is_active = TRUE
  -- State check
  AND (
      eligible_states IS NULL
      OR :state::text IS NULL
      OR :state::text = ANY(eligible_states)
  )
  -- Land size checks (acres)
  AND (
      min_land_acres IS NULL
      OR :land_acres::numeric IS NULL
      OR :land_acres::numeric >= min_land_acres
  )
  AND (
      max_land_acres IS NULL
      OR :land_acres::numeric IS NULL
      OR :land_acres::numeric <= max_land_acres
  )
  -- Crop overlap check
  AND (
      eligible_crops IS NULL
      OR :crops::text[] IS NULL
      OR cardinality(:crops::text[]) = 0
      OR eligible_crops && :crops::text[]
  )
  -- Land ownership check
  AND (
      requires_land_ownership IS NOT TRUE
      OR :owns_land::boolean IS NULL
      OR :owns_land::boolean = TRUE
  )
  -- Income tax exclusion check
  AND (
      excludes_income_tax_payers IS NOT TRUE
      OR :is_income_tax_payer::boolean IS NULL
      OR :is_income_tax_payer::boolean = FALSE
  )
  -- Govt employee exclusion check
  AND (
      excludes_govt_employees IS NOT TRUE
      OR :is_govt_employee::boolean IS NULL
      OR :is_govt_employee::boolean = FALSE
  )
ORDER BY id;
```

### Post-SQL Deterministic Rule Evaluator (`extra_rules`)
After the SQL pre-filter returns candidates, a small pure-Python evaluator checks supported `extra_rules` keys using the exact same `PASS` / `FAIL` / `UNKNOWN` logic and populates:
- `missing_facts: list[MissingFact]`
- `matched_criteria: list[str]`
- `disqualifying_reasons: list[str]` (for transparency when testing or debugging)

Supported `extra_rules` keys in MVP (extend explicitly via spec change if needed):
- `applicant_types`: `list[str]` (allowed values: `individual`, `fpo`, `cooperative`, `panchayat`)
- `has_existing_electric_pump`: `bool` (exact match required)
- `wants_crop_diversification`: `bool` (must be `true` if farmer intends to shift away from paddy)
- `has_aadhaar_seeded_bank`: `bool` (informational or gating per scheme verification)

## 5. Vector Search SQL (Scoped Strictly to Eligible/Potential Schemes)

```sql
SELECT
    id,
    scheme_id,
    section,
    title,
    content,
    source_ref,
    1 - (embedding <=> :query_embedding::vector(768)) AS similarity
FROM scheme_chunks
WHERE scheme_id = ANY(:eligible_scheme_ids::text[])
ORDER BY embedding <=> :query_embedding::vector(768)
LIMIT :top_k;
```

- Default `top_k = 6`.
- If `eligible_scheme_ids` is empty, **skip vector search** and return a grounded "no matching schemes based on provided facts" response with the disqualifying reasons.
