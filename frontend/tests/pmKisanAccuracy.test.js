import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyReply, currentQuestion, pendingPrompts, reviewReplies } from '../src/interview.js'
import { asksForExplanation, spokenChoice } from '../src/spokenReply.js'

test('recognise requests for simpler wording without treating ordinary replies as help', () => {
  for (const phrase of [
    'Explain', 'Can you explain that?', 'What does inheritance mean?', 'I didn’t understand',
    'सवाल समझाओ', 'मुझे समझ में नहीं आया', 'इसका क्या मतलब है?', 'Samjha do',
    'ਸਵਾਲ ਸਮਝਾਓ', 'ਮੈਨੂੰ ਸਮਝ ਨਹੀਂ ਆਈ', 'ਇਸ ਦਾ ਕੀ ਮਤਲਬ ਹੈ?', 'Ki matlab?',
  ]) assert.equal(asksForExplanation(phrase), true, phrase)
  for (const phrase of ['Yes', 'No', 'stop', 'पंजाब', 'ਹਾਂ ਜੀ', 'I help my father farm', 'I inherited it in 2020']) {
    assert.equal(asksForExplanation(phrase), false, phrase)
  }
})

// Punjab applicants. Expected decisions are hand-labelled from the revised
// PM-KISAN guidelines §§4–5, independently of the interview's branching.
// These are scripted truthful answers, not tests of speech recognition.
const cases = [
  ['spouse owns recorded land on 1 February 2019', {}, true],
  ['only an adult child owns land', { land: false }, false],
  ['tenant without family land', { land: false }, false],
  ['purchase on 2 February 2019', { cutoff: false }, false],
  ['later gift', { cutoff: false }, false],
  ['later succession on death, entry pending', { cutoff: false, inherited: true }, false],
  ['later succession on death, recorded', { cutoff: false, inherited: true, recorded: true }, true],
  ['institution', { institution: true }, false],
  ['spouse already paid', { duplicate: true }, false],
  ['minor child already paid', { duplicate: true }, false],
  ['spouse paid tax last assessment year', { tax: true }, false],
  ['former constitutional post', { office: true, constitutional: true }, false],
  ['former state legislator', { office: true, legislator: true }, false],
  ['district panchayat chair', { office: true, mayorOrChair: true }, false],
  ['other political office only', { office: true }, true],
  ['retired government officer', { work: true, coveredJob: true }, false],
  ['regular local body employee', { work: true, coveredJob: true }, false],
  ['MTS employee', { work: true }, true],
  ['Class IV retiree with ₹12,000', { work: true }, true],
  ['Group D retiree with ₹10,000', { work: true }, true],
  ['Group D and spouse in covered job', { work: true, coveredJob: true }, false],
  ['non-exempt pension ₹9,999', { work: true }, true],
  ['non-exempt pension ₹10,000', { work: true, coveredPension: true }, false],
  ['non-exempt pension ₹10,001', { work: true, coveredPension: true }, false],
  ['registered but no longer practising', {}, true],
  ['practising registered lawyer', { professional: true }, false],
  ['new NRI after both screens clear', { office: true, work: true, nri: true }, false],
]

const fields = {
  pm_kisan_family_land: ['land'],
  pm_kisan_land_history: ['cutoff', 'inherited', 'recorded'],
  pm_kisan_no_exclusions: ['institution', 'duplicate', 'tax', 'office', 'work', 'professional', 'nri'],
}
const details = { office: ['constitutional', 'legislator', 'mayorOrChair'], work: ['coveredJob', 'coveredPension'] }
const missing_facts = Object.keys(fields).map(field => ({ field, type: 'boolean' }))
const start = { answers: {}, step: 0 }

