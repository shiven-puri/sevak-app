import assert from 'node:assert/strict'
import { test } from 'node:test'
import { baleShape, confirmedMachine, isShortConfirmation, machineProposal, needsGuidance, spokenChoice } from '../src/spokenReply.js'
import { advance, applyReply, currentQuestion, pendingPrompts, reviewReplies, switchInterviewLanguage, translateProgress } from '../src/interview.js'

test('recognizes a short confirmation but leaves complete sentences to context', () => {
  assert.equal(isShortConfirmation('हाँ!'), true)
  assert.equal(isShortConfirmation('ਨਹੀਂ ਜੀ।'), true)
  assert.equal(isShortConfirmation('Yes, I farm in Punjab.'), false)
})

const history = { field: 'pm_kisan_land_history', type: 'boolean' }
const exclusions = { field: 'pm_kisan_no_exclusions', type: 'boolean' }
const start = { answers: {}, step: 0 }

test('uncertainty requests guidance and never silently selects Other', () => {
  const options = [{ label: 'Other', value: 'other' }, { label: 'Happy Seeder', value: 'happy' }]
  for (const field of ['crm_machine', 'crm_variant', 'applicant_type']) {
    const fact = { field, type: 'select', options }
    for (const reply of ["I don’t know", "I dont know which option to choose", "Which one should I choose?",
      "I'm not sure about Happy Seeder", "पता नहीं", "मुझे नहीं पता", "ਪਤਾ ਨਹੀਂ", "ਮੈਨੂੰ ਨਹੀਂ ਪਤਾ"]) {
      assert.equal(needsGuidance(reply), true, reply)
      assert.equal(spokenChoice(fact, reply), undefined, reply)
    }
    assert.equal(spokenChoice(fact, 'Other'), 'other')
  }
  for (const reply of ['Happy Seeder', 'for myself', 'दस', 'ਹਾਂ', 'Other']) assert.equal(needsGuidance(reply), false)
})

test('CRM keeps single and multi-crop seeders distinct and never guesses a size', () => {
  const choices = (field, values) => ({ field, type: 'select', options: values.map(value => ({ value, label: value })) })
  const machine = choices('crm_machine', ['happy', 'super', 'multi', 'other'])
  assert.equal(spokenChoice(machine, 'ਸੁਪਰ ਸੀਡਰ'), 'super')
  assert.equal(spokenChoice(machine, 'multi-crop super seeder'), 'multi')
  assert.equal(spokenChoice(machine, 'tractor'), 'other')
  assert.equal(spokenChoice(machine, 'Happy Seeder or Super Seeder'), undefined)
  const size = choices('crm_variant', ['happy:9', 'happy:10', 'happy:11', 'happy:12', 'other'])
  for (const answer of ['10', 'ten tines', 'दस', '१०', 'ਦਸ', '੧੦']) assert.equal(spokenChoice(size, answer), 'happy:10')
  assert.equal(spokenChoice(size, '13'), 'other')
  assert.equal(spokenChoice(size, '10 feet'), undefined)
  assert.equal(spokenChoice(size, '9 or 10'), undefined)
  assert.equal(spokenChoice(choices('crm_variant', ['baler:medium', 'baler:rect']), '20'), undefined)
})

test('yes confirms only a pending, explicitly named machine in the current list', () => {
  for (const [lang, label, yes, no] of [
    ['en', 'Super Seeder', 'Yes please', 'No'], ['hi', 'सुपर सीडर', 'हाँ', 'नहीं'], ['pa', 'ਸੁਪਰ ਸੀਡਰ', 'ਹਾਂ ਜੀ', 'ਨਹੀਂ'],
  ]) {
    const fact = { field: 'crm_machine', options: [{ label, value: 'super' }, { label: 'Other', value: 'other' }] }
    const proposal = machineProposal(fact, { proposed_machine: label, message: 'Mix straw?' }, lang)
    assert.ok(proposal.prompt.includes(label))
    assert.equal(proposal.prompt, proposal.message)
    assert.equal(confirmedMachine(fact, proposal, yes), 'super')
    assert.equal(confirmedMachine(fact, proposal, no), false)
    assert.equal(confirmedMachine(fact, proposal, 'yes but I am not sure'), undefined)
    assert.equal(confirmedMachine(fact, { kind: 'help', prompt: 'Mix straw?' }, yes), undefined)
    assert.equal(confirmedMachine({ ...fact, options: [] }, proposal, yes), undefined)
    assert.equal(confirmedMachine({ ...fact, field: 'crm_variant' }, proposal, yes), undefined)
    assert.equal(machineProposal(fact, { proposed_machine: 'Other' }, lang), undefined)
    assert.equal(machineProposal(fact, { proposed_machine: 'Unknown' }, lang), undefined)
  }
})

