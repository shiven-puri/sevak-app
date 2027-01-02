import assert from 'node:assert/strict'
import test from 'node:test'
import { copy, schemeGuide } from '../src/i18n.js'

const pm = { id: 'pm-kisan', applications_open: null }
const crm = { id: 'punjab-crm', applications_open: false }

for (const language of ['en', 'hi', 'pa']) {
  test(`the ${language} guide speaks the same schemes and closure as the cards`, () => {
    const { items, speech, examples } = schemeGuide(language, [pm, crm])
    assert.equal(speech.response_language, language)
    assert.equal(items[0].status, '')
    assert.equal(items[1].status, copy[language].guide.closed)
    assert.ok(speech.answer.includes(items[1].status))
    for (const item of items) {
      assert.ok(speech.answer.includes(item.name))
      assert.ok(speech.answer.includes(item.topic))
      assert.ok(item.question.includes(item.name))
    }
    assert.equal(examples.length, 3)
  })
}

test('unlisted schemes produce no cards, speech mentions or examples', () => {
  const { items, speech, examples } = schemeGuide('en', [pm])
  assert.deepEqual(items.map(item => item.id), ['pm-kisan'])
  assert.doesNotMatch([speech.answer, ...examples].join(' '), /CRM|PEDA|drip irrigation/i)
  assert.deepEqual(schemeGuide('en', []).examples, [])
})

test('new schemes use their own localized name and summary', () => {
  const scheme = { id: 'new', name: 'New scheme', short_summary: 'Summary', applications_open: true }
  const { items } = schemeGuide('en', [scheme])
  assert.equal(items[0].name, scheme.name)
  assert.equal(items[0].topic, scheme.short_summary)
  assert.equal(items[0].status, '')
})
