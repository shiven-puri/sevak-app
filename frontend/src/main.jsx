import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { askQuestion } from './api.js'
import { Checklist } from './Checklist.jsx'
import { copy, languages } from './i18n.js'
import { Results } from './Results.jsx'
import { clearFarmerProfile, readFarmerProfile, readLanguage, saveFarmerProfile, saveLanguage } from './storage.js'
import { useAnswerAudio } from './useAnswerAudio.js'
import { useVoiceInput } from './useVoiceInput.js'
import './styles.css'

function App() {
  const [language, setLanguage] = useState(readLanguage)
  const [profile, setProfile] = useState(readFarmerProfile)
  const [question, setQuestion] = useState('')
  const [result, setResult] = useState(null)
  const [checklistScheme, setChecklistScheme] = useState(null)
  const [queryError, setQueryError] = useState(null)
  const [asking, setAsking] = useState(false)
  const requestPending = useRef(false)
  const audio = useAnswerAudio(result)
  const text = copy[language]
  const hasProfile = profile && Object.values(profile).some((value) => (
    value !== null && (!Array.isArray(value) || value.length > 0)
  ))

  useEffect(() => {
    document.documentElement.lang = language
    document.title = text.title
  }, [language, text.title])

  function changeLanguage(code) {
    if (!Object.hasOwn(copy, code)) return
    setLanguage(code)
    saveLanguage(code)
  }

  async function submitQuestion(value, requestLanguage = language, { facts = profile, followUp = false, useAnswerLanguage = false } = {}) {
    const trimmed = value.trim()
    if (!trimmed || requestPending.current) return
    if (trimmed.length > 3000) return setQueryError('INVALID_INPUT')

    requestPending.current = true
    voice.clearError()
    audio.stop()
    setQuestion(trimmed)
    setAsking(true)
    setQueryError(null)
    if (!followUp) setResult(null)
    try {
      const answer = await askQuestion(trimmed, requestLanguage, facts)
      if (useAnswerLanguage) changeLanguage(answer.response_language)
      setResult({ ...answer, submittedQuestion: trimmed })
      setProfile(answer.farmer_profile)
      saveFarmerProfile(answer.farmer_profile)
    } catch (failure) {
      setQueryError(failure.code || 'requestFailed')
    } finally {
      requestPending.current = false
      setAsking(false)
    }
  }

  const voice = useVoiceInput(language, (transcript, recordingLanguage, detectedLanguage) => {
    if (Object.hasOwn(copy, detectedLanguage)) {
      changeLanguage(detectedLanguage)
      return submitQuestion(transcript, detectedLanguage)
    }
    // Browser speech recognition uses the selected locale rather than returning a language code.
    return submitQuestion(transcript, recordingLanguage, { useAnswerLanguage: true })
  })
  const busy = asking || voice.phase !== 'idle'
  const listening = voice.phase === 'recording'
  const error = queryError || voice.error

  function answerFollowUp(fact, value) {
    const { submittedQuestion, response_language: answerLanguage, farmer_profile: priorFacts } = result
    if (fact.type === 'text') {
      return submitQuestion(`${submittedQuestion}\n${fact.prompt} ${value}`, answerLanguage, { facts: priorFacts, followUp: true })
    }
    return submitQuestion(submittedQuestion, answerLanguage, { facts: { ...priorFacts, [fact.field]: value }, followUp: true })
  }

  return (
    <div className="mx-auto max-w-4xl px-4 pb-12 sm:px-8">
      <header className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:py-7">
        <p className="text-lg font-bold text-[#164a33]">{text.title}</p>
        <div role="group" aria-label={text.languageLabel}
          className="flex w-fit max-w-full gap-1 rounded-full border border-[#ccd8ca] bg-white p-1">
          {languages.map(({ code, label }) => (
            <button key={code} type="button" lang={code} aria-pressed={language === code} disabled={busy}
              onClick={() => changeLanguage(code)}
              className="min-h-12 cursor-pointer rounded-full px-3 text-base font-semibold text-[#164a33] hover:bg-[#e5eee1] aria-pressed:bg-[#165637] aria-pressed:text-white aria-pressed:hover:bg-[#10442b] sm:px-4">
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="space-y-7 sm:space-y-9">
        <section className="welcome rounded-3xl bg-[#143b2b] px-6 py-9 text-[#fcfbef] sm:px-12 sm:py-14">
          <h1 className="max-w-xl text-3xl leading-snug font-bold sm:text-5xl sm:leading-tight">{text.heading}</h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-[#e2ebd9] sm:text-lg">{text.introduction}</p>
        </section>

        {hasProfile && (
          <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ccd8ca] bg-white px-4 py-2">
            <p>{text.savedProfile}</p>
            <button type="button" disabled={busy} className="min-h-12 cursor-pointer px-2 font-semibold text-[#165637] underline"
              onClick={() => {
                if (!clearFarmerProfile()) return
                audio.stop()
                setProfile(null)
                setResult(null)
              }}>
              {text.resetProfile}
            </button>
          </section>
        )}

        <section className="rounded-2xl border border-[#d8dfd1] bg-white p-4 sm:p-6">
          <div className="mb-5 flex flex-col items-center gap-4 text-center">
            <button type="button" className="mic-button" data-listening={listening}
              aria-label={listening ? text.stop : text.record} disabled={busy && !listening}
              onClick={() => {
                if (listening) return voice.stop()
                audio.stop()
                setQueryError(null)
                void voice.start()
              }}>
              <span className="mic-icon" aria-hidden="true"><span /></span>
            </button>
            <div className="min-w-0">
              <p className="text-[#365442]" role="status">
                {asking ? text.asking : text.voiceStatus[voice.phase] || text.record}
              </p>
              {voice.phase !== 'idle' && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {listening && (
                    <span role="timer" aria-live="off" className="tabular-nums">
                      0:{String(voice.elapsed).padStart(2, '0')}
                    </span>
                  )}
                  <button type="button" className="min-h-12 cursor-pointer px-2 font-semibold text-[#165637] underline"
                    onClick={voice.cancel}>{text.cancel}</button>
                </div>
              )}
            </div>
          </div>
          {voice.interim && <p className="mb-4 text-[#365442]">{voice.interim}</p>}
          <form onSubmit={(event) => { event.preventDefault(); void submitQuestion(question) }}>
            <label htmlFor="question" className="mb-2 block text-lg font-bold">{text.questionLabel}</label>
            <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-start">
              <textarea id="question" value={question} onChange={(event) => setQuestion(event.target.value)}
                placeholder={text.questionPlaceholder} disabled={busy} maxLength={3000} rows={2}
                className="min-w-0 flex-1 resize-y rounded-xl border border-[#9eae9e] bg-[#fbfcf8] px-3 py-3 text-base" />
              <button type="submit" disabled={busy || !question.trim()}
                className="min-h-12 rounded-xl bg-[#165637] px-6 font-bold text-white enabled:cursor-pointer enabled:hover:bg-[#10442b] disabled:opacity-50">
                {text.submit}
              </button>
            </div>
          </form>
          {error && <p role="alert" className="mt-3 text-[#8b2b23]">{text.errors[error] || text.errors.requestFailed}</p>}
        </section>

        {result && (
          <Results result={result} text={text} audio={audio} busy={busy} onFollowUp={answerFollowUp}
            onChecklist={(scheme) => {
              audio.stop()
              setChecklistScheme(scheme)
            }} />
        )}
        {checklistScheme && (
          <Checklist scheme={checklistScheme} language={language} text={text.checklist}
            onClose={() => setChecklistScheme(null)} />
        )}
        <section aria-labelledby="examples-heading">
          <h2 id="examples-heading" className="mb-3 text-xl font-bold text-[#143b2b]">{text.examplesHeading}</h2>
          <ul className="grid gap-3 sm:grid-cols-3">
            {text.examples.map((example) => (
              <li key={example}>
                <button type="button" disabled={busy} onClick={() => void submitQuestion(example)}
                  className="h-full w-full rounded-xl border border-[#c9d8c8] bg-white px-4 py-4 text-left leading-relaxed enabled:cursor-pointer enabled:hover:bg-[#e5eee1] disabled:opacity-60">
                  {example}
                </button>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  )
}

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)
