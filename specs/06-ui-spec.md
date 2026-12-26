# 06 — UI & UX Specification (Mobile-First)

## 1. Design Principles
- **Mobile-first** (optimized for 360px–430px Android screens common in rural Punjab).
- **Voice-first & low-literacy friendly:** Large primary microphone button (≥72px), clear icons, short text, generous tap targets (≥48px), high color contrast.
- **Zero-friction entry:** No login wall, no onboarding carousel. Land directly on language toggle + mic + example questions.
- **Fonts:** Load readable system/Google fonts supporting Latin, Devanagari (`hi`), and Gurmukhi (`pa`) — e.g., `Noto Sans` + `Noto Sans Devanagari` + `Noto Sans Gurmukhi`.

## 2. Screen States

| State | Visual & Interaction |
| --- | --- |
| **`idle`** | Language pill toggle (`EN` / `हिन्दी` / `ਪੰਜਾਬੀ`), saved profile summary bar (if `localStorage` has facts, with "Clear" button), centered 96px red mic button, text input fallback, and 3 localized tap-to-ask example chips. |
| **`recording`** | The round microphone button pulses while listening and has a live timer below it. After speech begins, about 2.5 seconds of quiet submits the question automatically. Shorter pauses keep the mic listening. Tapping the microphone again submits early, and "Cancel" discards the recording. On devices with reduced motion enabled, a steady ring marks the listening state. |
| **`processing`** | Clear localized status text (*"Understanding your question…"* → *"Checking eligible schemes…"*). Mic disabled to prevent duplicate requests. |
| **`results`** | (1) Grounded answer card that plays each new answer automatically when the browser permits it, with **Listen / Play again / Stop audio** controls and a citation expand toggle; (2) **Missing Facts** card (if any) with one-tap Yes/No/option chips that immediately re-query with updated `farmer_profile`; (3) **Eligible** and **Potentially Eligible** scheme cards with status badge, benefit summary, and **"Printable Checklist"** button. |
| **`checklist` (print view)** | Clean white page layout with scheme title, department, `verified_at` date, interactive checkboxes (for screen), and **"Print / Save PDF"** button triggering `window.print()`. Styled with `@media print` to hide nav/buttons/shadows. |
| **`error`** | Friendly localized error banner with retry button (never raw stack traces or English-only errors when in `pa`/`hi`). |

## 3. Language UX Rules
- Top-right pill toggle switches all UI chrome (`labels`, `placeholders`, `buttons`, `example queries`, `status badges`) instantly between `en`, `hi`, `pa`.
- Toggle selection persists in `localStorage` (`pks_ui_lang`).
- When Sarvam detects English, Hindi, or Punjabi in a recording, the whole interface switches to that language and remembers it. Browser speech recognition uses the selected locale, so in that fallback the interface switches if the backend detects another supported language from the transcript. For typed questions the interface keeps the selected language. The answer and TTS always use the backend's `response_language`.

## 4. `localStorage` Keys (Stateless MVP)
| Key | Content |
| --- | --- |
| `pks_ui_lang` | `"en"` \| `"hi"` \| `"pa"` |
| `pks_farmer_profile` | JSON `FarmerProfile` object |

A visible **"Reset Profile"** button clears `pks_farmer_profile` cleanly so a shared family phone can check eligibility for another farmer.

## 5. Audio Fallback Flow in Frontend
1. **STT:** If backend is configured with Sarvam AI, record via `MediaRecorder` and upload to `POST /api/v1/stt`. If it returns `503` (`fallback: "browser_web_speech"`), automatically use `SpeechRecognition` / `webkitSpeechRecognition` on subsequent/fallback attempts.
2. **TTS:** Request `POST /api/v1/tts`. If it returns audio, play via HTML5 `<audio>`. If it returns `503` (`fallback: "browser_speech_synthesis"`), fall back to `window.speechSynthesis` selecting matching locale (`pa-IN`, `hi-IN`, `en-IN`).

## 6. Color & Status Semantics
- **Eligible:** Green badge (`#15803d` text / light green background) + check icon.
- **Potentially Eligible:** Amber badge (`#b45309` text / light amber background) + help icon (*"Confirm X details"*).
- **Primary Action (Mic):** Warm agricultural green (`#166534`) with clear active pulse state.
