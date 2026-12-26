const yes = ['yes', 'yes i do', 'yes we do', 'yes we did', 'हाँ', 'हां', 'ਹਾਂ', 'ਹਾਂ ਜੀ', 'ਜੀ ਹਾਂ', 'जी हाँ', 'जी हां', 'हां जी', 'हाँ जी', 'haan', 'han']
const no = ['no', 'no i do not', 'no we do not', 'नहीं', 'नहीं जी', 'जी नहीं', 'ਨਹੀਂ', 'ਨਹੀਂ ਜੀ', 'ਜੀ ਨਹੀਂ', 'nahi', 'nahin']

function normalized(text) {
  return text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
}

export function isShortConfirmation(transcript) {
  return [...yes, ...no].includes(normalized(transcript))
}

export function isStopReply(transcript) {
  return ['stop', 'cancel', 'stop listening', 'रुकें', 'रुको', 'बंद करो', 'बस', 'ਬੱਸ', 'ਰੁਕੋ', 'ਬੰਦ ਕਰੋ'].includes(normalized(transcript))
}

export function spokenChoice(fact, transcript) {
  const reply = normalized(transcript)
  if (fact.field === 'state' && ['punjab', 'पंजाब', 'ਪੰਜਾਬ'].includes(reply)) return 'PB'
  const choice = fact.options.find(({ label }) => normalized(label) === reply)
  if (choice) return choice.value
  if (fact.type !== 'boolean') return undefined
  // A personal denial cannot rule out other family members.
  if (fact.field.startsWith('pm_kisan_') && reply === 'no i do not') return undefined
  if (yes.includes(reply)) return true
  if (fact.field === 'pm_kisan_no_exclusions' && fact.step === undefined) return undefined
  if (no.includes(reply)) return false
}
