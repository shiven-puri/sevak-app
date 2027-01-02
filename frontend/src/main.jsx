import { StrictMode, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { askQuestion, getChecklist, getInterviewHelp, matchInterviewReply, recallConversation } from './api.js'
import { Checklist } from './Checklist.jsx'
import { completedChecklist, createChecklistPdf } from './checklistDownload.js'
import { asksAboutFit, asksForRecall, followUpMachine, guidanceHistory, machineGuidance, readConversation, saveConversation } from './conversation.js'
import { copy, languages } from './i18n.js'
import { applyReply, currentQuestion, pendingPrompts, reviewReplies, switchInterviewLanguage, translateProgress } from './interview.js'
import { Results } from './Results.jsx'
import { SchemeGuide, useSchemeGuide } from './SchemeGuide.jsx'
import { clearFarmerProfile, readFarmerProfile, readLanguage, saveFarmerProfile, saveLanguage } from './storage.js'
import { asksForExplanation, baleShape, confirmedMachine, isShortConfirmation, isStopReply, machineProposal, needsGuidance, spokenChoice } from './spokenReply.js'
import { useAnswerAudio } from './useAnswerAudio.js'
import { useVoiceInput } from './useVoiceInput.js'
import './styles.css'

const tabStorage = () => window.sessionStorage

function App() {
  const [language, setLanguage] = useState(readLanguage)
  const [profile, setProfile] = useState(readFarmerProfile)
  const [question, setQuestion] = useState('')
  const [restored, setRestored] = useState(() => readConversation(tabStorage, profile))
  const history = useRef(restored?.history ?? [])
  const pendingTurn = useRef(null)
  const [result, setResult] = useState(restored?.result ?? null)
  const [checklistScheme, setChecklistScheme] = useState(null)
  const [queryError, setQueryError] = useState(null)
  const [asking, setAsking] = useState(false)
  const [voiceTarget, setVoiceTarget] = useState(null)
  const voicePanel = useRef(null)
  const requestPending = useRef(false)
  const retryRequest = useRef(null)
  const [progress, setProgress] = useState(restored?.progress ?? { answers: {}, step: 0 })
  const [prompting, setPrompting] = useState(Boolean(restored?.result.missing_facts.length))
  const handsFree = useRef(false)
  const [promptMode, setPromptMode] = useState(restored?.promptMode ?? null)
  const retryPrompt = promptMode?.kind === 'retry'
  const explaining = promptMode?.kind === 'explain'
  const fact = currentQuestion(result, progress)
  const guidance = promptMode?.message || (explaining && fact?.explanation)
  const recall = promptMode?.kind === 'recall' ? promptMode : null
  const home = !result && !recall
  const directory = useSchemeGuide(home ? language : null)
  const speech = useMemo(() => {
    if (recall) return recall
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
    const allowDetails = next.baler || next.field === 'crm_machine' || (next.field.startsWith('pm_kisan_') && !retryPrompt)
    return {
      answer: [retry || hint, next.prompt, allowDetails ? '' : choices].filter(Boolean).join(' '),
      response_language: result.response_language,
    }
  }, [result, progress, prompting, promptMode])
  const audio = useAnswerAudio(speech, () => {
    if (!fact || document.hidden) return
    if (!prompting) setPrompting(true)
    else if (handsFree.current) startVoice(fact)
  }, { restored: Boolean(restored) })
  const text = copy[language]

  function handleConversation(input, spoken, code = language) {
    const machine = followUpMachine(result, fact, input)
    if (!machine && !asksForRecall(input)) return false
    void answerConversation(input, spoken, Object.hasOwn(copy, code) ? code : language, machine)
    return true
  }

  async function answerConversation(input, spoken, code, machine) {
    if (code !== language) changeLanguage(code)
    audio.stop()
    voice.clearError()
    setQueryError(null)
    setQuestion('')
    setAsking(true)
    let message
    try {
      if (history.current.length) {
        const response = await recallConversation(code, input, guidanceHistory(history.current), machine)
        if (response.new_topic && !asksAboutFit(input)) {
          // Only the original farmer request can enter the normal scheme pipeline.
          return await submitQuestion(input, { spoken, inputLanguage: code, responseLanguage: code })
        }
        message = response.new_topic ? machineGuidance(code, input) : response.message
      } else {
        message = {
          en: 'I have no earlier messages in this conversation. Could you tell me again?',
          hi: 'इस बातचीत में कोई पिछला संदेश नहीं है। क्या आप फिर से बताएँगे?',
          pa: 'ਇਸ ਗੱਲਬਾਤ ਵਿੱਚ ਕੋਈ ਪਿਛਲਾ ਸੁਨੇਹਾ ਨਹੀਂ ਹੈ। ਕੀ ਤੁਸੀਂ ਦੁਬਾਰਾ ਦੱਸੋਗੇ?',
        }[code]
      }
    } catch {
      message = copy[code].errors.LLM_UNAVAILABLE
    } finally {
      setAsking(false)
    }
    handsFree.current = spoken && Boolean(fact)
    setPrompting(Boolean(fact))
    if (fact) {
      // Keep the active question explicit so the next reply still answers it.
      setPromptMode({ kind: 'help', message, prompt: message + ' ' + fact.prompt })
    } else {
      setPromptMode({ kind: 'recall', input, machine, answer: message, response_language: code })
    }
  }

  function beginTurn(input) {
    pendingTurn.current = { farmer: input.trim(), result }
  }

  function askExample(input) {
    beginTurn(input)
    void submitQuestion(input, { fresh: true, responseLanguage: language })
  }

  // Pair a real input with its completed response once, even across audio replays.
  useEffect(() => {
    if (!result || asking || (queryError && queryError !== 'confirmVoiceReply')) return
    const turn = pendingTurn.current
    if (turn?.farmer) {
      const assistant = [
        turn.result !== result && result.answer,
        recall || (prompting && promptMode) ? speech?.answer : fact?.prompt,
      ].filter(Boolean).join(' ')
      if (assistant) history.current.push({ farmer: turn.farmer, assistant })
      pendingTurn.current = null
    }
    saveConversation(tabStorage, { history: history.current, result, progress, promptMode })
  }, [result, progress, promptMode, asking, queryError, prompting, speech, fact?.prompt])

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

  async function selectLanguage(code) {
    if (fact && result.response_language !== code) {
      audio.stop()
      voice.cancel()
      setVoiceTarget(null)
      voice.clearError()
      setQueryError(null)
      try {
        let source = result
        if (!result.interview_translations?.[code]) {
          // Upgrade a session opened before the API provided translated interview views.
          setAsking(true)
          const request = result.request
          const fresh = await askQuestion(request.query, request.language, request.profile, {
            ...request, responseLanguage: result.response_language,
          })
          source = { ...result, interview_translations: fresh.interview_translations }
        }
        const translated = switchInterviewLanguage(source, code)
        const next = translateProgress(progress, code)
        const target = currentQuestion(translated, next)
        let mode = promptMode
        if (mode?.kind === 'help') {
          const option = target.options.find(item => item.value === mode.proposedMachine)
          // Keep free-form replies in guidance mode. The original explanation remains in history.
          mode = option
            ? machineProposal(target, { proposed_machine: option.label, message: '' }, code)
            : { kind: 'help', prompt: target.prompt }
        }
        setProgress(next)
        setResult(translated)
        setPromptMode(mode)
        setPrompting(true)
        changeLanguage(code)
      } catch {
        retryRequest.current = null
        setQueryError('requestFailed')
      } finally {
        setAsking(false)
      }
      return
    }
    changeLanguage(code)
    if (recall?.input) return void answerConversation(recall.input, false, code, recall.machine)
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
    let message
    try {
      const reply = await getInterviewHelp(fact, result.response_language, transcript, guidanceHistory(history.current))
      const proposal = machineProposal(fact, reply, result.response_language)
      if (proposal) {
        setPromptMode(proposal)
        setPrompting(true)
        return
      }
      message = reply.message
    } catch {
      if (fact.field !== 'crm_machine') return explainQuestion(spoken)
    } finally {
      setAsking(false)
    }
    if (fact.field === 'crm_machine') {
      message = machineGuidance(result.response_language, transcript, guidance, message, history.current)
    }
    // A yes/no reply must always refer to the exact rule we asked about.
    const prompt = fact.type === 'boolean' ? message + ' ' + fact.prompt : message
    setPromptMode({ kind: 'help', message, prompt })
    setPrompting(true)
  }

  function handleInterviewInput(target, transcript, spoken) {
    const confirmed = confirmedMachine(target, promptMode, transcript)
    if (confirmed === false) {
      audio.stop()
      setQueryError(null)
      handsFree.current = spoken
      const prompt = {
        en: 'Okay, I’ve left that unselected. What would you like to do with the straw instead?',
        hi: 'ठीक है, वह मशीन नहीं चुनी गई। आप पराली के साथ क्या करना चाहेंगे?',
        pa: 'ਠੀਕ ਹੈ, ਉਹ ਮਸ਼ੀਨ ਨਹੀਂ ਚੁਣੀ। ਤੁਸੀਂ ਪਰਾਲੀ ਨਾਲ ਕੀ ਕਰਨਾ ਚਾਹੁੰਦੇ ਹੋ?',
      }[result.response_language]
      setPromptMode({ kind: 'help', message: prompt, prompt })
      return true
    }
    if (confirmed) {
      void answerFollowUp(target, confirmed, spoken)
      return true
    }
    const choice = spokenChoice(target, transcript)
    const shape = target.baler && baleShape(transcript)
    if (shape) {
      audio.stop()
      setQueryError(null)
      setPromptMode(null)
      handsFree.current = spoken
      setProgress({ ...progress, baleShape: shape })
      setPrompting(true)
      return true
    }
    if (target.baler && /^(?:baler|bailer|baylor|बेलर|ਬੇਲਰ)[.!।]?$/i.test(transcript.trim())) {
      explainQuestion(spoken)
      return true
    }
    if (needsGuidance(transcript)) void guideInterview(transcript, spoken)
    else if (choice !== undefined) void answerFollowUp(target, choice, spoken)
    else if (target.type === 'select' && (spoken || promptMode?.kind === 'help' || asksForExplanation(transcript))) {
      void guideInterview(transcript, spoken)
    } else if (target.explanation && asksForExplanation(transcript)) explainQuestion(spoken)
    else return false
    return true
  }

  const voice = useVoiceInput(language, (transcript, recordingLanguage, detectedLanguage, target) => {
    if (!target || !isStopReply(transcript)) beginTurn(transcript)
    if (handleConversation(transcript, true, fact ? result.response_language : detectedLanguage || recordingLanguage)) return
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
    pendingTurn.current = null
    history.current = []
    setRestored(null)
    saveConversation(tabStorage, null)
    setVoiceTarget(null)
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
            <button key={code} type="button" lang={code} aria-pressed={language === code}
              disabled={busy && !(fact && listening)}
              onClick={() => selectLanguage(code)}
              className="min-h-12 cursor-pointer rounded-full px-3 text-base font-semibold text-[#164a33] hover:bg-[#e5eee1] aria-pressed:bg-[#165637] aria-pressed:text-white aria-pressed:hover:bg-[#10442b] sm:px-4">
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="space-y-7 sm:space-y-9">
        {home ? <SchemeGuide language={language} directory={directory} busy={busy} onAsk={askExample} /> :
        <section className="welcome rounded-3xl bg-[#143b2b] px-6 py-9 text-[#fcfbef] sm:px-12 sm:py-14">
          <h1 className="max-w-xl text-3xl leading-snug font-bold sm:text-5xl sm:leading-tight">{text.heading}</h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-[#e2ebd9] sm:text-lg">{text.introduction}</p>
        </section>}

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
            beginTurn(question)
            if (handleConversation(question, false)) return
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
          {(result || recall) && (
            <button type="button" disabled={busy} className="mt-2 min-h-12 cursor-pointer font-semibold underline"
              onClick={resetConversation}>{text.newConversation}</button>
          )}
        </section>

        {recall && result && (
          <button type="button" disabled={busy} className="min-h-12 font-semibold underline"
            onClick={() => setPromptMode(null)}>
            {{ en: 'Back to previous answer', hi: 'पिछले जवाब पर लौटें', pa: 'ਪਿਛਲੇ ਜਵਾਬ ਤੇ ਵਾਪਸ ਜਾਓ' }[language]}
          </button>
        )}
        {(result || recall) && (
          <Results result={recall || result} text={text} audio={audio} busy={busy} onFollowUp={(item, value) => {
              beginTurn(item.options.find(option => option.value === value)?.label ?? String(value))
              void answerFollowUp(item, value)
            }}
            fact={fact} prompting={prompting} guidance={guidance} onExplain={() => { beginTurn(text.explain); explainQuestion(false) }}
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
        {home && directory.examples?.length > 0 && <section aria-labelledby="examples-heading">
          <h2 id="examples-heading" className="mb-3 text-xl font-bold text-[#143b2b]">{text.examplesHeading}</h2>
          <ul className="grid gap-3 sm:grid-cols-3">
            {directory.examples.map((example) => (
              <li key={example}>
                <button type="button" disabled={busy} onClick={() => askExample(example)}
                  className="h-full w-full rounded-xl border border-[#c9d8c8] bg-white px-4 py-4 text-left leading-relaxed enabled:cursor-pointer enabled:hover:bg-[#e5eee1] disabled:opacity-60">
                  {example}
                </button>
              </li>
            ))}
          </ul>
        </section>}
      </main>
    </div>
  )
}

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)
