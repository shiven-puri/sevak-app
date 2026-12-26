import assert from 'node:assert/strict'
import { test } from 'node:test'
import { watchSpeech } from '../src/speechEnd.js'

test('keeps listening through a short pause and submits after 2.5 seconds of quiet', () => {
  const sample = watchSpeech(0)
  assert.equal(sample(0.05, 600), 'listening')
  assert.equal(sample(0.05, 750), 'listening')
  assert.equal(sample(0.001, 2_700), 'listening')
  assert.equal(sample(0.05, 2_900), 'listening')
  assert.equal(sample(0.001, 5_399), 'listening')
  assert.equal(sample(0.001, 5_400), 'finished')
})

test('a click or a quiet room never starts a speech turn', () => {
  const sample = watchSpeech(0)
  assert.equal(sample(0.001, 5_000), 'listening')
  assert.equal(sample(0.07, 5_050), 'listening')
  assert.equal(sample(0.001, 5_100), 'listening')
  assert.equal(sample(0.001, 9_999), 'listening')
  assert.equal(sample(0.001, 10_000), 'noSpeech')
})

test('gives the farmer time to start speaking', () => {
  const sample = watchSpeech(0)
  assert.equal(sample(0.05, 9_800), 'listening')
  assert.equal(sample(0.05, 9_950), 'listening')
  assert.equal(sample(0.001, 10_500), 'listening')
  assert.equal(sample(0.001, 12_450), 'finished')
})
