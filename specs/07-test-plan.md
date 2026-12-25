# 07 — Test Plan & Acceptance Criteria

## 1. Non-Negotiable Quality Gate
**Deterministic eligibility tests MUST pass 100%** with zero network/LLM calls. No PR or milestone is complete if a single eligibility truth-table case fails.

## 2. Test Layers

### Layer A — Deterministic Eligibility Unit Tests (`pytest`)
Pure unit tests against the rule evaluator (using seeded starter scheme definitions) with **no Gemini API calls and no database required**.

Required truth-table cases:
1. **PM-KISAN:**
   - Landowner, not tax payer, not govt employee → `eligible`.
   - `is_income_tax_payer = true` → `ineligible`.
   - `is_govt_employee = true` → `ineligible`.
   - `owns_land = false` → `ineligible`.
   - `land_acres = 2.0`, ownership/tax/govt all `null` → `potentially_eligible` with all 3 in `missing_facts`.
2. **Punjab CRM Subsidy:**
   - `state = "PB"`, `crops = ["paddy"]`, valid `applicant_type` → `eligible`.
   - `state = "HR"` (outside Punjab) → `ineligible`.
   - `state = "PB"`, `crops = ["paddy"]`, `applicant_type = null` → `potentially_eligible` (if rule requires applicant type).
3. **Profile Merge Logic:**
   - Prior `{ "land_acres": 3.0, "owns_land": true }` + new `{ "land_acres": null, "is_income_tax_payer": false }` → preserves `land_acres: 3.0, owns_land: true`, sets `is_income_tax_payer: false`.
   - Explicit override `{ "land_acres": 5.0 }` updates `land_acres` to `5.0`.
4. **Land Unit Conversion Helpers:**
   - `1 hectare` → `2.47 acres` (approx within 0.01).
   - `16 kanal` → `2.0 acres`.
5. **Empty Eligible Set:**
   - When all schemes are `ineligible`, vector search is **not invoked**.

### Layer B — Ingestion Validation Tests (`pytest`)
- `scripts/ingest.py --dry-run` passes on all 5 starter YAML + Markdown files.
- Invalid YAML (missing `pa` translation, missing `verified_at`, bad `id` slug) fails loudly with clear error message.
- Re-running ingestion with unchanged content skips re-embedding (0 duplicate rows).

### Layer C — SQL + `pgvector` Integration Tests
Run against test Supabase schema (or local pgvector Postgres):
- `WHERE scheme_id = ANY(:eligible_ids)` **never** returns chunks belonging to an `ineligible` scheme.
- `GET /api/v1/schemes/{id}/checklist?lang=pa` returns valid Gurmukhi document labels matching DB rows.
- `GET /api/v1/schemes/does-not-exist/checklist` returns HTTP `404`.

### Layer D — Cross-Lingual Golden Q&A Smoke Suite (Manual / Scripted)
At least 9 golden prompts (3 `en`, 3 `hi`, 3 `pa`) covering:
1. Paddy straw subsidy in Punjabi (`pa`) → retrieves `punjab-crm`, responds in Gurmukhi, no hallucinated amounts.
2. Small farmer income support in Hindi (`hi`) → checks `pm-kisan`, surfaces missing tax/govt facts.
3. Solar pump subsidy in English (`en`) → explains PEDA Component B and reports the verified application status. Tests requiring an active scheme use a fixture with an open round.
4. Out-of-state farmer (`state = "UP"`) asking about Punjab-only schemes → excludes Punjab-only schemes deterministically.
5. Income tax payer asking about PM-KISAN → excludes `pm-kisan` deterministically.
6. Follow-up turn answering a missing fact chip → transitions scheme from `potentially_eligible` to `eligible` or `ineligible`.

### Layer E — Frontend & Fallback Verification
- With `SARVAM_API_KEY` empty: `/api/v1/stt` and `/api/v1/tts` return `503` with fallback directive; frontend transparently falls back to browser Web Speech API.
- `localStorage` retains `farmer_profile` across page reload; **"Reset Profile"** clears it.
- Print preview (`Ctrl+P` / mobile print) on checklist view hides buttons/navigation and renders cleanly on 1 page.
