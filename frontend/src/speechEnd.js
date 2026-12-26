export const silenceToSubmitMs = 2_500
export const initialSilenceMs = 10_000
const minimumSpeechMs = 100
const audibleLevel = 0.015

// A little sustained sound starts the turn; brief quiet gaps don't end it.
export function watchSpeech(startedAt) {
  let audibleSince = null
  let lastSpeechAt = null

  return (level, now) => {
    if (level >= audibleLevel) {
      audibleSince ??= now
      if (lastSpeechAt !== null || now - audibleSince >= minimumSpeechMs) lastSpeechAt = now
    } else {
      audibleSince = null
    }

    if (lastSpeechAt !== null) {
      return now - lastSpeechAt >= silenceToSubmitMs ? 'finished' : 'listening'
    }
    return now - startedAt >= initialSilenceMs ? 'noSpeech' : 'listening'
  }
}
