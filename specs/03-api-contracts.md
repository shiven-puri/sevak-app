# 03 — API Contracts (FastAPI)

Base path: `/api/v1`  
Content-Type: `application/json` (except `POST /api/v1/stt` which accepts `multipart/form-data`, and `POST /api/v1/tts` which returns `audio/*` or JSON fallback directive).

## 1. Shared Data Models

### Language Code
```json
"en" | "hi" | "pa"
```

### `FarmerProfile`
All fields are optional (`null` means unknown/not provided yet).

```json
{
  "state": "PB",
  "land_acres": 3.0,
  "owns_land": true,
  "crops": ["paddy", "wheat"],
  "is_income_tax_payer": null,
  "is_govt_employee": null,
  "applicant_type": "individual",
  "has_existing_electric_pump": null,
  "wants_crop_diversification": null,
  "has_aadhaar_seeded_bank": null
}
```

### `MissingFact`
```json
{
  "field": "is_income_tax_payer",
  "type": "boolean",
  "options": [
    { "value": false, "label": "No" },
    { "value": true, "label": "Yes" }
  ],
  "prompt": "Do you or a family member pay income tax?",
  "scheme_ids": ["pm-kisan"]
}
```

### `DocumentItem`
```json
{
  "id": "aadhaar",
  "required": true,
  "label": "Aadhaar Card",
  "note": "Must be linked to your bank account"
}
```

### `SchemeMatch`
```json
{
  "id": "punjab-crm",
  "status": "eligible",
  "name": "Punjab Crop Residue Management (CRM) Subsidy",
  "short_summary": "Subsidy for paddy straw management machinery.",
  "benefit_summary": "50% subsidy for individuals (up to 80% for CHCs/cooperatives).",
  "apply_url": "https://agrimachinerypb.com",
  "matched_criteria": ["state: PB", "crops: paddy"],
  "missing_fields": [],
  "required_documents": []
}
```

### `Citation`
```json
{
  "chunk_id": "punjab-crm::eligibility::01",
  "scheme_id": "punjab-crm",
  "title": "CRM Subsidy — Eligible Applicants & Machinery",
  "section": "eligibility",
  "similarity": 0.84
}
```

---

## 2. Endpoints

### `GET /api/v1/health`
Health check for Render/HF Spaces and frontend readiness.
- **Response `200`:**
```json
{
  "status": "ok",
  "db_connected": true,
  "stt_provider": "sarvam",
  "tts_provider": "sarvam"
}
```

---

### `GET /api/v1/schemes`
Lists all active starter schemes (for browsing and debugging).
- **Query params:** `lang` (`en` | `hi` | `pa`, default `en`).
- **Response `200`:** `{ "schemes": [SchemeSummary...] }`

---

### `GET /api/v1/schemes/{scheme_id}/checklist`
Returns the verified printable document checklist directly from PostgreSQL `schemes.required_documents`.
- **Query params:** `lang` (`en` | `hi` | `pa`, default `en`).
- **Response `200`:**
```json
{
  "scheme_id": "pm-kisan",
  "scheme_name": "PM-KISAN",
  "department": "Ministry of Agriculture & Farmers Welfare",
  "apply_url": "https://pmkisan.gov.in",
  "verified_at": "2026-12-23",
  "documents": [DocumentItem...]
}
```
- **Response `404`:** Unknown or inactive `scheme_id`.

---

### `POST /api/v1/query`
Core hybrid SQL + RAG endpoint. The client sends and receives the merged `farmer_profile`. The optional `context` object carries the previous standalone `question`, previous `answer`, and an optional `follow_up` prompt from the open conversation. Gemini uses that context to resolve references and extracts new facts only from the latest turn. The optional `response_language` overrides automatic language detection for answer text, scheme labels and follow-up prompts.

Generated answers show only cited schemes. An answer without supporting evidence returns no scheme cards or follow-ups. Information requests can still show checklists.

For Punjab CRM 2026–27, `is_active` makes the notice visible and `extra_rules.applications_open: false` excludes it from eligibility and vector search. A CRM question returns the localized notice from the scheme record and `closed_scheme` with `id`, `name` and `source_url`. Eligible and potential lists, citations and follow-ups are empty. The checklist is for individual registration only. Other responses default to `closed_scheme: null`.

