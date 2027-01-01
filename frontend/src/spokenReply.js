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

export function needsGuidance(transcript) {
  const reply = normalized(transcript)
  return /\b(don t know|dont know|do not know|no idea|not sure|unsure|confused|which (one|option|should)|help me (choose|decide)|what should i|compare|difference between|pata nahi\w*|samajh nahi\w*)\b/.test(reply)
    || /पता नहीं|नहीं पता|कौन सा चुन|क्या चुन|क्या लूँ|नहीं जान|फ़?र्क|समझ नहीं|पक्का नहीं/.test(reply)
    || /ਪਤਾ ਨਹੀਂ|ਨਹੀਂ ਪਤਾ|ਪਤਾ ਨੀ|ਕੀ ਚੁਣ|ਕਿਹੜਾ ਚੁਣ|ਨਹੀਂ ਜਾਣ|ਫ਼?ਰਕ|ਸਮਝ ਨਹੀਂ|ਪੱਕਾ ਨਹੀਂ/.test(reply)
}

export function isStopReply(transcript) {
  return ['stop', 'cancel', 'stop listening', 'रुकें', 'रुको', 'बंद करो', 'बस', 'ਬੱਸ', 'ਰੁਕੋ', 'ਬੰਦ ਕਰੋ'].includes(normalized(transcript))
}

function machineChoice(fact, reply) {
  if (['other', 'दूसरी', 'ਹੋਰ'].includes(reply)) return 'other'
  if (fact.field === 'crm_machine') {
    const names = {
      happy: ['happy seeder', 'हैप्पी सीडर', 'ਹੈਪੀ ਸੀਡਰ'],
      super: ['super seeder', 'सुपर सीडर', 'ਸੁਪਰ ਸੀਡਰ'],
      multi: ['multi crop super seeder', 'multicrop super seeder'],
      smart: ['smart seeder'], surface: ['surface seeder'], baler: ['baler'],
      sms: ['super sms', 'super s m s'], slasher: ['rotary slasher', 'shrub master'],
      mounted: ['mounted mulcher', 'mounted straw chopper'], trailed: ['trailed straw chopper', 'chopper spreader'],
      drill: ['zero till seed cum fertilizer drill', 'spatial zero till drill'],
      reaper: ['crop reaper', 'reaper'], rake: ['straw rake'], loader: ['tractor mounted loader'],
      tedder: ['tractor drawn tedder'], plough: ['hydraulic reversible mb plough'],
      other: ['tractor', 'combine harvester', 'ट्रैक्टर', 'ਟਰੈਕਟਰ'],
    }
    return fact.options.find(({ value }) => names[value]?.includes(reply))?.value
  }
  // Numeric shortcuts only for a single measurement, never for bale ranges or reaper types.
  const unit = fact.options[0].value.split(':')[0]
  const units = {
    happy: / (tines?|दाँते|दांते|ਫਾਲੇ)$/, drill: / (tines?|दाँते|दांते|ਫਾਲੇ)$/,
    mounted: / (feet|ft|foot|फुट|ਫੁੱਟ)$/, plough: / (bottoms?|बॉटम|ਬੌਟਮ)$/,
  }
  if (!Object.hasOwn(units, unit)) return undefined
  const number = reply.replace(units[unit], '').replace(/[०-९੦-੯]/g, digit => String(digit.charCodeAt(0) - (digit < '੦' ? 0x966 : 0xa66)))
  const words = [
    'two दो ਦੋ', 'three तीन ਤਿੰਨ', 'four चार ਚਾਰ', 'five पाँच पांच ਪੰਜ', 'six छह ਛੇ', 'seven सात ਸੱਤ',
    'eight आठ ਅੱਠ', 'nine नौ ਨੌਂ', 'ten दस ਦਸ', 'eleven ग्यारह ਗਿਆਰਾਂ', 'twelve बारह ਬਾਰਾਂ',
    'thirteen तेरह ਤੇਰਾਂ', 'fourteen चौदह ਚੌਦਾਂ', 'fifteen पंद्रह ਪੰਦਰਾਂ',
  ]
  const index = words.findIndex(group => group.split(' ').includes(number))
  if (index < 0 && !/^\d+$/.test(number)) return undefined
  const key = unit + ':' + (index < 0 ? number : index + 2)
  return fact.options.some(option => option.value === key) ? key : 'other'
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
  if (fact.field === 'crm_machine' || fact.field === 'crm_variant') return machineChoice(fact, reply)
  if (fact.type !== 'boolean') return undefined
  // A personal denial cannot rule out other family members.
  if (fact.field.startsWith('pm_kisan_') && reply === 'no i do not') return undefined
  if (yes.includes(reply)) return true
  if (fact.field === 'pm_kisan_no_exclusions' && fact.step === undefined) return undefined
  if (no.includes(reply)) return false
}