for (const [language, no, yes, unclear, conflict] of [
  ['en', 'No', 'Yes', 'Maybe', 'Yes and no'],
  ['hi', 'नहीं', 'हाँ', 'शायद', 'हाँ और नहीं'],
  ['pa', 'ਨਹੀਂ', 'ਹਾਂ', 'ਸ਼ਾਇਦ', 'ਹਾਂ ਤੇ ਨਹੀਂ'],
]) {
  const result = { response_language: language, missing_facts }
  test(language + ': a correction needs confirmation and can reverse a tax answer', () => {
    let progress = start
    for (const value of [true, true, false, false]) {
      progress = applyReply(result, progress, currentQuestion(result, progress), value)
    }
    const tax = currentQuestion(result, progress)
    assert.equal(spokenChoice(tax, 'No I do not'), undefined)
    progress = applyReply(result, progress, tax, false)
    const prompts = pendingPrompts(result, progress)
    assert.equal(prompts[0], currentQuestion(result, progress).prompt)
    assert.ok(prompts.indexOf(tax.prompt) > 0)
    const review = reviewReplies(language, prompts, { 0: false, [prompts.indexOf(tax.prompt)]: true })
    const draft = { ...progress, review }
    assert.deepEqual(applyReply(result, draft, review, false), progress)
    const corrected = applyReply(result, draft, review, true)
    assert.equal(corrected.answers.pm_kisan_no_exclusions, false)
    assert.equal(corrected.answers.pm_kisan_land_history, true)
  })

  test(language + ': correcting ownership reopens inheritance without losing unrelated answers', () => {
    let progress = start
    for (const value of [true, true, false]) {
      progress = applyReply(result, progress, currentQuestion(result, progress), value)
    }
    const prompts = pendingPrompts(result, progress)
    const original = pendingPrompts(result, start)
    const review = reviewReplies(language, prompts, { [prompts.indexOf(original[1])]: false })
    progress = applyReply(result, { ...progress, review }, review, true)
    assert.equal(progress.answers.pm_kisan_land_history, undefined)
    assert.equal(currentQuestion(result, progress).prompt, original[2])
    for (const value of [true, true]) {
      progress = applyReply(result, progress, currentQuestion(result, progress), value)
    }
    assert.equal(currentQuestion(result, progress).prompt, original[5])
  })

  test(language + ': compare adaptive decisions with the full Punjab rule cases', () => {
    for (const [name, overrides, expected] of cases) {
      const replies = { land: true, cutoff: true, ...overrides }
      let progress = start
      const visited = new Set()
      while (!Object.values(progress.answers).includes(false)) {
        const question = currentQuestion(result, progress)
        if (!question) break
        assert.ok(question.explanation && question.explanation !== question.prompt)
        assert.match(question.explanation, { en: /[a-z]/, hi: /\p{Script=Devanagari}/u, pa: /\p{Script=Gurmukhi}/u }[language])
        const screen = fields[question.field][question.step]
        const key = progress.detail === undefined ? screen : details[screen][progress.detail]
        assert.ok(key && !visited.has(key), name)
        visited.add(key)
        assert.equal(spokenChoice(question, unclear), undefined)
        assert.equal(spokenChoice(question, conflict), undefined)
        const choice = spokenChoice(question, replies[key] ? yes : no)
        assert.equal(choice, Boolean(replies[key]), name)
        progress = applyReply(result, progress, question, choice)
      }
      const values = Object.values(progress.answers)
      const decision = values.includes(false) ? false : values.length === 3 ? true : undefined
      assert.equal(decision, expected, name)
    }
  })

  test(language + ': rejecting a mistaken multi-answer proposal leaves the interview open', () => {
    const prompts = pendingPrompts(result, start)
    const review = reviewReplies(language, prompts, { 0: true, 1: true, 6: false })
    assert.ok(review.explanation)
    assert.equal(spokenChoice(review, conflict), undefined)
    const retry = applyReply(result, { ...start, review }, review, spokenChoice(review, no))
    assert.deepEqual(pendingPrompts(result, retry), prompts)
    assert.deepEqual(retry.answers, {})
  })
}
