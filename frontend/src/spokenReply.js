const yes = ['yes', 'yes i do', 'yes we do', 'yes we did', 'हाँ', 'हां', 'ਹਾਂ', 'ਹਾਂ ਜੀ', 'ਜੀ ਹਾਂ', 'जी हाँ', 'जी हां', 'हां जी', 'हाँ जी', 'haan', 'han']
const no = ['no', 'no i do not', 'no we do not', 'नहीं', 'नहीं जी', 'जी नहीं', 'ਨਹੀਂ', 'ਨਹੀਂ ਜੀ', 'ਜੀ ਨਹੀਂ', 'nahi', 'nahin']

function normalized(text) {
  return text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
}

export function isShortConfirmation(transcript) {
  return [...yes, ...no].includes(normalized(transcript))
}

export function asksForExplanation(transcript) {
  const reply = normalized(transcript)
  return /^(please )?help( me)?$/.test(reply)
    || /\b(explain|clarify|rephrase|simplify|what (do you mean|does .+ mean|is meant by)|what s .+ mean|don t understand|didn t understand|do not understand|simpler words|not clear)\b/.test(reply)
    || /\b(samjha\w*|samajh (mein )?nahi\w*|kya matlab|ki matlab|matlab (kya|ki))\b/.test(reply)
    || /समझा|समझ( में)? नहीं|नहीं समझ|मतलब|क्या अर्थ|आसान भाषा|सरल शब्द/.test(reply)
    || /ਸਮਝਾ|ਸਮਝ (ਨਹੀਂ|ਨੀ)|ਨਹੀਂ ਸਮਝ|ਮਤਲਬ|ਕੀ ਅਰਥ|ਸੌਖੇ ਸ਼ਬਦ|ਸੌਖੀ ਭਾਸ਼ਾ/.test(reply)
}

export function isStopReply(transcript) {
  return ['stop', 'cancel', 'stop listening', 'रुकें', 'रुको', 'बंद करो', 'बस', 'ਬੱਸ', 'ਰੁਕੋ', 'ਬੰਦ ਕਰੋ'].includes(normalized(transcript))
}

export function spokenChoice(fact, transcript) {
  const reply = normalized(transcript)
  if (fact.field === 'state' && ['punjab', 'पंजाब', 'ਪੰਜਾਬ'].includes(reply)) return 'PB'
  if (fact.field === 'applicant_type') {
    if (['individual', 'myself', 'for myself', 'i am an individual farmer', 'अपने लिए', 'खुद के लिए', 'ਆਪਣੇ ਲਈ', 'ਖੁਦ ਲਈ'].includes(reply)) return 'individual'
    if (['fpo', 'f p o', 'एफपीओ', 'ਐਫਪੀਓ'].includes(reply)) return 'fpo'
  }
  const choice = fact.options.find(({ label }) => normalized(label) === reply)
  if (choice) return choice.value
  if (fact.type !== 'boolean') return undefined
  // A personal denial cannot rule out other family members.
  if (fact.field.startsWith('pm_kisan_') && reply === 'no i do not') return undefined
  if (yes.includes(reply)) return true
  if (fact.field === 'pm_kisan_no_exclusions' && fact.step === undefined) return undefined
  if (no.includes(reply)) return false
}
