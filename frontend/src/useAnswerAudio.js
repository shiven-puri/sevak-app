import { useEffect, useRef, useState } from 'react'
import { speakAnswer } from './api.js'

const locales = { en: 'en-IN', hi: 'hi-IN', pa: 'pa-IN' }

function clearAudio(session) {
  if (session.audio) {
    session.audio.onended = null
    session.audio.onerror = null
    session.audio.pause()
    session.audio = null
  }
  if (session.url) {
    URL.revokeObjectURL(session.url)
    session.url = null
  }
}

function release(session) {
  session.controller.abort()
  clearAudio(session)
  if (session.utterance) {
    session.utterance.onstart = null
    session.utterance.onend = null
    session.utterance.onerror = null
    window.speechSynthesis.cancel()
  }
}

export function useAnswerAudio(result, onEnded, { restored = false, autoplay = true } = {}) {
  const silentInitialResult = useRef(restored ? result : null)
  const answer = result?.answer
  const language = result?.response_language
  const current = useRef(null)
  const prepared = useRef({ blob: null, browser: false })
  const [phase, setPhase] = useState('idle')
  const [audioError, setAudioError] = useState(null)
  const [hasPlayed, setHasPlayed] = useState(false)

  useEffect(() => {
    prepared.current = { blob: null, browser: false }
    setPhase('idle')
    setAudioError(null)
    setHasPlayed(false)
    if (autoplay && result && result !== silentInitialResult.current) void listen()
    return () => {
      const session = current.current
      current.current = null
      if (session) release(session)
    }
  }, [result, autoplay])

  function finish(session, error = null) {
    if (!session || current.current !== session) return
    current.current = null
    release(session)
    setPhase('idle')
    setAudioError(error)
    if (error === 'audioUnavailable') prepared.current.browser = false
  }

  function completed(session) {
    if (current.current !== session) return
    finish(session)
    onEnded?.()
  }

  function useBrowserSpeech(session) {
    const synthesis = window.speechSynthesis
    const Utterance = window.SpeechSynthesisUtterance
    if (!synthesis || !Utterance) return finish(session, 'audioUnavailable')

    try {
      const locale = locales[language]
      const utterance = new Utterance(answer)
      const voices = synthesis.getVoices()
      const voice = voices.find((item) => item.lang.toLowerCase() === locale.toLowerCase()) ||
        voices.find((item) => item.lang.toLowerCase().split('-')[0] === language)
      if (voices.length && !voice) return finish(session, 'audioUnavailable')
      utterance.lang = locale
      if (voice) utterance.voice = voice
      session.utterance = utterance
      utterance.onstart = () => { if (current.current === session) setHasPlayed(true) }
      utterance.onend = () => completed(session)
      utterance.onerror = (event) => finish(session, event.error === 'not-allowed' ? 'tapToPlay' : 'audioUnavailable')
      synthesis.speak(utterance)
      if (current.current === session) setPhase('playing')
    } catch {
      finish(session, 'audioUnavailable')
    }
  }

  async function listen() {
    if (!answer || !locales[language] || current.current) return
    const session = { controller: new AbortController() }
    current.current = session
    const cached = prepared.current
    setAudioError(null)
    setPhase('loading')
    if (cached.browser) return useBrowserSpeech(session)
    try {
      if (!cached.blob) {
        const blob = await speakAnswer(answer, language, session.controller.signal)
        if (current.current !== session) return
        cached.blob = blob
      }
      session.url = URL.createObjectURL(cached.blob)
      session.audio = new Audio(session.url)
      session.audio.onended = () => completed(session)
      await session.audio.play()
      if (current.current === session) {
        session.audio.onerror = () => {
          cached.blob = null
          finish(session, 'audioUnavailable')
        }
        setHasPlayed(true)
        setPhase('playing')
      }
    } catch (failure) {
      if (current.current !== session) return
      if (failure.name === 'NotAllowedError') return finish(session, 'tapToPlay')
      clearAudio(session)
      cached.blob = null
      cached.browser = true
      useBrowserSpeech(session)
    }
  }

  return { phase, audioError, hasPlayed, listen, stop: () => finish(current.current) }
}
