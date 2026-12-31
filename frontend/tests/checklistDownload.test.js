import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checklistDate, completedChecklist, createChecklistPdf } from '../src/checklistDownload.js'
import { copy } from '../src/i18n.js'

const scheme = { id: 'pm-kisan', required_documents: [{ label: 'Land record' }] }
const result = { eligible_schemes: [scheme], missing_facts: [] }
const interview = { continueInterview: true }

test('Punjabi dates use readable month names in both views', () => {
  assert.equal(checklistDate('2026-12-25', 'pa'), '25 ਦਸੰਬਰ 2026')
})

test('direct download includes the same headings, metadata and document details as print', async () => {
  const sheet = {
    scheme_name: 'Test scheme', department: 'Test department', verified_at: '2026-12-25',
    documents: [{ label: 'Land record', required: true, note: 'Copy' }, { label: 'Photo', required: false }],
  }
  const lines = []
  const ctx = {
    scale() {}, fillRect() {}, beginPath() {}, roundRect() {}, stroke() {}, strokeRect() {},
    measureText: () => ({ width: 10 }), fillText: value => lines.push(value),
  }
  const canvas = {
    getContext: () => ctx,
    toDataURL: () => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  }
  globalThis.document = { fonts: { load: async () => [] }, createElement: () => canvas }
  try {
    for (const language of ['en', 'hi', 'pa']) {
      lines.length = 0
      const text = copy[language].checklist
      const file = await createChecklistPdf(sheet, language)
      assert.equal(file.type, 'application/pdf')
      assert.deepEqual(lines, [
        text.open, sheet.scheme_name, sheet.department, text.verified + ' ' + checklistDate(sheet.verified_at, language),
        'Land record', text.required, 'Copy', 'Photo', text.optional,
      ])
    }
  } finally {
    delete globalThis.document
  }
})

test('offer the evaluated checklist after the final interview reply', () => {
  assert.equal(completedChecklist(result, interview), scheme)
  assert.equal(completedChecklist(result, {}), null)
})

test('do not announce a checklist for an unfinished, uncertain, closed or failed result', () => {
  for (const changes of [
    { missing_facts: [{ field: 'pm_kisan_family_land' }] },
    { eligible_schemes: [], potentially_eligible_schemes: [scheme] },
    { eligible_schemes: [], ineligible_count: 1 },
    { eligible_schemes: [{ required_documents: [] }] },
    { closed_scheme: { id: 'punjab-crm' } },
    { answer_error: 'LLM_UNAVAILABLE' },
  ]) assert.equal(completedChecklist({ ...result, ...changes }, interview), null)
})
