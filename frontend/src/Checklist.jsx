import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { getChecklist } from './api.js'

const dateLocales = { en: 'en-IN', hi: 'hi-IN', pa: 'pa-IN' }

export function Checklist({ scheme, language, text, onClose }) {
  const dialog = useRef(null)
  const [sheet, setSheet] = useState(null)
  const [error, setError] = useState(null)
  const [checked, setChecked] = useState({})

  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    getChecklist(scheme.id, language, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setSheet(data)
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.code === 'SCHEME_NOT_FOUND' ? text.unavailable : text.failed)
      })
    return () => controller.abort()
  }, [scheme.id, language, text])

  const verifiedDate = sheet && new Intl.DateTimeFormat(dateLocales[language], {
    dateStyle: 'long', timeZone: 'UTC',
  }).format(new Date(`${sheet.verified_at}T00:00:00Z`))

  function dismiss() {
    dialog.current.close()
    onClose()
  }

  return createPortal(
    <dialog ref={dialog} aria-labelledby="checklist-title"
      className="checklist-dialog m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl overflow-auto rounded-2xl bg-white p-5 text-[#243d2d] backdrop:bg-black/40 sm:p-7"
      onCancel={(event) => { event.preventDefault(); dismiss() }}>
      <div className="flex items-start justify-between gap-3">
        <h2 id="checklist-title" className="text-2xl font-bold">{text.open}</h2>
        <button type="button" className="min-h-12 cursor-pointer px-2 font-semibold underline print:hidden"
          onClick={dismiss}>{text.close}</button>
      </div>
      <h3 className="mt-2 text-lg font-bold">{sheet?.scheme_name ?? scheme.name}</h3>
      {error && <p className="mt-4 text-[#8b2b23]" role="alert">{error}</p>}
      {!sheet && !error && <p className="mt-4" role="status">{text.loading}</p>}
      {sheet && (
        <>
          {sheet.department && <p className="mt-1">{sheet.department}</p>}
          <p className="mt-1">{text.verified} <time dateTime={sheet.verified_at}>{verifiedDate}</time></p>
          {sheet.documents.length === 0 && <p className="mt-4">{text.empty}</p>}
          <ul className="mt-4 space-y-2">
            {sheet.documents.map((item) => (
              <li key={item.id} className="break-inside-avoid rounded-lg border border-[#d8dfd1]">
                <label className="flex min-h-12 cursor-pointer items-start gap-3 p-3">
                  <input type="checkbox" checked={Boolean(checked[item.id])}
                    onChange={(event) => setChecked({ ...checked, [item.id]: event.target.checked })}
                    className="mt-1 size-5 shrink-0 accent-[#165637] print:hidden" />
                  <span aria-hidden="true" className="checklist-print-box hidden print:inline-block">
                    {checked[item.id] && '✓'}
                  </span>
                  <span className="min-w-0 wrap-break-word">
                    <span className="font-semibold">{item.label}</span>
                    <span className="block text-sm">{item.required ? text.required : text.optional}</span>
                    {item.note && <span className="block text-sm">{item.note}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {sheet.documents.length > 0 && (
            <button type="button" onClick={() => window.print()}
              className="mt-5 min-h-12 cursor-pointer rounded-xl bg-[#165637] px-5 font-bold text-white print:hidden">
              {text.print}
            </button>
          )}
        </>
      )}
    </dialog>,
    document.body,
  )
}
