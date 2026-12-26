import { useEffect, useRef, useState } from 'react'
import { speechProvider, transcribeAudio } from './api.js'
import { initialSilenceMs, silenceToSubmitMs, watchSpeech } from './speechEnd.js'

const locales = { en: 'en-IN', hi: 'hi-IN', pa: 'pa-IN' }
const audioTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/wav']
const maxRecordingMs = 29_000

function clearRecordingTimers(session) {
  clearTimeout(session.timer)
  clearTimeout(session.quietTimer)
  clearTimeout(session.initialTimer)
  clearInterval(session.monitor)
}

function closeMicrophone(session) {
  session.stream?.getTracks().forEach((track) => track.stop())
  session.stream = null
  session.source?.disconnect()
  session.source = null
  if (session.audioContext) {
    void session.audioContext.close().catch(() => {})
    session.audioContext = null
  }
}

function release(session) {
  clearRecordingTimers(session)
  session.controller.abort()
  if (session.recorder?.state === 'recording') session.recorder.stop()
  closeMicrophone(session)
  if (session.recognition) session.recognition.abort()
}

export function useVoiceInput(language, onTranscript) {
  const current = useRef(null)
  const [phase, setPhase] = useState('idle')
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState(null)
  const [interim, setInterim] = useState('')
  const [provider, setProvider] = useState(null)
  const [browserFallback, setBrowserFallback] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 5000)
    speechProvider(controller.signal).then((name) => {
      if (!controller.signal.aborted) setProvider(name)
    }).catch(() => {}).finally(() => clearTimeout(timer))
    return () => {
      controller.abort()
      clearTimeout(timer)
      const session = current.current
      current.current = null
      if (session) release(session)
    }
  }, [])

  useEffect(() => {
    if (phase !== 'recording') return
    const started = performance.now()
    const timer = setInterval(() => setElapsed(Math.floor((performance.now() - started) / 1000)), 250)
    return () => clearInterval(timer)
  }, [phase])

  function finish(session, errorCode = null) {
    if (!session || current.current !== session) return false
    current.current = null
    release(session)
    setInterim('')
    setError(errorCode)
    setPhase('idle')
    return true
  }

  function complete(session, value, detectedLanguage) {
    const transcript = value?.trim()
    if (finish(session, transcript ? null : 'noSpeech') && transcript) {
      onTranscript(transcript, session.language, detectedLanguage, session.target)
    }
  }

  function stopRecording(session) {
    if (!session || current.current !== session || session.stopping) return
    session.stopping = true
    clearRecordingTimers(session)
    setPhase('transcribing')
    if (session.recognition) session.recognition.stop()
    else if (session.recorder?.state === 'recording') session.recorder.stop()
  }

  function recognizeInBrowser(session, Recognition) {
    const recognition = new Recognition()
    session.recognition = recognition
    recognition.lang = locales[session.language]
    recognition.interimResults = true
    recognition.continuous = true
    let speaking = false
    const scheduleSubmit = () => {
      clearTimeout(session.quietTimer)
      session.quietTimer = setTimeout(() => stopRecording(session), silenceToSubmitMs)
    }
    recognition.onspeechstart = () => {
      if (current.current !== session || session.stopping) return
      speaking = true
      clearTimeout(session.initialTimer)
      clearTimeout(session.quietTimer)
    }
    recognition.onspeechend = () => {
      if (current.current !== session || session.stopping) return
      speaking = false
      scheduleSubmit()
    }
    recognition.onresult = (event) => {
      if (current.current !== session) return
      const results = Array.from(event.results)
      session.transcript = results.filter((result) => result.isFinal).map((result) => result[0].transcript).join(' ')
      setInterim(results.map((result) => result[0].transcript).join(' '))
      clearTimeout(session.initialTimer)
      if (!speaking && !session.stopping) scheduleSubmit()
    }
    recognition.onerror = (event) => {
      const code = { 'not-allowed': 'micPermission', 'no-speech': 'noSpeech' }[event.error]
      finish(session, code || 'voiceUnavailable')
    }
    recognition.onend = () => complete(session, session.transcript)
    recognition.start()
    session.initialTimer = setTimeout(() => finish(session, 'noSpeech'), initialSilenceMs)
    session.timer = setTimeout(() => stopRecording(session), maxRecordingMs)
    setPhase('recording')
  }

  async function recordForSarvam(session, mimeType, AudioContextClass) {
    // Resume on the tap, before awaiting the microphone permission prompt.
    const context = new AudioContextClass()
    session.audioContext = context
    const resumed = context.resume().then(() => true, () => false)
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: true, autoGainControl: true } })
    if (current.current !== session) {
      stream.getTracks().forEach((track) => track.stop())
      return
    }
    session.stream = stream
    const analysisReady = await resumed
    if (current.current !== session) return
    if (!analysisReady) return finish(session, 'micUnavailable')
    const analyser = context.createAnalyser()
    analyser.fftSize = 1024
    const source = context.createMediaStreamSource(stream)
    session.source = source
    source.connect(analyser)

    const recorder = new MediaRecorder(stream, { mimeType })
    session.recorder = recorder
    const parts = []
    recorder.ondataavailable = ({ data }) => { if (data.size) parts.push(data) }
    recorder.onerror = () => finish(session, 'micUnavailable')
    recorder.onstop = async () => {
      if (current.current !== session) return
      clearRecordingTimers(session)
      closeMicrophone(session)
      const audio = new Blob(parts, { type: recorder.mimeType || mimeType })
      if (!audio.size) return finish(session, 'noSpeech')
      setPhase('transcribing')
      try {
        const result = await transcribeAudio(audio, session.controller.signal, session.target ? session.language : undefined)
        complete(session, result.transcript, result.detected_language)
      } catch (failure) {
        if (current.current !== session) return
        if (failure.fallback === 'browser_web_speech' && (window.SpeechRecognition || window.webkitSpeechRecognition)) {
          setBrowserFallback(true)
          finish(session, 'retryBrowser')
        } else {
          finish(session, 'voiceUnavailable')
        }
      }
    }
    recorder.start()
    const samples = new Float32Array(analyser.fftSize)
    const checkSpeech = watchSpeech(performance.now())
    session.monitor = setInterval(() => {
      analyser.getFloatTimeDomainData(samples)
      const level = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length)
      const decision = checkSpeech(level, performance.now())
      if (decision === 'finished') stopRecording(session)
      else if (decision === 'noSpeech') finish(session, 'noSpeech')
    }, 50)
    session.timer = setTimeout(() => stopRecording(session), maxRecordingMs)
    setPhase('recording')
  }

  async function start(target = null, recordingLanguage = language) {
    if (current.current) return
    const session = { language: recordingLanguage, target, controller: new AbortController() }
    current.current = session
    setError(null)
    setElapsed(0)
    setPhase('starting')
    try {
      const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
      const AudioContextClass = window.AudioContext || window.webkitAudioContext
      const mimeType = AudioContextClass && navigator.mediaDevices?.getUserMedia &&
        audioTypes.find((type) => window.MediaRecorder?.isTypeSupported(type))
      if ((browserFallback || provider === 'unavailable' || !mimeType) && Recognition) {
        recognizeInBrowser(session, Recognition)
      } else if (mimeType && !browserFallback && provider !== 'unavailable') {
        await recordForSarvam(session, mimeType, AudioContextClass)
      } else {
        finish(session, 'micUnavailable')
      }
    } catch (failure) {
      finish(session, failure.name === 'NotAllowedError' ? 'micPermission' : 'micUnavailable')
    }
  }

  function stop() {
    if (phase === 'recording') stopRecording(current.current)
  }

  return {
    phase, elapsed, interim, error, start, stop,
    cancel: () => finish(current.current),
    clearError: () => setError(null),
  }
}
