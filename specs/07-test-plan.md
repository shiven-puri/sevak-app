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

#### PM-KISAN voice-to-checklist results at `3fa6c13`

This run covers one active scheme. The full nine-prompt suite above remains open.

| Test | English | Hindi | Punjabi |
| --- | --- | --- | --- |
| Detect spoken question and ask for missing facts | Pass | Pass | Pass |
| Confirm family land and cutoff ownership, deny all exclusions | Eligible | Eligible | Eligible |
| Answer yes to family income tax last assessment year | Excluded | Excluded | Excluded |
| Uncertain ownership date and contradictory tax reply | Both deferred | Both deferred | Both deferred |
| Cited answer and Sarvam audio after a positive result | Pass | Pass | Pass on retry |
| Spoken answer covers all four required checklist items | Fail | Fail | Fail |
| Localized checklist at 360 px and A4 print | 4 items, 1 page | 4 items, 1 page | 4 items, 1 page |

Repeat with an empty profile per language and the corresponding prompt.

- English — I farm in Punjab. Am I eligible for PM Kisan? What documents do I need?
- Hindi — मैं पंजाब में खेती करता हूँ। क्या मैं पीएम किसान योजना के लिए पात्र हूँ? मुझे कौन से दस्तावेज़ चाहिए?
- Punjabi — ਮੈਂ ਪੰਜਾਬ ਵਿੱਚ ਖੇਤੀ ਕਰਦਾ ਹਾਂ। ਕੀ ਮੈਂ ਪੀ ਐੱਮ ਕਿਸਾਨ ਯੋਜਨਾ ਲਈ ਯੋਗ ਹਾਂ? ਮੈਨੂੰ ਕਿਹੜੇ ਕਾਗਜ਼ ਚਾਹੀਦੇ ਹਨ?

1. Use synthetic Sarvam speech for the question and one yes and no clip per language. Send the question to STT without a language hint. Reuse the two localized reply transcripts in the frontend interview.
2. Check the initial response is potential with PM-KISAN citations. Submit two yes replies followed by seven no replies for the positive path. For the exclusion path use yes, yes, no, no, yes. Check the live query response against Supabase for each path.
3. Separately send localized text meaning “I don't remember when we got the land” and “My wife paid and did not pay income tax last assessment year” to the reply endpoint at the relevant questions. Expect no proposed answers.
4. Synthesize the final positive answer and verify WAV output. Replay captured responses in mobile Chrome with simulated browser speech. Verify automatic follow-ups, submitted facts, all four checklist labels and one-page print output. Physical microphone and speaker quality remain untested.

All three final answers omitted the required eligibility self-declaration. The first Punjabi answer attempt returned `LLM_UNAVAILABLE` despite a correct SQL result. On retry the answer included `pm-kisan::documents::01` in the text sent to speech. English and Hindi also used repetitive wording for eligibility. The exclusion response gave a generic no-match message in each language.

#### Retest after the spoken checklist fix

Replayed the three positive profiles and original question transcripts through the query API. Each answer used the evaluated status and contained all four required labels from the localized checklist exactly once. Each retained source metadata without speaking a chunk ID. Sarvam returned WAV audio for all three languages. English required one retry after `LLM_UNAVAILABLE`. This checks audio generation, not pronunciation on a phone.

### Layer E — Frontend & Fallback Verification
- With `SARVAM_API_KEY` empty: `/api/v1/stt` and `/api/v1/tts` return `503` with fallback directive; frontend transparently falls back to browser Web Speech API.
- `localStorage` retains `farmer_profile` across page reload; **"Reset Profile"** clears it.
- Print preview (`Ctrl+P` / mobile print) on checklist view hides buttons/navigation and renders cleanly on 1 page.
