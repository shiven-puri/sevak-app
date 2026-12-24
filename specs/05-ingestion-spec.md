# 05 — Offline Ingestion Specification

## 1. Dual Ingestion Philosophy
Scheme knowledge is split cleanly into two version-controlled sources under `data/`:

```text
data/
├── schemes/                  # Verified structured eligibility rows (YAML)
│   ├── pm-kisan.yaml
│   ├── punjab-crm.yaml
│   ├── punjab-crop-diversification.yaml
│   ├── pm-kusum-pspcl.yaml
│   └── micro-irrigation.yaml
└── docs/                     # Source text for pgvector RAG chunks (Markdown or PDF)
    ├── pm-kisan.md
    ├── punjab-crm.md
    ├── punjab-crop-diversification.md
    ├── pm-kusum-pspcl.md
    └── micro-irrigation.md
```

**Rule:** Never auto-generate or blindly overwrite `data/schemes/*.yaml` eligibility rules with an LLM. Every YAML file must be human-verified against an official guideline and stamped with `source_url` and `verified_at`.

## 2. Structured Scheme YAML Format
Each file maps 1-to-1 to a row in `schemes`:

```yaml
id: pm-kisan
is_active: true
name:
  en: "PM-KISAN"
  hi: "पीएम-किसान सम्मान निधि"
  pa: "ਪੀਐਮ-ਕਿਸਾਨ ਸਨਮਾਨ ਨਿਧੀ"
short_summary:
  en: "Annual income support for eligible landholding farmer families."
  hi: "पात्र भूमिधारक किसान परिवारों के लिए वार्षिक आय सहायता।"
  pa: "ਯੋਗ ਜ਼ਮੀਨ ਮਾਲਕ ਕਿਸਾਨ ਪਰਿਵਾਰਾਂ ਲਈ ਸਾਲਾਨਾ ਆਮਦਨ ਸਹਾਇਤਾ।"
benefit_summary:
  en: "₹6,000 per year in three equal installments of ₹2,000 via DBT."
  hi: "डीबीटी के माध्यम से ₹2,000 की तीन समान किस्तों में ₹6,000 प्रति वर्ष।"
  pa: "ਡੀਬੀਟੀ ਰਾਹੀਂ ₹2,000 ਦੀਆਂ ਤਿੰਨ ਕਿਸ਼ਤਾਂ ਵਿੱਚ ₹6,000 ਪ੍ਰਤੀ ਸਾਲ।"
apply_url: "https://pmkisan.gov.in"
department: "Ministry of Agriculture & Farmers Welfare"

# Common typed eligibility rules (null = no restriction)
eligible_states: null
min_land_acres: null
max_land_acres: null
eligible_crops: null
requires_land_ownership: true
excludes_income_tax_payers: true
excludes_govt_employees: true

# Rare scheme-specific rules
extra_rules: {}

# Localized document checklist
required_documents:
  - id: aadhaar
    required: true
    label:
      en: "Aadhaar Card"
      hi: "आधार कार्ड"
      pa: "ਆਧਾਰ ਕਾਰਡ"
    note:
      en: "Must be linked with active mobile number and bank account (e-KYC)."
      hi: "सक्रिय मोबाइल नंबर और बैंक खाते से जुड़ा होना चाहिए (ई-केवाईसी)।"
      pa: "ਸਰਗਰਮ ਮੋਬਾਈਲ ਨੰਬਰ ਅਤੇ ਬੈਂਕ ਖਾਤੇ ਨਾਲ ਲਿੰਕ ਹੋਣਾ ਚਾਹੀਦਾ ਹੈ (ਈ-ਕੇਵਾਈਸੀ)।"

source_name: "PM-KISAN Official Guidelines"
source_url: "https://pmkisan.gov.in"
verified_at: "2026-12-23"
```

## 3. Document Loader & Chunking Rules (`scheme_chunks`)
- Supported formats: `.md` (preferred for clean sectioning) and `.pdf` (extracted via lightweight library like `pypdf`).
- **Chunking:**
  - Split first by semantic section headings (`## Overview`, `## Eligibility`, `## Benefits`, `## Documents`, `## How to Apply`, `## FAQ`).
  - Target **300–600 tokens** per chunk with **~50-token overlap** if a section exceeds 600 tokens.
  - Deterministic IDs: `{scheme_id}::{section}::{index:02d}` (e.g., `pm-kisan::eligibility::01`).
- **Language:** Chunks are stored in English (`content`) to match `normalized_query_en` retrieval.
- **Embedding:** Batch embed via `GEMINI_EMBEDDING_MODEL` with `output_dimensionality=768`.

## 4. Idempotent Ingestion CLI (`scripts/ingest.py`)
Running `python scripts/ingest.py` must be safe to execute repeatedly:
1. Validate all `data/schemes/*.yaml` files against the Pydantic `SchemeSeed` schema (fail fast if any `en`/`hi`/`pa` key, `verified_at`, or `extra_rules` key is invalid).
2. `UPSERT` each scheme row into `schemes` (`ON CONFLICT (id) DO UPDATE`).
3. Load matching docs from `data/docs/`, chunk them, and compute embeddings **only when chunk content hash changed** (or with `--force`).
4. `UPSERT` chunks into `scheme_chunks` and delete stale chunk IDs belonging to a re-ingested `scheme_id`.
5. Print a concise summary table: schemes upserted, chunks created/updated/skipped, total embeddings called.

### CLI Flags
- `--dry-run`: validate YAML and chunk docs without touching Supabase or calling Gemini embeddings.
- `--scheme <id>`: ingest a single scheme only.
- `--force`: re-embed all chunks ignoring content hash.
