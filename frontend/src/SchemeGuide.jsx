import { useEffect, useState } from 'react'
import { listSchemes } from './api.js'
import { copy, schemeGuide } from './i18n.js'
import { useAnswerAudio } from './useAnswerAudio.js'

export function useSchemeGuide(language) {
  const [state, setState] = useState(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!language) return
    const controller = new AbortController()
    listSchemes(language, controller.signal).then(({ schemes }) => {
      if (!controller.signal.aborted) setState({ language, ...schemeGuide(language, schemes) })
    }).catch(() => {
      if (!controller.signal.aborted) setState({ language, failed: true })
    })
    return () => controller.abort()
  }, [language, attempt])
  return {
    ...(state?.language === language ? state : {}),
    retry() { setState(null); setAttempt(value => value + 1) },
  }
}

function SchemeIcon({ id }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" className="size-11 shrink-0 rounded-xl bg-[#e5efdf] p-1.5 text-[#165637]">
      {id === 'punjab-crm' ? <>
        <circle cx="9" cy="22" r="6" /><circle cx="9" cy="22" r="2" /><circle cx="25" cy="24" r="4" />
        <path d="M8 16V7h8l3 8h7l2 4M6 7h12M15 23h6m-5-8h3m4 0v-5h2" />
      </> : id === 'pm-kisan' ? <>
        <circle cx="16" cy="16" r="13" />
        <path d="M11 9h11m-11 5h11M12 9c8 0 8 9 0 9l7 6" />
      </> : <path d="M8 5h16v22H8zM12 11h8m-8 5h8m-8 5h5" />}
    </svg>
  )
}

export function SchemeGuide({ language, directory, busy, onAsk }) {
  const text = copy[language]
  const { guide } = text
  const { items, speech, failed, retry } = directory
  // The guide only speaks on a tap. Starting the mic cancels playback.
  const audio = useAnswerAudio(busy ? null : speech, undefined, { autoplay: false })
  const playing = audio.phase !== 'idle'
  return (
    <section aria-labelledby="scheme-heading" className="welcome rounded-3xl bg-[#143b2b] p-4 text-[#fcfbef] sm:p-7">
      <div className="flex items-center justify-between gap-2">
        <h1 id="scheme-heading" className="text-xl font-bold leading-snug sm:text-3xl">{guide.title}</h1>
        {items?.length > 0 && (
          <button type="button" disabled={busy} onClick={playing ? audio.stop : audio.listen}
            className="flex min-h-12 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-[#f9dd92] px-3 font-bold text-[#143b2b] hover:bg-[#ffeab6]">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="currentColor">
              {playing ? <rect x="5" y="5" width="14" height="14" rx="2" /> : <>
                <path d="M2 9h4l6-5v16l-6-5H2z" />
                <path d="M15 8q4 4 0 8m3-11q7 7 0 14" fill="none" stroke="currentColor" strokeWidth="2" />
              </>}
            </svg>
            {playing ? text.stopAudio : text.listen}
          </button>
        )}
      </div>
      {audio.audioError && <p role="status">{text[audio.audioError] ?? text.errors[audio.audioError]}</p>}
      {items?.length ? <>
        <p className="my-3 text-[#e2ebd9]">{guide.hint}</p>
        <ul className="grid gap-3 sm:grid-cols-2">
          {items.map(item => (
            <li key={item.id}>
              <button type="button" disabled={busy} onClick={() => onAsk(item.question)}
                className="flex h-full w-full items-center gap-3 rounded-2xl bg-[#fffef8] p-3 text-left text-[#143b2b] enabled:cursor-pointer enabled:hover:bg-[#edf5e7] sm:p-4">
                <SchemeIcon id={item.id} />
                <span className="flex-1">
                  <strong className="block text-lg">{item.name}</strong>
                  <span className="block text-[#365442]">{item.topic}</span>
                  {item.status && <span className="mt-1 inline-block rounded-md bg-amber-100 px-2 py-1 text-sm font-semibold text-amber-950">{item.status}</span>}
                </span>
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="m9 5 7 7-7 7" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      </> : <p role="status" className="mt-3">
        {failed ? guide.failed : items ? guide.empty : guide.loading}
        {failed && <button type="button" onClick={retry} className="min-h-12 px-3 underline">{text.retry}</button>}
      </p>}
    </section>
  )
}
