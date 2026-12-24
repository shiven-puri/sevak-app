# 04 — Pipeline & Provider Abstraction Spec

## 1. Online Query Pipeline

```text
[Voice or Text]
      │
      ▼ (if voice: Sarvam AI STT ──fallback──► Browser Web Speech API)
[Raw Transcript (en / hi / pa)]
      │
      ▼ Gemini Call #1 (JSON Schema structured output)
{ extracted_facts, detected_language, normalized_query_en, intent }
      │
      ▼ Deterministic Merge (new non-null facts override prior profile)
[Merged FarmerProfile]
      │
      ▼ PostgreSQL SQL WHERE + extra_rules Evaluator (NO LLM)
[eligible_schemes, potentially_eligible_schemes, ineligible_schemes, missing_facts]
      │
      ▼ Gemini Embedding (normalized_query_en → 768-dim vector)
      ▼ pgvector HNSW Cosine Search (WHERE scheme_id = ANY(eligible ∪ potential))
[Top-K Grounded Chunks]
      │
      ▼ Gemini Call #2 (strict grounding prompt + target language)
[Localized Answer + Citations]
      │
      ▼ (if user taps Play: Sarvam AI TTS ──fallback──► Browser speechSynthesis)
[Audio Playback + Scheme Cards + Printable Checklist]
```

## 2. Gemini Call Contracts

### Call #1 — Fact Extraction & Normalization
- **Output mode:** Structured JSON (`response_mime_type="application/json"` with strict Pydantic schema).
- **Temperature:** `0.0` (deterministic extraction).
- **Rules in system prompt:**
  1. Extract ONLY facts explicitly stated in the user's message. Never guess or assume (`null` if unmentioned).
  2. Convert land units to **acres** explicitly:
     - `1 hectare = 2.471 acres`
     - `1 bigha (Punjab standard pucca/kacha warning: mark null if ambiguous, or note standard conversion)` — document exact rule: only convert `hectare`, `acre`, `kanal` (`8 kanal = 1 acre`).
  3. Normalize crop names to lowercase canonical English tokens (`paddy`, `wheat`, `maize`, `cotton`, `pulses`, `oilseeds`, `vegetables`, `fruits`, `sugarcane`).
  4. Output `normalized_query_en`: concise English rewrite preserving intent and key entities for vector retrieval.
  5. Output `detected_language`: `"en" | "hi" | "pa"` (default to `ui_language` if ambiguous/mixed Hinglish/Punglish).

### Call #2 — Grounded Answer Generation
- **Temperature:** `0.2` (low variance, natural phrasing).
- **Inputs provided:**
  - `response_language` (`en`, `hi`, or `pa`)
  - `eligible_schemes` (exact status from SQL)
  - `potentially_eligible_schemes` + their `missing_facts`
  - Retrieved `scheme_chunks` (labeled with `[chunk_id]`)
- **Hard grounding rules:**
  1. **NEVER** contradict a scheme's SQL-assigned status (`eligible`, `potentially_eligible`, `ineligible`).
  2. **NEVER** invent subsidy percentages, rupee amounts, deadlines, or documents not present in the retrieved chunks or SQL rows.
  3. If a fact is missing for a `potentially_eligible` scheme, briefly mention it and invite the farmer to confirm via the follow-up chips or mic.
  4. Write clearly in short sentences suitable for reading aloud via TTS (avoid raw URLs, markdown tables, or dense jargon in the spoken answer body).
  5. Include inline or returned `citation_ids` referencing only provided `chunk_id`s.

### Embedding Model Configuration
- Model & dimension driven by `.env`:
  - `GEMINI_MODEL` (generation, e.g. free-tier Flash model)
  - `GEMINI_EMBEDDING_MODEL` (e.g. `gemini-embedding-001`)
  - `EMBEDDING_DIM=768`

## 3. Voice Provider Adapter Interface

Use abstract base classes (Python `Protocol`) in `backend/app/providers/speech.py` so providers can be swapped via `.env` without touching pipeline code:

```python
class STTProvider(Protocol):
    name: str
    async def transcribe(self, audio_bytes: bytes, content_type: str, language_hint: str | None) -> STTResult: ...

class TTSProvider(Protocol):
    name: str
    async def synthesize(self, text: str, language: str) -> TTSResult: ...
```

### Provider Matrix
| Provider | Status in MVP | Trigger | Languages |
| --- | --- | --- | --- |
| **Sarvam AI** | **Primary** | `SARVAM_API_KEY` is set | `en-IN`, `hi-IN`, `pa-IN` |
| **Browser Web Speech API** | **Fallback** | Missing key, quota error, or `503` from backend | `en-IN`, `hi-IN`, `pa-IN` (browser-dependent) |
| **BHASHINI** | **Stub (v2)** | Future `BHASHINI_API_KEY` + `BHASHINI_USER_ID` | `en`, `hi`, `pa` |

### Fallback Behavior
- If `SARVAM_API_KEY` is absent, `/api/v1/stt` and `/api/v1/tts` immediately return HTTP `503` with `{"fallback": "browser_web_speech"}` / `{"fallback": "browser_speech_synthesis"}` so the frontend skips straight to browser speech without waiting on timeouts.
- If Sarvam AI fails (network timeout > 8s, HTTP 429/5xx), log the error (without logging raw audio) and return `503` with the same fallback hint.
- Keep `backend/app/providers/bhashini.py` as a documented stub raising `NotImplementedError` until credentials are approved.

## 4. Environment Variables (`.env.example`)
```dotenv
# Database (Supabase PostgreSQL + pgvector)
DATABASE_URL=postgresql://postgres:<password>@<host>:5432/postgres

# Gemini API (Google AI Studio free tier)
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
EMBEDDING_DIM=768

# Speech (optional; falls back to browser Web Speech API when empty)
SARVAM_API_KEY=
SARVAM_TIMEOUT_SECONDS=8

# Future BHASHINI stub
BHASHINI_API_KEY=
BHASHINI_USER_ID=

# App config
CORS_ORIGINS=http://localhost:5173
MAX_AUDIO_BYTES=10485760
```
