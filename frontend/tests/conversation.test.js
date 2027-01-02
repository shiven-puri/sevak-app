import assert from 'node:assert/strict'
import test from 'node:test'
import { asksAboutFit, followUpMachine, guidanceHistory, machineGuidance, readConversation, asksForRecall, saveConversation } from '../src/conversation.js'
import { needsGuidance } from '../src/spokenReply.js'

const profile = { state: 'PB' }
const history = [
  { farmer: 'CRM', assistant: 'Which state?' },
  { farmer: 'ਪੰਜਾਬ', assistant: 'Who is applying?' },
  { farmer: 'For myself', assistant: 'Which machine?' },
  { farmer: 'पता नहीं', assistant: 'What do you want to do?' },
]
const session = {
  history, progress: { answers: {}, step: 0 }, promptMode: { kind: 'help', prompt: history.at(-1).assistant },
  result: { request: { query: 'CRM' }, response_language: 'en', farmer_profile: profile, missing_facts: [] },
}

test('restore the interview after reload, excluding temporary PDF URLs, and clear on reset', () => {
  const data = new Map()
  const storage = () => ({ getItem: key => data.get(key), setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key) })
  saveConversation(storage, { ...session, result: { ...session.result, download: { url: 'blob:old' } } })
  assert.deepEqual(readConversation(storage, profile), session)
  assert.equal(readConversation(storage, {}), null)
  saveConversation(storage, null)
  assert.equal(data.size, 0)
  assert.equal(readConversation(storage, profile), null)
})

test('blocked or malformed session storage does not prevent an interview', () => {
  const blocked = () => { throw new Error('disabled') }
  saveConversation(blocked, session)
  assert.equal(readConversation(blocked, profile), null)
  assert.equal(readConversation(() => ({ getItem: () => '{' }), profile), null)
})

test('guidance includes earlier questions across fields and languages, with whole turns only', () => {
  assert.deepEqual(guidanceHistory(history), history)
  const long = Array(6).fill({ farmer: 'x', assistant: 'a'.repeat(11000) })
  assert.deepEqual(guidanceHistory(long), long.slice(1))
  assert.equal(long.length, 6)
  assert.equal(guidanceHistory(Array(513).fill(history[0])).length, 512)
})

test('recall requests go to guidance before interpreting choices', () => {
  for (const question of ['What did I say earlier?', 'मैंने पहले क्या कहा था?', 'ਮੈਂ ਪਹਿਲਾਂ ਕੀ ਕਿਹਾ ਸੀ?']) {
    assert.equal(needsGuidance(question), true)
  }
  assert.equal(needsGuidance('Happy Seeder'), false)
})

test('route natural recall questions to the model, including both questions from the screenshot', () => {
  for (const input of [
    'what machine had i selected', 'what machine did i want to buy', 'which one did I pick?',
    'What did I say I wanted to sow earlier?', 'मैंने पहले क्या बोना चाहा था?', 'ਮੈਂ ਪਹਿਲਾਂ ਕੀ ਬੀਜਣਾ ਸੀ?',
  ]) assert.equal(asksForRecall(input), true, input)
  for (const input of ['Happy Seeder', 'Which machine should I choose?', 'Am I eligible for CRM?']) {
    assert.equal(asksForRecall(input), false, input)
  }
})

test('machine fit stays on CRM across recall and refresh while explicit scheme changes pass through', () => {
  const result = { closed_scheme: { id: 'punjab-crm' }, request: { crmMachine: 'happy:10' } }
  for (const input of ['Would that be the right choice for me?', 'क्या यह मेरे लिए सही है?', 'ਕੀ ਇਹ ਮੇਰੇ ਲਈ ਸਹੀ ਹੈ?']) {
    assert.equal(asksAboutFit(input), true)
    assert.equal(followUpMachine(result, null, input), 'happy:10')
    assert.equal(followUpMachine(result, { field: 'crm_variant' }, input), 'happy:10')
  }
  assert.equal(followUpMachine(result, null, 'I want to leave the straw on top'), 'happy:10')
  for (const input of ['Tell me about PM-KISAN', 'Am I eligible?', 'What machine did I want to buy?']) {
    assert.equal(followUpMachine(result, null, input), undefined)
  }
  assert.equal(followUpMachine(result, { field: 'crm_variant' }, 'ten tines'), undefined)
  assert.equal(followUpMachine(null, null, 'Is that right for me?'), undefined)
})

test('a circular baler reply becomes an explanation and recency prevents alternating repeats', () => {
  const circular = 'A baler makes bales.'
  const explanation = machineGuidance('en', 'What does that mean?', '', circular)
  assert.match(explanation, /presses.*bundles/)
  const next = machineGuidance('en', 'Still confused', explanation, circular)
  assert.match(next, /straw rake/)
  const history = [{ assistant: explanation }, { assistant: next }]
  const action = machineGuidance('en', 'What are rows?', next, explanation.toUpperCase(), history)
  assert.match(action, /say Baler/)
  assert.match(machineGuidance('en', 'Actually I want to sow wheat', action, circular), /Happy Seeder/)
  const useful = 'What would you like to do with the straw?'
  assert.equal(machineGuidance('en', 'Help me', action, useful), useful)
  const repeated = machineGuidance('en', 'What is a bale?', 'Rows or bundles?',
    'A bale is loose straw pressed into a compact bundle. Rows or bundles?')
  assert.match(repeated, /compact bundle/)
  assert.doesNotMatch(repeated, /Rows or bundles/)
  const detail = 'A bale is a compact round or rectangular bundle of straw.'
  assert.equal(machineGuidance('en', 'What is a bale?', 'Which machine name should we check?',
    detail + ' Since you want bundles, which machine name should we check?'), detail)
})

test('offline CRM help explains the work and the machines without choosing one', () => {
  for (const [lang, unsure, wheat, bundles, seeder, baler] of [
    ['en', "I don't know", 'sow wheat', 'make bundles', 'Happy Seeder', 'baler'],
    ['hi', 'पता नहीं', 'गेहूँ', 'गाँठें', 'हैप्पी सीडर', 'बेलर'],
    ['pa', 'ਪਤਾ ਨਹੀਂ', 'ਕਣਕ', 'ਗੰਢਾਂ', 'ਹੈਪੀ ਸੀਡਰ', 'ਬੇਲਰ'],
  ]) {
    const first = machineGuidance(lang, unsure)
    const second = machineGuidance(lang, unsure, first)
    const third = machineGuidance(lang, unsure, second)
    assert.equal(new Set([first, second, third]).size, 3)
    assert.ok(second.includes(seeder))
    assert.ok(third.includes(baler))
    assert.equal(machineGuidance(lang, wheat), second)
    assert.equal(machineGuidance(lang, bundles), third)
  }
})
