import { StrictMode, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { askQuestion, getChecklist, getInterviewHelp, matchInterviewReply } from './api.js'
import { Checklist } from './Checklist.jsx'
import { completedChecklist, createChecklistPdf } from './checklistDownload.js'
import { copy, languages } from './i18n.js'
import { applyReply, currentQuestion, pendingPrompts, reviewReplies } from './interview.js'
import { Results } from './Results.jsx'
import { clearFarmerProfile, readFarmerProfile, readLanguage, saveFarmerProfile, saveLanguage } from './storage.js'
import { asksForExplanation, isShortConfirmation, isStopReply, needsGuidance, spokenChoice } from './spokenReply.js'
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
  const [voiceTarget, setVoiceTarget] = useState(null)
  const voicePanel = useRef(null)
  const requestPending = useRef(false)
  const retryRequest = useRef(null)
  const [progress, setProgress] = useState({ answers: {}, step: 0 })
  const [prompting, setPrompting] = useState(false)
  const handsFree = useRef(false)
  const [promptMode, setPromptMode] = useState(null)
  const retryPrompt = promptMode?.kind === 'retry'
  const explaining = promptMode?.kind === 'explain'
  const fact = currentQuestion(result, progress)
  const guidance = promptMode?.message || (explaining && fact?.explanation)
  const speech = useMemo(() => {
    if (result?.download) {
      const { ready, instruction } = copy[result.response_language].checklist
      return { response_language: result.response_language, answer: [result.answer, ready, instruction].join(' ') }
    }
    if (!prompting || !result) return result
    const next = currentQuestion(result, progress)
    if (!next) return null
    const labels = next.options.map((option) => option.label).join(', ')
    const messages = copy[result.response_language]
    if (promptMode?.kind === 'help') {
      return { answer: promptMode.prompt, response_language: result.response_language }
    }
    if (explaining) {
      const question = next.field === 'confirmReplies' ? next.prompt : ''
      return {
        answer: [next.explanation, question, next.type === 'boolean' && !question ? messages.sayYesNo : ''].filter(Boolean).join(' '),
        response_language: result.response_language,
      }
    }
    const first = !progress.step && !Object.keys(progress.answers).length
    const hint = first && result.request.voice && !progress.review && next.type === 'boolean' ? messages.voiceIntro : ''
    const retry = retryPrompt ? messages.errors.confirmVoiceReply : ''
    const choices = next.type === 'boolean' ? messages.sayYesNo : labels
    const allowDetails = next.field === 'crm_machine' || (next.field.startsWith('pm_kisan_') && !retryPrompt)
    return {
      answer: [retry || hint, next.prompt, allowDetails ? '' : choices].filter(Boolean).join(' '),
      response_language: result.response_language,
    }
  }, [result, progress, prompting, promptMode])
  const audio = useAnswerAudio(speech, () => {
    if (!fact || document.hidden) return
    if (!prompting) setPrompting(true)
    else if (handsFree.current) startVoice(fact)
  })
  const text = copy[language]
  useEffect(() => {
    const url = result?.download?.url
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [result])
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

  async function sendQuestion(request) {
    if (!request.query || requestPending.current) return
    if (request.query.length > 3000) return setQueryError('INVALID_INPUT')

    requestPending.current = true
    retryRequest.current = request
    voice.clearError()
    audio.stop()
    setAsking(true)
    setQueryError(null)
    try {
      const answer = await askQuestion(request.query, request.language, request.profile, request)
      const scheme = completedChecklist(answer, request)
      let download = null
      if (scheme) {
        try {
          const sheet = await getChecklist(scheme.id, answer.response_language, AbortSignal.timeout(8000))
          if (sheet.documents.length) {
            const file = await createChecklistPdf(sheet, answer.response_language)
            download = { scheme, url: URL.createObjectURL(file) }
          }
        } catch {
          // Keep the eligibility answer and existing print dialog usable if PDF creation fails.
        }
      }
      if (request.autoLanguage) changeLanguage(answer.response_language)
      setProgress({ answers: {}, step: 0 })
      setPrompting(Boolean(answer.missing_facts?.length) && (!answer.answer || request.continueInterview))
      const unresolved = request.replyField && answer.missing_facts?.some((item) => item.field === request.replyField)
      handsFree.current = Boolean(request.voice) && !unresolved
      setPromptMode(null)
      setResult({ ...answer, request, download })
      setProfile(answer.farmer_profile)
      saveFarmerProfile(answer.farmer_profile)
      if (request.clearInput) setQuestion('')
    } catch (failure) {
      setQueryError(failure.code || 'requestFailed')
    } finally {
      requestPending.current = false
      setAsking(false)
    }
  }

  function submitQuestion(value, { fresh = false, inputLanguage = language, responseLanguage, autoLanguage, fact, spoken = false } = {}) {
    const context = !fresh && result ? {
      question: (result.normalized_query_en || result.request.query).slice(0, 3000),
      answer: result.answer.slice(0, 3000),
      follow_up: fact?.prompt,
      scheme_id: result.closed_scheme?.id,
    } : undefined
    return sendQuestion({
      query: value.trim(), language: inputLanguage, profile: { ...profile, ...progress.answers },
      context, autoLanguage, clearInput: true, voice: spoken, continueInterview: Boolean(fact), replyField: fact?.field,
      responseLanguage: responseLanguage ?? (!fresh && !autoLanguage ? result?.request.responseLanguage : undefined),
    })
  }

  function repeatAnswer(code) {
    return sendQuestion({
      ...result.request, language: code, responseLanguage: code, profile: { ...result.farmer_profile, ...progress.answers },
      autoLanguage: false, clearInput: false,
    })
  }

  function selectLanguage(code) {
    changeLanguage(code)
    if (result && result.response_language !== code) void repeatAnswer(code)
  }

  async function interpretReply(transcript) {
    const prompts = pendingPrompts(result, progress)
    setAsking(true)
    try {
      const replies = await matchInterviewReply(transcript, prompts)
      const review = reviewReplies(result.response_language, prompts, replies)
      if (review) {
        setPromptMode(null)
        setProgress({ ...progress, review })
        setPrompting(true)
        return
      }
    } catch {
      // The existing one-question voice and tap controls work without Gemini.
    } finally {
      setAsking(false)
    }
    retryVoiceReply()
  }

  function retryVoiceReply() {
    setQueryError('confirmVoiceReply')
    if (!retryPrompt) {
      setPromptMode({ kind: 'retry' })
      setPrompting(true)
    }
  }

  function explainQuestion(spoken) {
    setQueryError(null)
    voice.clearError()
    handsFree.current = spoken
    setPrompting(true)
    // A fresh request also replays the explanation if the user asks twice.
    setPromptMode({ kind: 'explain' })
  }

  async function guideInterview(transcript, spoken) {
    // Only change the prompt. Guidance never supplies a fact or submits a scheme query.
    audio.stop()
    voice.clearError()
    setQueryError(null)
    setAsking(true)
    handsFree.current = spoken
    try {
      const previous = promptMode?.kind === 'help' ? promptMode : null
      const { message } = await getInterviewHelp(fact, result.response_language, transcript, previous)
      // A yes/no reply must always refer to the exact rule we asked about.
      const prompt = fact.type === 'boolean' ? message + ' ' + fact.prompt : message
      setPromptMode({ kind: 'help', transcript, message, prompt })
      setPrompting(true)
    } catch {
      explainQuestion(spoken)
    } finally {
      setAsking(false)
    }
  }

  function handleInterviewInput(target, transcript, spoken) {
    const choice = spokenChoice(target, transcript)
    if (needsGuidance(transcript)) void guideInterview(transcript, spoken)
    else if (choice !== undefined) void answerFollowUp(target, choice, spoken)
    else if (target.type === 'select' && (spoken || promptMode?.kind === 'help' || asksForExplanation(transcript))) {
      void guideInterview(transcript, spoken)
    } else if (target.explanation && asksForExplanation(transcript)) explainQuestion(spoken)
    else return false
    return true
  }

  const voice = useVoiceInput(language, (transcript, recordingLanguage, detectedLanguage, target) => {
    if (target) {
      if (isStopReply(transcript)) {
        handsFree.current = false
        return
      }
      if (handleInterviewInput(target, transcript, true)) return
      if (target.field.startsWith('pm_kisan_') && transcript.trim().split(/\s+/).length > 1) {
        return interpretReply(transcript)
      }
      if (target.options.length || isShortConfirmation(transcript)) return retryVoiceReply()
      return submitQuestion(transcript, {
        fact: target, inputLanguage: recordingLanguage, responseLanguage: recordingLanguage, spoken: true,
      })
    }
    const detected = Object.hasOwn(copy, detectedLanguage)
    if (detected) changeLanguage(detectedLanguage)
    const replyLanguage = detected ? detectedLanguage : recordingLanguage
    return submitQuestion(transcript, {
      inputLanguage: replyLanguage, responseLanguage: detected ? replyLanguage : undefined,
      autoLanguage: !detected, spoken: true,
    })
  })
  const busy = asking || voice.phase !== 'idle'
  const listening = voice.phase === 'recording'
  const error = queryError || voice.error

  function answerFollowUp(fact, value, spoken = false) {
    const answerLanguage = result.response_language
    audio.stop()
    voice.clearError()
    setQueryError(null)
    // Clearing help before the next question arrives would replay the old prompt
    // and reopen its microphone while the request is still pending.
    if (fact.field === 'crm_machine' || fact.field === 'crm_variant') {
      // Equipment belongs to this conversation, never to a saved farmer profile.
      return sendQuestion({
        query: fact.options.find(option => option.value === value).label, crmMachine: value,
        context: { scheme_id: 'punjab-crm', question: 'Punjab CRM', answer: result.answer, follow_up: fact.prompt },
        language: answerLanguage, responseLanguage: answerLanguage, profile: result.farmer_profile,
        continueInterview: true, replyField: fact.field, voice: spoken, clearInput: true,
      })
    }
    if (fact.type === 'text' && !spoken) {
      if (needsGuidance(value)) return guideInterview(value, false)
      return submitQuestion(value, { fact, inputLanguage: answerLanguage, responseLanguage: answerLanguage })
    }
    const next = applyReply(result, progress, fact, value)
    const local = fact.step !== undefined || progress.review || value === 'PB'
    if (local && !Object.values(next.answers).includes(false) && currentQuestion(result, next)) {
      setPromptMode(null)
      setProgress(next)
      handsFree.current = spoken
      setPrompting(true)
      return
    }
    return sendQuestion({
      ...result.request, language: answerLanguage, responseLanguage: answerLanguage,
      continueInterview: true, replyField: fact.field,
      profile: { ...result.farmer_profile, ...next.answers }, autoLanguage: false, clearInput: false, voice: spoken,
    })
  }

  function startVoice(target = null) {
    audio.stop()
    setQueryError(null)
    setVoiceTarget(target)
    if (target) {
      handsFree.current = true
      voicePanel.current?.scrollIntoView({ block: 'center' })
    }
    void voice.start(target, target ? result.response_language : language)
  }

  function resetConversation() {
    audio.stop()
    voice.clearError()
    retryRequest.current = null
    setProgress({ answers: {}, step: 0 })
    setPrompting(false)
    handsFree.current = false
    setPromptMode(null)
    setResult(null)
    setQuestion('')
    setQueryError(null)
  }

  return (
    <div className="mx-auto max-w-4xl px-4 pb-12 sm:px-8">
      <header className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:py-7">
        <p className="text-lg font-bold text-[#164a33]">{text.title}</p>
        <div role="group" aria-label={text.languageLabel}
          className="flex w-fit max-w-full gap-1 rounded-full border border-[#ccd8ca] bg-white p-1">
          {languages.map(({ code, label }) => (
            <button key={code} type="button" lang={code} aria-pressed={language === code} disabled={busy}
              onClick={() => selectLanguage(code)}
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
                setProfile(null)
                resetConversation()
              }}>
              {text.resetProfile}
            </button>
          </section>
        )}

        <section ref={voicePanel} className="rounded-2xl border border-[#d8dfd1] bg-white p-4 sm:p-6">
          <div className="mb-5 flex flex-col items-center gap-4 text-center">
            <button type="button" className="mic-button" data-listening={listening}
              aria-label={listening ? text.stop : text.record} disabled={busy && !listening}
              onClick={() => {
                if (listening) return voice.stop()
                startVoice(prompting ? fact : null)
              }}>
              <span className="mic-icon" aria-hidden="true"><span /></span>
            </button>
            <div className="min-w-0">
              <p className="text-[#365442]" role="status">
                {asking ? text.asking : text.voiceStatus[voice.phase] || text.record}
              </p>
              {voiceTarget && voice.phase !== 'idle' && (
                <p data-result-language lang={result.response_language} className="mt-2">{promptMode?.prompt || guidance || voiceTarget.prompt}</p>
              )}
              {voice.phase !== 'idle' && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {listening && (
                    <span role="timer" aria-live="off" className="tabular-nums">
                      0:{String(voice.elapsed).padStart(2, '0')}
                    </span>
                  )}
                  <button type="button" className="min-h-12 cursor-pointer px-2 font-semibold text-[#165637] underline"
                    onClick={() => { handsFree.current = false; voice.cancel() }}>{text.cancel}</button>
                </div>
              )}
            </div>
          </div>
          {voice.interim && <p className="mb-4 text-[#365442]">{voice.interim}</p>}
          <form onSubmit={(event) => {
            event.preventDefault()
            if (fact && handleInterviewInput(fact, question, false)) {
              setQuestion('')
              return
            }
            void submitQuestion(question)
          }}>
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
          {['requestFailed', 'DB_UNAVAILABLE', 'LLM_UNAVAILABLE', 'RATE_LIMITED'].includes(queryError) && retryRequest.current && (
            <button type="button" disabled={busy} className="min-h-12 cursor-pointer font-semibold underline"
              onClick={() => void sendQuestion(retryRequest.current)}>{text.retry}</button>
          )}
          {result && (
            <button type="button" disabled={busy} className="mt-2 min-h-12 cursor-pointer font-semibold underline"
              onClick={resetConversation}>{text.newConversation}</button>
          )}
        </section>

        {result && (
          <Results result={result} text={text} audio={audio} busy={busy} onFollowUp={answerFollowUp}
            fact={fact} prompting={prompting} guidance={guidance} onExplain={() => explainQuestion(false)}
            onReplay={() => { handsFree.current = false; setPromptMode(null); setPrompting(false) }}
            onVoiceReply={startVoice} onRetryAnswer={() => void repeatAnswer(result.response_language)}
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
                <button type="button" disabled={busy} onClick={() => void submitQuestion(example, { fresh: true })}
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