For an explicit PM-KISAN request, a Gemini failure during extraction, embedding or generation can return `used_fallback: true`. The API uses only the active scheme record and deterministic eligibility checks. With no extraction it uses the submitted profile and requested or UI language, leaving `normalized_query_en` empty. The fallback can read the recorded summary, benefit, status or required documents. It returns no passage citations and no `answer_error`. Only a personal eligibility request with a potential match starts follow-ups.

Otherwise `used_fallback` is false. Extraction failures return 503 or 429. After eligibility checks, embedding or generation failures retain scheme results with empty citations and follow-ups and `answer_error` set to `LLM_UNAVAILABLE` or `RATE_LIMITED`.

- **Request body:**
```json
{
  "query": "ਮੇਰੇ ਕੋਲ 3 ਏਕੜ ਜ਼ਮੀਨ ਹੈ, ਝੋਨੇ ਦੀ ਪਰਾਲੀ ਲਈ ਕੋਈ ਸਬਸਿਡੀ ਹੈ?",
  "ui_language": "pa",
  "farmer_profile": {
    "state": "PB",
    "land_acres": null,
    "crops": []
  }
}
```
- **Processing steps:**
  1. Single Gemini call extracts new facts from `query`, merges into `farmer_profile` (new explicit facts override old values; `null` never erases existing known facts), detects `response_language`, and creates `normalized_query_en`.
  2. Deterministic SQL `WHERE` clause + `extra_rules` evaluator classifies all active schemes into `eligible`, `potentially_eligible`, `ineligible`.
  3. Embed `normalized_query_en` → `pgvector` cosine search restricted strictly to `eligible` + `potentially_eligible` `scheme_id`s.
  4. Second Gemini call generates grounded `answer` in `response_language` citing `chunk_id`s.

- **Response `200`:**
```json
{
  "response_language": "pa",
  "normalized_query_en": "I have 3 acres of land. Is there a subsidy for paddy straw management?",
  "farmer_profile": {
    "state": "PB",
    "land_acres": 3.0,
    "crops": ["paddy"],
    "owns_land": null,
    "is_income_tax_payer": null,
    "is_govt_employee": null,
    "applicant_type": null,
    "has_existing_electric_pump": null,
    "wants_crop_diversification": null,
    "has_aadhaar_seeded_bank": null
  },
  "answer": "...grounded Punjabi response...",
  "eligible_schemes": [SchemeMatch...],
  "potentially_eligible_schemes": [SchemeMatch...],
  "ineligible_count": 1,
  "missing_facts": [MissingFact...],
  "citations": [Citation...]
}
```

---

### `POST /api/v1/stt`
Optional server-side speech-to-text endpoint (used when Sarvam AI is enabled).
- **Request:** `multipart/form-data`
  - `audio`: audio file (`audio/webm`, `audio/wav`, `audio/mp4`, max 10 MiB by default, max 30 seconds for Sarvam REST)
  - `language_hint`: `en` | `hi` | `pa` (optional)
- **Response `200`:**
```json
{
  "transcript": "ਮੇਰੇ ਕੋਲ 3 ਏਕੜ ਜ਼ਮੀਨ ਹੈ",
  "detected_language": "pa",
  "provider": "sarvam"
}
```
- **Response `503`:** `{ "code": "STT_UNAVAILABLE", "fallback": "browser_web_speech" }` — signals frontend to transparently fall back to browser Web Speech API.

---

### `POST /api/v1/tts`
Optional server-side text-to-speech endpoint (used when Sarvam AI is enabled).
- `text` must contain 1–2,500 characters after trimming whitespace.
- **Request body:**
```json
{
  "text": "ਤੁਸੀਂ ਪੰਜਾਬ ਪਰਾਲੀ ਪ੍ਰਬੰਧਨ ਸਬਸਿਡੀ ਲਈ ਯੋਗ ਹੋ ਸਕਦੇ ਹੋ।",
  "language": "pa"
}
```
- **Response `200`:** Binary `audio/wav` or `audio/mpeg` stream with header `X-TTS-Provider: sarvam`.
- **Response `503`:** `{ "code": "TTS_UNAVAILABLE", "fallback": "browser_speech_synthesis" }` — signals frontend to use `window.speechSynthesis`.

## 3. Standard Error Format
```json
{
  "error": {
    "code": "INVALID_INPUT",
    "message": "Human-readable message",
    "details": {}
  }
}
```

Error codes: `INVALID_INPUT`, `SCHEME_NOT_FOUND`, `LLM_UNAVAILABLE`, `DB_UNAVAILABLE`, `STT_UNAVAILABLE`, `TTS_UNAVAILABLE`, `RATE_LIMITED`.
