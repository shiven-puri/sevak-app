import { useEffect, useRef, useState } from 'react'

const panel = 'rounded-2xl border border-[#c9d8c8] bg-white p-5'
const action = 'min-h-12 rounded-xl bg-[#165637] px-5 font-bold text-white enabled:cursor-pointer enabled:hover:bg-[#10442b] disabled:opacity-50'

function FollowUp({ fact, text, language, disabled, onFollowUp }) {
  const [value, setValue] = useState('')

  if (fact.options.length) {
    return (
      <fieldset disabled={disabled} lang={language} data-result-language className="space-y-2">
        <legend className="font-semibold">{fact.prompt}</legend>
        <div className="flex flex-wrap gap-2">
          {fact.options.map((option) => (
            <button type="button" key={String(option.value)}
              onClick={() => onFollowUp(fact, option.value)}
              className="min-h-12 rounded-full border border-[#9eae9e] px-4 font-semibold text-[#165637] enabled:cursor-pointer enabled:hover:bg-[#e5eee1] disabled:opacity-50">
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>
    )
  }

  const numeric = fact.type === 'number'
  return (
    <form onSubmit={(event) => {
      event.preventDefault()
      if (!value.trim()) return
      const reply = numeric ? Number(value) : value.trim()
      if (!numeric || (Number.isFinite(reply) && reply >= 0)) onFollowUp(fact, reply)
    }}>
      <label lang={language} data-result-language className="block font-semibold" htmlFor={`follow-up-${fact.field}`}>
        {fact.prompt}
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        <input id={`follow-up-${fact.field}`} type={numeric ? 'number' : 'text'} min={numeric ? 0 : undefined}
          step={numeric ? 'any' : undefined} maxLength={numeric ? undefined : 300}
          value={value} disabled={disabled} onChange={(event) => setValue(event.target.value)}
          className="min-h-12 min-w-0 flex-1 rounded-xl border border-[#9eae9e] px-3" />
        <button type="submit" disabled={disabled || !value.trim()} className={action}>{text.submit}</button>
      </div>
    </form>
  )
}

function SchemeCards({ schemes, title, language, tone, text, busy, onChecklist }) {
  if (!schemes.length) return null
  return (
    <section className={panel}>
      <h2 className="mb-3 text-xl font-bold">{title}</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {schemes.map((scheme) => (
          <li key={scheme.id} className={`rounded-xl border p-4 ${tone}`}>
            <div lang={language} data-result-language>
              <h3 className="text-lg font-bold">{scheme.name}</h3>
              <p className="mt-1">{scheme.short_summary}</p>
              {scheme.benefit_summary && scheme.benefit_summary !== scheme.short_summary && (
                <p className="mt-2 font-semibold">{scheme.benefit_summary}</p>
              )}
            </div>
            <button type="button" disabled={busy}
              className="mt-2 min-h-12 cursor-pointer font-semibold underline disabled:opacity-50"
              onClick={() => onChecklist(scheme)}>
              {text.checklist.open}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Results({ result, text, audio, busy, fact, prompting, explaining, onExplain, onReplay, onFollowUp, onVoiceReply, onChecklist, onRetryAnswer }) {
  const answerPanel = useRef(null)
  const downloadButton = useRef(null)
  useEffect(() => {
    if (downloadButton.current) {
      downloadButton.current.focus({ preventScroll: true })
      downloadButton.current.scrollIntoView({ block: 'center' })
      return
    }
    answerPanel.current?.scrollIntoView({ block: 'start' })
  }, [result, fact?.field, fact?.prompt])
  const active = audio.phase !== 'idle'
  const audioLabel = active ? text.stopAudio : audio.hasPlayed ? text.replay : text.listen
  return (
    <div className="space-y-5">
      <section ref={answerPanel} aria-labelledby="answer-heading" className={panel + ' scroll-mt-3'}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="answer-heading" className="text-xl font-bold">{text.answer}</h2>
          {result.answer && (
            <button type="button" disabled={busy} className={action}
              onClick={() => {
                if (active) audio.stop()
                else if (prompting) onReplay()
                else void audio.listen()
              }}>
              {prompting && !active ? text.replay : audioLabel}
            </button>
          )}
        </div>
        {result.answer && (
          <p data-answer lang={result.response_language} aria-live="polite" className="leading-relaxed">{result.answer}</p>
        )}
        {result.answer_error && (
          <div className="mt-3">
            <p role="status">{text.errors[result.answer_error]}</p>
            <button className="min-h-12 cursor-pointer font-semibold underline" type="button"
              disabled={busy} onClick={onRetryAnswer}>{text.retry}</button>
          </div>
        )}
        {audio.phase === 'loading' && <p role="status" className="mt-2">{text.loadingAudio}</p>}
        {audio.audioError === 'tapToPlay' && <p role="status" className="mt-2">{text.tapToPlay}</p>}
        {audio.audioError === 'audioUnavailable' && (
          <p role="alert" className="mt-2 text-[#8b2b23]">{text.errors.audioUnavailable}</p>
        )}
        {result.closed_scheme && (
          <div lang={result.response_language} className="mt-3 border-t border-[#d8dfd1] pt-3">
            <h3 className="font-semibold">{result.closed_scheme.name}</h3>
            <div className="flex flex-wrap items-center gap-4">
              <a className="underline" href={result.closed_scheme.source_url} target="_blank" rel="noreferrer">
                {text.sources}
              </a>
              <button type="button" className={action} disabled={busy} onClick={() => onChecklist(result.closed_scheme)}>
                {text.checklist.open}
              </button>
            </div>
          </div>
        )}
        {result.citations?.length > 0 && (
          <details className="mt-3 border-t border-[#d8dfd1]">
            <summary className="min-h-12 cursor-pointer py-3 font-semibold text-[#165637]">
              {text.sources} ({result.citations.length})
            </summary>
            <ul className="list-disc space-y-1 pb-2 pl-5">
              {result.citations.map((source) => <li key={source.chunk_id}>{source.title}</li>)}
            </ul>
          </details>
        )}
      </section>

      {result.download && (
        <section className={panel + ' text-center'} lang={result.response_language} data-result-language>
          <h2 className="text-xl font-bold">{text.checklist.ready}</h2>
          <p className="mt-2">{text.checklist.instruction}</p>
          <a ref={downloadButton} href={result.download.url}
            download={`${result.download.scheme.id}-${result.response_language}.pdf`}
            className="mx-auto mt-5 flex w-fit flex-col items-center gap-3 rounded-2xl px-3 pb-2 text-xl font-bold text-[#165637] focus-visible:outline-2 focus-visible:outline-offset-4">
            <span className="grid size-28 place-items-center rounded-full bg-[#165637] text-white shadow-md">
              <svg aria-hidden="true" width="56" height="56" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
              </svg>
            </span>
            {text.checklist.download}
          </a>
        </section>
      )}

      {fact && (
        <section aria-labelledby="follow-up-heading" className={panel}>
          <h2 id="follow-up-heading" className="mb-3 text-xl font-bold">{text.followUps}</h2>
          {explaining && (
            <p role="status" lang={result.response_language} className="mb-3 rounded-xl bg-green-50 p-3">{fact.explanation}</p>
          )}
          <FollowUp key={fact.field} fact={fact} text={text} language={result.response_language}
            disabled={busy} onFollowUp={onFollowUp} />
          {fact.explanation && (
            <button type="button" className="mr-3 min-h-12 cursor-pointer font-semibold text-[#165637] underline disabled:opacity-50"
              disabled={busy} onClick={onExplain}>{text.explain}</button>
          )}
          <button type="button" className="min-h-12 cursor-pointer font-semibold text-[#165637] underline disabled:opacity-50"
            disabled={busy} onClick={() => onVoiceReply(fact)}>
            {text.speakReply}
          </button>
          {prompting && (
            <button type="button" className="ml-3 min-h-12 cursor-pointer font-semibold underline"
              disabled={busy} onClick={() => { if (active) audio.stop(); else void audio.listen() }}>
              {active ? text.stopAudio : text.listen}
            </button>
          )}
        </section>
      )}

      <SchemeCards schemes={result.eligible_schemes ?? []} title={text.eligible} language={result.response_language}
        tone="border-green-200 bg-green-50 text-green-900" text={text} busy={busy} onChecklist={onChecklist} />
      <SchemeCards schemes={result.potentially_eligible_schemes ?? []} title={text.potential} language={result.response_language}
        tone="border-amber-200 bg-amber-50 text-amber-900" text={text} busy={busy} onChecklist={onChecklist} />
    </div>
  )
}