test('after machinery guidance, explicit selections advance but questions and uncertainty do not', () => {
  const machine = { field: 'crm_machine', options: [
    { value: 'baler', label: 'Baler' }, { value: 'happy', label: 'Happy Seeder' },
  ] }
  for (const input of ['Baler', 'Bailer', 'I want to buy a baler.', 'A straw baler please', 'मुझे बेलर चाहिए', 'ਮੈਨੂੰ ਬੇਲਰ ਚਾਹੀਦਾ ਹੈ']) {
    assert.equal(spokenChoice(machine, input), 'baler', input)
  }
  assert.equal(spokenChoice(machine, 'I choose Happy Seeder'), 'happy')
  for (const input of ['Should I buy a baler?', 'Baler?', 'I don’t want a baler', 'Baler or Happy Seeder', 'I want bundles']) {
    assert.equal(spokenChoice(machine, input), undefined, input)
  }
})

test('baler shape survives refresh and weight only resolves an offered variant with a known shape', () => {
  const options = ['mini', 'medium', 'big', 'rect'].map(key => ({ value: 'baler:' + key, label: key }))
  const result = { response_language: 'en', missing_facts: [{ field: 'crm_variant', options }] }
  const first = currentQuestion(result, start)
  assert.match(first.prompt, /chose a baler/)
  assert.equal(spokenChoice(first, '20 kg'), undefined)
  assert.equal(spokenChoice(first, 'round 20 kg'), 'baler:medium')
  assert.equal(spokenChoice(first, 'rectangular 20 kg'), 'baler:rect')
  assert.equal(baleShape('round or rectangular'), undefined)
  for (const reply of ['round', 'गोल', 'ਗੋਲ']) {
    const progress = JSON.parse(JSON.stringify({ ...start, baleShape: baleShape(reply) }))
    const next = currentQuestion(result, progress)
    assert.match(next.prompt, /kilograms/)
    for (const weight of ['20 kg', 'twenty kilos', '२० किलो', '੨੦ ਕਿਲੋ']) {
      assert.equal(spokenChoice(next, weight), 'baler:medium', weight)
    }
    assert.equal(spokenChoice(next, '16'), 'baler:mini')
    assert.equal(spokenChoice(next, '180 kg'), 'baler:big')
    assert.equal(spokenChoice(next, '26 kg'), undefined)
    assert.equal(spokenChoice(next, '16 or 20'), undefined)
  }
})

test('CRM accepts explicit applicant types and asks again for an ambiguous reply', () => {
  const fact = { field: 'applicant_type', type: 'select', options: [] }
  for (const reply of ['For myself', 'अपने लिए', 'ਆਪਣੇ ਲਈ']) assert.equal(spokenChoice(fact, reply), 'individual')
  assert.equal(spokenChoice(fact, 'F P O'), 'fpo')
  assert.equal(spokenChoice(fact, 'yes'), undefined)
  assert.equal(spokenChoice(fact, 'myself or a group'), undefined)
})

