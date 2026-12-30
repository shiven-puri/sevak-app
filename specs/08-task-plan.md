# 08 — Step-by-Step Task Plan & CI Workflow

> **Working rule:** Complete **one small step at a time**. Do not start the next step until the current step's **Verify** check passes, the checkbox is ticked, and the change is committed and pushed to GitHub.

## Workflow Per Step
1. Build only the scope listed in that step.
2. Run the step's **Verify** command(s) locally.
3. Tick `- [x]` in this file.
4. List the exact files and changes, report the checks for sensitive material, and wait for the developer's approval.
5. Stage only the reviewed files, commit, and push to GitHub to trigger CI.

---

## Phase 0 — Repo, Guardrails & CI
- [x] **0.1 Initialize Git, `.gitignore`, and `.env.example`**
  - Scope: `git init`, `.gitignore` (ignore `.env`, `node_modules/`, `.venv/`, `__pycache__/`, `dist/`), `.env.example` matching [04-pipeline-and-providers.md](04-pipeline-and-providers.md).
  - Verify: `git status` shows no secrets/temp files; `AGENTS.md` and `specs/` are tracked.
  - Commit: `chore: init repo, gitignore, env template, and specs`
- [x] **0.2 Connect GitHub remote & push baseline**
  - Scope: Create empty GitHub repo, add `origin`, push `main`.
  - Verify: Repo visible on GitHub with `specs/01..08` and `AGENTS.md`.
  - Commit: *(no new commit, just `git push -u origin main`)*
- [x] **0.3 Add GitHub Actions CI skeleton**
  - Scope: `.github/workflows/ci.yml` with two jobs:
    - `backend-tests` runs pytest on Python 3.11 on every push and on pull requests targeting main.
    - `frontend-build` runs `npm ci`, `npm test` and `npm run build` on Node.js 24 for the same events.
  - Verify: Workflow file is valid YAML and appears green on GitHub Actions tab after push.
  - Commit: `ci: add GitHub Actions workflow for backend tests and frontend build`

---

## Phase 1 — Backend Foundation & Verified Starter Data
- [x] **1.1 Scaffold `backend/` & core Pydantic models**
  - Scope: `backend/requirements.txt` (minimal deps), `backend/app/models.py` (`FarmerProfile`, `MissingFact`, `SchemeMatch`, `DocumentItem`, `Citation`, `LanguageCode`), `backend/app/config.py` (reads `.env`).
  - Verify: `python -c "from backend.app.models import FarmerProfile; print('OK')"` runs cleanly inside `.venv`.
  - Commit: `feat(backend): scaffold app config and pydantic schemas`
- [x] **1.2a Add official source summaries for the five starter schemes**
  - Scope: `data/docs/*.md` summaries with official links, programme scope and application caveats.
  - Verify: All five files use the ingestion section headings and cite official sources.
- [x] **1.2b Create verified starter eligibility data (5 YAML files)**
  - All five files have localized names and source metadata. PM-KISAN is active for eligibility. Punjab CRM 2026–27 is visible for information only. PEDA remains inactive.
  - Scope: `data/schemes/*.yaml` for:
    1. `pm-kisan`
    2. `punjab-crm`
    3. `punjab-crop-diversification`
    4. `pm-kusum-peda`
    5. `micro-irrigation`
  - Verify: Every YAML has `en`/`hi`/`pa` labels, `source_url`, and `verified_at`.
  - Commit: `feat(data): add 5 verified Punjab starter schemes (yaml + docs)`
- [x] **1.3 Implement deterministic eligibility evaluator + unit tests**
  - Scope: `backend/app/eligibility.py` (three-state `PASS`/`FAIL`/`UNKNOWN`, `extra_rules`, profile merge, land unit conversion) + `backend/tests/test_eligibility.py`.
  - Verify: `pytest backend/tests/test_eligibility.py` passes **100%** (zero network/LLM calls).
  - Commit: `feat(eligibility): add deterministic rule evaluator and truth-table tests`

---

## Phase 2 — Database & Offline Ingestion
- [x] **2.1 Create Supabase SQL migration**
  - Read-only checks confirmed both hosted tables and the HNSW cosine index.
  - Scope: `sql/001_init.sql` matching [02-database-schema.md](02-database-schema.md) (`vector` extension, `schemes`, `scheme_chunks`, HNSW cosine index).
  - Verify: Run SQL in Supabase SQL Editor with zero errors; confirm tables and HNSW index exist.
  - Commit: `feat(db): add postgres and pgvector schema migration`
- [ ] **2.2 Build idempotent ingestion CLI (`scripts/ingest.py`)**
  - Hosted verification is partial. PM-KISAN and Punjab CRM each have five chunks and inactive PEDA has four. Two starter rows are still pending.
  - Scope: Validate YAML with Pydantic, chunk `.md`/`.pdf` docs (300–600 tokens, deterministic chunk IDs), batch embed via Gemini (`EMBEDDING_DIM=768`), `UPSERT` into Supabase with content-hash skip logic, plus `--dry-run`, `--scheme`, `--force`.
  - Verify:
    - `pytest backend/tests/test_ingestion.py` passes (dry-run & invalid YAML checks).
    - `python scripts/ingest.py` populates 5 rows in `schemes` and chunks in `scheme_chunks`.
    - Second run skips unchanged embeddings (0 duplicate rows).
  - Commit: `feat(ingest): add idempotent yaml and doc ingestion pipeline`

---

