import { copy } from './i18n.js'

export function completedChecklist(result, request) {
  if (!request.continueInterview || result.answer_error || result.missing_facts?.length ||
      result.closed_scheme || result.eligible_schemes?.length !== 1) return null
  const scheme = result.eligible_schemes[0]
  return scheme.required_documents?.length ? scheme : null
}

export function checklistDate(date, language) {
  // Some browsers show an ICU placeholder like "M12" for Punjabi months.
  if (language === 'pa') {
    const [year, month, day] = date.split('-')
    const months = 'ਜਨਵਰੀ ਫ਼ਰਵਰੀ ਮਾਰਚ ਅਪ੍ਰੈਲ ਮਈ ਜੂਨ ਜੁਲਾਈ ਅਗਸਤ ਸਤੰਬਰ ਅਕਤੂਬਰ ਨਵੰਬਰ ਦਸੰਬਰ'.split(' ')
    return `${Number(day)} ${months[Number(month) - 1]} ${year}`
  }
  return new Intl.DateTimeFormat(`${language}-IN`, {
    dateStyle: 'long', timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`))
}

// Let the browser shape Indic characters with the same fonts as the interview.
export async function createChecklistPdf(sheet, language) {
  const { PDFDocument, PageSizes } = await import('pdf-lib')
  const pdf = await PDFDocument.create()
  const text = copy[language].checklist
  const family = { en: 'Noto Sans', hi: 'Noto Sans Devanagari', pa: 'Noto Sans Gurmukhi' }[language]
  const fonts = `"${family}", "Noto Sans", sans-serif`
  await Promise.all([400, 600, 700].map(weight => document.fonts.load(`${weight} 16px ${fonts}`, text.open + ' A')))
  const canvas = document.createElement('canvas')
  const [width, height] = PageSizes.A4
  canvas.width = Math.ceil(width * 2)
  canvas.height = Math.ceil(height * 2)
  const ctx = canvas.getContext('2d')
  ctx.scale(2, 2)
  let y

  function startPage() {
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, width + 1, height + 1)
    ctx.fillStyle = 'black'
    ctx.font = `700 18px ${fonts}`
    ctx.fillText(text.open, 28, 46, width - 56)
    ctx.font = `700 14px ${fonts}`
    ctx.fillText(sheet.scheme_name, 28, 73, width - 56)
    ctx.font = `400 12px ${fonts}`
    y = 95
    if (sheet.department) {
      ctx.fillText(sheet.department, 28, y, width - 56)
      y += 21
    }
    ctx.fillText(`${text.verified} ${checklistDate(sheet.verified_at, language)}`, 28, y, width - 56)
    y += 17
  }
  async function finishPage() {
    const image = await pdf.embedPng(canvas.toDataURL())
    pdf.addPage(PageSizes.A4).drawImage(image, { width, height })
  }

  startPage()
  for (const item of sheet.documents) {
    const lines = []
    for (const [value, weight] of [[item.label, 600], [item.required ? text.required : text.optional, 400], [item.note, 400]]) {
      if (!value) continue
      const font = `${weight} ${weight === 600 ? 12 : 10.5}px ${fonts}`
      ctx.font = font
      let line = ''
      for (const word of value.split(/\s+/)) {
        if (line && ctx.measureText(line + ' ' + word).width > width - 100) {
          lines.push({ line, font })
          line = ''
        }
        line = line ? line + ' ' + word : word
      }
      lines.push({ line, font })
    }
    const boxHeight = 20 + lines.length * 16
    if (y + boxHeight > height - 28) {
      await finishPage()
      startPage()
    }
    ctx.strokeStyle = '#d8dfd1'
    ctx.beginPath()
    ctx.roundRect(28, y, width - 56, boxHeight, 6)
    ctx.stroke()
    ctx.strokeStyle = 'black'
    ctx.strokeRect(38, y + 10, 13, 13)
    y += 22
    for (const { line, font } of lines) {
      ctx.font = font
      ctx.fillText(line, 60, y, width - 100)
      y += 16
    }
    y += 4
  }
  await finishPage()
  return new Blob([await pdf.save()], { type: 'application/pdf' })
}