test('natural replies need confirmation and skip only answered questions along the chosen path', () => {
  for (const language of ['en', 'hi', 'pa']) {
    const result = { response_language: language, missing_facts: [
      { field: 'pm_kisan_family_land', type: 'boolean' }, history, exclusions,
    ] }
    const prompts = pendingPrompts(result, start)
    const review = reviewReplies(language, prompts, { 0: true, 1: true, 6: false })
    const draft = { ...start, review }
    assert.equal(currentQuestion(result, draft).field, 'confirmReplies')
    assert.deepEqual(draft.answers, {})
    const rejected = applyReply(result, draft, review, false)
    assert.equal(currentQuestion(result, rejected).prompt, prompts[0])
    assert.deepEqual(rejected.saved, {})
    let progress = applyReply(result, draft, review, true)
    assert.deepEqual(progress.answers, { pm_kisan_family_land: true, pm_kisan_land_history: true })
    assert.equal(currentQuestion(result, progress).prompt, prompts[4])
    for (let i = 0; i < 2; i++) progress = applyReply(result, progress, currentQuestion(result, progress), false)
    assert.equal(currentQuestion(result, progress).prompt, prompts[7])
    assert.equal(progress.answers.pm_kisan_no_exclusions, undefined)
    assert.equal(reviewReplies(language, prompts, {}), null)
  }
})

test('an exclusion in a confirmed reply stops the interview without clearing the other checks', () => {
  const result = { response_language: 'en', missing_facts: [exclusions] }
  const prompts = pendingPrompts(result, start)
  const review = reviewReplies('en', prompts, { 0: false, 1: true, 2: false })
  const next = applyReply(result, { ...start, review }, review, true)
  assert.equal(next.answers.pm_kisan_no_exclusions, false)
})

test('language changes preserve inheritance, pending confirmation and saved future replies', () => {
  const en = { response_language: 'en', missing_facts: [history, exclusions] }
  const hi = { ...en, response_language: 'hi' }
  const pa = { ...en, response_language: 'pa' }
  const first = applyReply(en, start, currentQuestion(en, start), false)
  const prompts = pendingPrompts(en, first)
  const review = reviewReplies('en', prompts, { 0: true, 2: false })
  const draft = translateProgress({ ...first, review }, 'hi')
  assert.match(draft.review.prompt, /विरासत/)
  assert.equal(draft.answers[history.field], undefined)
  const next = applyReply(hi, draft, draft.review, true)
  assert.equal(next.step, 2)
  const switched = translateProgress(next, 'pa')
  assert.match(currentQuestion(pa, switched).prompt, /ਰਿਕਾਰਡ/)
  const completed = applyReply(pa, switched, currentQuestion(pa, switched), true)
  assert.equal(completed.answers[history.field], true)
  assert.equal(currentQuestion(pa, completed).field, exclusions.field)
  assert.equal(completed.step, 1)
})

test('changing language mid-exclusion keeps the current exception and earlier replies', () => {
  let progress = start
  let result = { response_language: 'en', missing_facts: [exclusions] }
  for (const value of [false, false, false, true, false]) {
    progress = applyReply(result, progress, currentQuestion(result, progress), value)
  }
  assert.equal(progress.detail, 1)
  for (const code of ['hi', 'pa', 'en']) {
    result = { ...result, response_language: code }
    progress = translateProgress(progress, code)
    assert.equal(progress.detail, 1)
    const next = applyReply(result, progress, currentQuestion(result, progress), false)
    assert.equal(next.detail, 2)
  }
})

test('CRM translations preserve the chosen baler, shape and original view', () => {
  const options = [{ value: 'baler:medium', label: 'Round over 16 to 25 kg' }]
  const fact = { field: 'crm_variant', options, scheme_ids: ['punjab-crm'] }
  const hindi = { ...fact, options: [{ value: 'baler:medium', label: 'गोल 16 से अधिक, 25 किलो तक' }] }
  const result = { response_language: 'en', request: { crmMachine: 'baler' }, answer: 'Closed',
    missing_facts: [fact], interview_translations: { hi: { answer: 'बंद', missing_facts: [hindi] } } }
  const translated = switchInterviewLanguage(result, 'hi')
  const question = currentQuestion(translated, translateProgress({ ...start, baleShape: 'round' }, 'hi'))
  assert.match(question.prompt, /कितने किलो/)
  assert.equal(translated.request.crmMachine, 'baler')
  assert.equal(spokenChoice(question, 'बीस किलो'), 'baler:medium')
  assert.equal(switchInterviewLanguage(translated, 'en').answer, result.answer)
  assert.throws(() => switchInterviewLanguage(result, 'pa'))
})

