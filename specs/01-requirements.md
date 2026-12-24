# 01 — Requirements & Scope

## 1. Product Goal
**Punjab Kisan Sahayak** is a voice-first, cross-lingual web assistant that helps rural farmers in Punjab discover government agricultural schemes they are eligible for and prepare a printable document checklist to apply—in **English (`en`)**, **Hindi (`hi`)**, and **Punjabi (`pa`)**.

## 2. Core Architectural Principle
> **Never let the LLM determine eligibility.**
> Eligibility MUST be evaluated deterministically using PostgreSQL `WHERE` clauses and structured rule evaluators against verified database rows. The LLM is strictly limited to:
> 1. Extracting structured farmer facts (`FarmerProfile`) and normalizing the query to English.
> 2. Generating a grounded, plain-language answer strictly from retrieved `pgvector` chunks of eligible schemes.

## 3. MVP Scope

### Target Users
- Farmers and farming households in Punjab (mobile-first users, often speaking Punjabi or Hindi).

### Supported Languages
| Code | Language | Script | Notes |
| --- | --- | --- | --- |
| `en` | English | Latin | Default fallback and normalized retrieval language |
| `hi` | Hindi | Devanagari | Supported for STT, UI, grounded response, TTS |
| `pa` | Punjabi | Gurmukhi | Primary rural Punjab language |

### Starter Schemes (5 Verified Schemes)
1. **PM-KISAN** (`pm-kisan`) — Direct income support for eligible landholding farmer families.
2. **Punjab Crop Residue Management (CRM) Subsidy** (`punjab-crm`) — Subsidy for paddy straw management machinery/equipment.
3. **Punjab Crop Diversification Grant** (`punjab-crop-diversification`) — Financial incentive for shifting area away from paddy to alternative crops.
4. **PM-KUSUM (PSPCL Solar Pumps)** (`pm-kusum-pspcl`) — Solar-powered irrigation pump subsidy coordinated via PSPCL.
5. **Micro-Irrigation Subsidy** (`micro-irrigation`) — Subsidy for drip and sprinkler irrigation systems.

## 4. Functional Requirements

| ID | Requirement | Acceptance Criteria |
| --- | --- | --- |
| FR-1 | **Voice & Text Input** | Users can speak (via browser `MediaRecorder` / Web Speech API) or type a question in `en`, `hi`, or `pa`. |
| FR-2 | **Language Selection & Auto-Detect** | UI provides an explicit language toggle (`EN` / `हिन्दी` / `ਪੰਜਾਬੀ`). If voice/text input is clearly in another supported language, the response switches to match the detected language. |
| FR-3 | **Fact Extraction & Query Normalization** | A single Gemini API call extracts structured `FarmerProfile` facts (merging with any prior client-sent profile), detects language, and produces `normalized_query_en`. |
| FR-4 | **Deterministic Eligibility Filtering** | Backend evaluates all active schemes using SQL `WHERE` clauses on typed columns plus deterministic Python/SQL checks on `extra_rules`. Returns each scheme labeled `eligible`, `potentially_eligible`, or `ineligible`. |
| FR-5 | **Hybrid Missing-Fact Follow-Up** | If a farmer has not supplied all facts needed to confirm/exclude a scheme, the system **still returns likely (`potentially_eligible`) schemes immediately**, lists `missing_facts`, and provides localized follow-up prompts (tappable or voice-answerable). |
| FR-6 | **Cross-Lingual Grounded RAG** | Backend embeds `normalized_query_en` and searches `scheme_chunks` (`pgvector` HNSW cosine index) **restricted strictly to `scheme_id`s classified as `eligible` or `potentially_eligible`**. |
| FR-7 | **Grounded Answer & Citations** | Response explains matching schemes, benefits, and next steps in the target language, citing source chunk IDs/titles. If no chunks support a claim, the model must say so rather than hallucinate. |
| FR-8 | **Voice Output (TTS)** | Users can play back the response via audio (Sarvam AI TTS when configured; browser `speechSynthesis` fallback). |
| FR-9 | **Printable Document Checklist** | For any eligible or potentially eligible scheme, users can open a clean printable checklist (`@media print` CSS) populated directly from `schemes.required_documents`. |
| FR-10 | **Stateless Client Profile Persistence** | Backend stores no user sessions or accounts. React persists `farmer_profile` in `localStorage` so farmers can resume or clear their profile in one tap. |

## 5. Non-Functional Requirements
- **Zero-cost stack:** Must run entirely on free tiers (Supabase free tier, Gemini API free tier, Sarvam AI starter credits + browser Web Speech fallback, Vercel/Cloudflare Pages, Render/HF Spaces).
- **Security:** All API keys live strictly in `.env` (never hardcoded, never committed). Backend validates all inputs via Pydantic. CORS restricted via environment variable.
- **Privacy:** No login, no phone number collection, no server-side storage of farmer personal profiles in MVP.
- **Resilience:** Graceful fallback if STT/TTS provider keys are missing or rate-limited; clear localized error messages if Gemini or Supabase is temporarily unavailable.
- **Mobile-first accessibility:** Large tap targets (≥48px), high contrast, readable Gurmukhi/Devanagari/Latin fonts, low-bandwidth friendly.

## 6. Explicit MVP Non-Goals (Deferred to v2)
- User authentication / Phone OTP accounts.
- Server-side `sessions` or `query_logs` analytics tables.
- Backend PDF generation for checklists (browser `@media print` is sufficient).
- Automated government portal form submission or application tracking.
- Real-time scraping of live scheme deadlines or funding quotas.
- Support for states outside Punjab or languages beyond `en`, `hi`, `pa`.

## 7. Primary User Journey
1. Farmer opens mobile web app → selects language (default `ਪੰਜਾਬੀ` or last used) → sees saved profile chip if returning.
2. Farmer taps big mic button and asks: *"ਮੇਰੇ ਕੋਲ 3 ਏਕੜ ਜ਼ਮੀਨ ਹੈ, ਝੋਨੇ ਦੀ ਪਰਾਲੀ ਲਈ ਕੋਈ ਸਬਸਿਡੀ ਹੈ?"*
3. Audio is transcribed (Sarvam AI → Web Speech fallback).
4. Backend merges facts into `FarmerProfile`, evaluates all 5 schemes deterministically, retrieves relevant `punjab-crm` (and any other matching) chunks from `pgvector`.
5. Screen shows:
   - Grounded Punjabi answer + audio play button.
   - Matched scheme cards (`eligible` vs `potentially_eligible`) with benefit summary.
   - Missing-fact chips (e.g., *"Do you own this land?"*, *"Are you an individual farmer or cooperative?"*) with one-tap answers or mic follow-up.
   - **"View Printable Checklist"** button → clean print view with checkboxes.