## Phase 3 — FastAPI Endpoints & Hybrid SQL + RAG Pipeline
- [x] **3.1 FastAPI app + `/health`, `/schemes`, `/schemes/{id}/checklist`**
  - Scope: `backend/app/main.py`, CORS from `.env`, Supabase DB client (`backend/app/db.py`), read-only endpoints.
  - Verify: Start server locally; hit `/api/v1/health`, `/api/v1/schemes?lang=pa`, `/api/v1/schemes/pm-kisan/checklist?lang=pa`, and `/api/v1/schemes/bad-id/checklist` (404).
  - Commit: `feat(api): add health, schemes, and checklist endpoints`
- [x] **3.2 Gemini client (Call #1 extraction + embeddings + Call #2 grounded answer)**
  - Scope: `backend/app/providers/gemini.py` following [04-pipeline-and-providers.md](04-pipeline-and-providers.md).
  - Verify: Unit tests with mocked Gemini responses + 1 live smoke test extracting facts from a Punjabi query.
  - Commit: `feat(gemini): add extraction, embedding, and grounded generation client`
- [x] **3.3 Wire `POST /api/v1/query` (full Hybrid SQL + RAG)**
  - Scope: Connect Call #1 → merge profile → SQL `WHERE` + `extra_rules` → scoped `pgvector` search (skip if 0 eligible) → Call #2 grounded response.
  - Verify: Integration test confirms chunks from `ineligible` schemes are **never** returned; test missing-fact follow-up transition.
  - Commit: `feat(api): implement hybrid SQL and pgvector /query endpoint`
- [ ] **3.4 Add pluggable STT/TTS adapter + `/stt` & `/tts` endpoints**
  - Scope: `backend/app/providers/speech.py` (`Protocol`), `sarvam.py` (primary), `bhashini.py` (stub), graceful `503` fallback directive when `SARVAM_API_KEY` is unset.
  - Verify: With `SARVAM_API_KEY` empty, `/stt` and `/tts` return `503` with fallback hint; with key set, verify one short Punjabi round-trip.
  - Status: Sarvam and fallback responses passed verification. The BHASHINI stub remains pending.
  - Commit: `feat(speech): add Sarvam AI adapter, BHASHINI stub, and fallback endpoints`

---

## Phase 4 — Mobile-First React Frontend
- [x] **4.1 Scaffold `frontend/` (Vite + React + Tailwind + fonts)**
  - Scope: Mobile-first shell, `Noto Sans` / `Devanagari` / `Gurmukhi` fonts, i18n dictionary (`en`, `hi`, `pa`), `pks_ui_lang` & `pks_farmer_profile` `localStorage` helpers.
  - Verify: `npm run build` passes cleanly (also runs in GitHub Actions CI).
  - Commit: `feat(ui): scaffold mobile-first React frontend with i18n`
- [x] **4.2 Voice/text input & speech fallback hook**
  - Scope: Language pill toggle, big mic button (`MediaRecorder` → `/api/v1/stt` with automatic browser Web Speech API fallback), text fallback, 3 localized example chips.
  - Verify: Works with Sarvam key absent (Web Speech fallback) and with text input across `en`, `hi`, `pa`.
  - Commit: `feat(ui): add voice recording, text input, and speech fallback`
- [x] **4.3 Results view, TTS playback & follow-up missing-fact chips**
  - Scope: Grounded answer card, Play/Stop TTS button (`/api/v1/tts` → `speechSynthesis` fallback), citations toggle, Eligible vs Potentially Eligible scheme cards, one-tap missing-fact chips that re-query.
  - Verify: Answering a missing-fact chip updates `localStorage` profile and moves scheme status appropriately.
  - Commit: `feat(ui): add results view, TTS playback, and follow-up chips`
- [x] **4.4 Printable document checklist (`@media print`)**
  - Scope: Checklist view populated from `GET /api/v1/schemes/{id}/checklist`, interactive checkboxes, **"Print / Save PDF"** button, clean `@media print` CSS hiding chrome/buttons.
  - Verify: Browser print preview renders cleanly on 1 page in `en`, `hi`, and `pa`.
  - Commit: `feat(ui): add printable document checklist view`

---

## Phase 5 — End-to-End Verification & Free Deployment
- [ ] **5.1 Run golden cross-lingual Q&A smoke suite**
  - The three paddy straw examples returned the CRM closure notice and localized audio. The repeat import skipped all five chunks. Recheck a new official round and model equipment and applicant rules before enabling applications.
  - [PM-KISAN spoken checklist retest](07-test-plan.md#retest-after-the-spoken-checklist-fix) passed in three languages. Intermittent language service errors and cross-scheme coverage remain open.
  - Scope: Execute the 9 golden prompts from [07-test-plan.md](07-test-plan.md) (3 `en`, 3 `hi`, 3 `pa`) and record pass/fail notes.
  - Verify: Zero hallucinated eligibility decisions; all Gurmukhi/Devanagari outputs readable and grounded.
  - Commit: `test: add golden cross-lingual smoke test results`
- [ ] **5.2 Deploy backend (Render / HF Spaces) & frontend (Vercel / Cloudflare Pages)**
  - Scope: Set `.env` variables in hosting dashboards (never in repo), restrict `CORS_ORIGINS` to production frontend URL.
  - Verify: Open deployed URL on a phone; complete one voice query + checklist print flow end-to-end.
  - Commit: `chore(deploy): add deployment config and README setup guide`