test('ownership takes the short path, later inheritance requires its own record check', () => {
  const result = { response_language: 'en', missing_facts: [history] }
  const first = currentQuestion(result, start)
  assert.equal(advance(start, first, true).answers[history.field], true)
  const later = advance(start, first, false)
  assert.equal(later.answers[history.field], undefined)
  const inherited = currentQuestion(result, later)
  assert.equal(advance(later, inherited, false).answers[history.field], false)
  const transfer = advance(later, inherited, true)
  const registered = currentQuestion(result, transfer)
  assert.match(registered.prompt, /land records/)
  assert.equal(advance(transfer, registered, false).answers[history.field], false)
  assert.equal(advance(transfer, registered, true).answers[history.field], true)
})

test('negative screens skip only the covered details in each language', () => {
  for (const language of ['en', 'hi', 'pa']) {
    const result = { response_language: language, missing_facts: [exclusions] }
    let progress = start
    const prompts = new Set()
    for (let i = 0; i < 7; i++) {
      const fact = currentQuestion(result, progress)
      prompts.add(fact.prompt)
      assert.equal(progress.answers[exclusions.field], undefined)
      assert.equal(advance(progress, fact, undefined), progress)
      assert.equal(spokenChoice(fact, 'maybe'), undefined)
      assert.equal(spokenChoice(fact, fact.options[0].label), false)
      progress = advance(progress, fact, false)
    }
    assert.equal(prompts.size, 7)
    assert.equal(currentQuestion(result, progress), null)
    assert.equal(progress.answers[exclusions.field], true)
  }
})

test('adaptive screening agrees with all 1,024 combinations of the ten original exclusions', () => {
  const result = { response_language: 'en', missing_facts: [exclusions] }
  for (let mask = 0; mask < 1024; mask++) {
    const flags = Array.from({ length: 10 }, (_, i) => Boolean(mask & (1 << i)))
    const [institution, duplicate, tax, constitutional, minister, mayor, job, pension, professional, nri] = flags
    const replies = [institution, duplicate, tax]
    const office = constitutional || minister || mayor
    replies.push(office)
    if (office) replies.push(constitutional, minister, mayor)
    replies.push(job || pension)
    if (job || pension) replies.push(job, pension)
    replies.push(professional, nri)

    let progress = start
    for (const reply of replies) {
      const fact = currentQuestion(result, progress)
      if (!fact) break
      progress = advance(progress, fact, reply)
    }
    assert.equal(progress.answers[exclusions.field], !flags.some(Boolean), String(mask))
  }
})

test('a broad yes can still clear both groups when the specific exclusions do not apply', () => {
  const result = { response_language: 'en', missing_facts: [exclusions] }
  let progress = start
  for (const value of [false, false, false, true, false, false, false, true]) {
    progress = advance(progress, currentQuestion(result, progress), value)
  }
  const job = currentQuestion(result, progress)
  assert.match(job.prompt, /MTS, Class four and Group D/)
  progress = advance(progress, job, false)
  const pension = currentQuestion(result, progress)
  assert.match(pension.prompt, /ten thousand rupees a month or more/)
  assert.equal(advance(progress, pension, true).answers[exclusions.field], false)
  for (const value of [false, false, false]) {
    progress = advance(progress, currentQuestion(result, progress), value)
  }
  assert.equal(progress.answers[exclusions.field], true)
})

test('matches localized boolean options and never takes an unclear exclusion response as confirmation', () => {
  const normal = { field: 'owns_land', type: 'boolean', options: [{ value: false, label: 'No' }] }
  assert.equal(spokenChoice(normal, 'ਨਹੀਂ'), false)
  assert.equal(spokenChoice(normal, 'हाँ।'), true)
  const exclusions = {
    field: 'pm_kisan_no_exclusions', type: 'boolean',
    options: [{ value: false, label: 'An exclusion applies' }, { value: true, label: 'None apply' }],
  }
  assert.equal(spokenChoice(exclusions, 'None apply.'), true)
  assert.equal(spokenChoice(exclusions, 'An exclusion applies.'), false)
  assert.equal(spokenChoice(exclusions, 'No.'), undefined)
  assert.equal(spokenChoice(exclusions, 'I’m not sure.'), undefined)
})
