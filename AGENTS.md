# Project: Punjab Kisan Sahayak

Voice-first, cross-lingual assistant helping rural farmers in Punjab discover and apply for government schemes in **English, Hindi, and Punjabi**.

## Architecture (Hybrid SQL + RAG)
- **Offline ingestion:** Scheme PDFs/guidelines split into (1) verified structured eligibility rows in PostgreSQL and (2) text chunks with embeddings in `pgvector`.
- **Online query pipeline:** Voice (STT) -> LLM extracts structured JSON facts -> deterministic SQL `WHERE` clause filters eligible schemes -> `pgvector` retrieves top relevant chunks only from eligible schemes -> LLM generates grounded answer in user's language -> Voice (TTS) + printable document checklist.
- **Core rule:** Never let the LLM guess eligibility; always enforce eligibility rules with SQL queries.

## Zero-Cost Student Tech Stack (Do NOT introduce paid services)
- **Frontend:** React (Vite) + Tailwind CSS (mobile-first, browser `MediaRecorder` API)
- **Backend:** Python (FastAPI)
- **Database & Vector Store:** Supabase free tier (PostgreSQL + `pgvector`)
- **LLM & Embeddings:** Gemini API free tier (Google AI Studio)
- **Speech (STT/TTS):** Sarvam AI (free starter credits) / BHASHINI API; support browser Web Speech API or `edge-tts` as free local testing fallbacks.
- **Hosting target:** Vercel/Cloudflare Pages (frontend) + Render/Hugging Face Spaces (backend).

## Scope (MVP)
- **Target users:** Farmers in Punjab.
- **Languages:** English (`en`), Hindi (`hi`), Punjabi (`pa`).
- **Starter schemes:** PM-KISAN, Punjab CRM (Crop Residue Management) Subsidy, Punjab Crop Diversification Programme, PM-KUSUM Component B (PEDA standalone solar pumps), Micro-Irrigation Subsidy.

## Engineering Rules
- Always keep secrets/API keys in `.env` (never hardcode keys or commit `.env`).
- For each step, explain what is changing, why it matters, and how it will be implemented and verified.
- Before any commit or push, summarize the exact changes and the checks for sensitive material. Wait for the developer to review and approve the commit and push.
- Prefer clean, minimal dependencies and small, testable modules.
- When updating database tables, keep structured eligibility columns in `schemes` and vector embeddings in `scheme_chunks` (`pgvector` HNSW cosine index).
