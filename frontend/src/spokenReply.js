const yes = ['yes', 'yes i do', 'yes we do', 'yes we did', 'हाँ', 'हां', 'ਹਾਂ', 'ਹਾਂ ਜੀ', 'ਜੀ ਹਾਂ', 'जी हाँ', 'जी हां', 'हां जी', 'हाँ जी', 'haan', 'han']
const no = ['no', 'no i do not', 'no we do not', 'नहीं', 'नहीं जी', 'जी नहीं', 'ਨਹੀਂ', 'ਨਹੀਂ ਜੀ', 'ਜੀ ਨਹੀਂ', 'nahi', 'nahin']

function normalized(text) {
  return text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
}

export function isShortConfirmation(transcript) {
  return [...yes, ...no].includes(normalized(transcript))
}

// Bind the confirmation to the option actually named in the app's current prompt.
export function machineProposal(fact, reply, language) {
  if (fact.field !== 'crm_machine' || !reply.proposed_machine) return
  const option = fact.options.find(item => item.label === reply.proposed_machine && item.value !== 'other')
  if (!option) return
  const question = {
    en: `Shall we select ${option.label}?`,
    hi: `क्या हम ${option.label} चुनें?`,
    pa: `ਕੀ ਅਸੀਂ ${option.label} ਚੁਣੀਏ?`,
  }[language]
  const detail = reply.message.replace(/[^.!?।？]*[?？]\s*$/u, '').trim()
  const explanation = /[?？]/.test(detail) ? '' : detail
  const prompt = [explanation, question].filter(Boolean).join(' ')
  return { kind: 'help', proposedMachine: option.value, message: prompt, prompt }
}

export function confirmedMachine(fact, mode, transcript) {
  if (fact.field !== 'crm_machine' || mode?.kind !== 'help' || !mode.proposedMachine) return
  if (!fact.options.some(item => item.value === mode.proposedMachine && item.value !== 'other')) return
  if (/[?？]/.test(transcript)) return
  const reply = normalized(transcript)
  if (no.includes(reply)) return false
  if (yes.includes(reply) || ['yes please', 'yes select it', 'yes go ahead'].includes(reply)) return mode.proposedMachine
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
  if (/\b(what did (i|you|we) (say|tell|discuss|ask|choose)|remind me|do you remember|as i said earlier)\b|पहले क्या|याद है|याद दिला|ਪਹਿਲਾਂ ਕੀ|ਯਾਦ ਹੈ|ਯਾਦ ਕਰਾ/.test(reply)) return true
  return /\b(don t know|dont know|do not know|no idea|not sure|unsure|confused|which (one|option|should)|help me (choose|decide)|what should i|compare|difference between|pata nahi\w*|samajh nahi\w*)\b/.test(reply)
    || /पता नहीं|नहीं पता|कौन सा चुन|क्या चुन|क्या लूँ|नहीं जान|फ़?र्क|समझ नहीं|पक्का नहीं/.test(reply)
    || /ਪਤਾ ਨਹੀਂ|ਨਹੀਂ ਪਤਾ|ਪਤਾ ਨੀ|ਕੀ ਚੁਣ|ਕਿਹੜਾ ਚੁਣ|ਨਹੀਂ ਜਾਣ|ਫ਼?ਰਕ|ਸਮਝ ਨਹੀਂ|ਪੱਕਾ ਨਹੀਂ/.test(reply)
}

export function isStopReply(transcript) {
  return ['stop', 'cancel', 'stop listening', 'रुकें', 'रुको', 'बंद करो', 'बस', 'ਬੱਸ', 'ਰੁਕੋ', 'ਬੰਦ ਕਰੋ'].includes(normalized(transcript))
}

// Only unwrap explicit choices. Questions, negations and competing names must not select anything.
function selectedName(reply) {
  const choice = reply
    .replace(/^(?:yes |ok |okay )?(?:i want(?: to buy)? |i would like(?: to buy)? |i d like |i choose |i selected |i ll go with |i will buy |let s go with |check )?(?:a |an |the )?/, '')
    .replace(/ please$/, '')
  const local = reply.match(/^(?:मुझे|मैं) (.+?) (?:चाहिए|खरीदना है|खरीदना चाहता हूँ|लेना है)$|^(?:ਮੈਨੂੰ|ਮੈਂ) (.+?) (?:ਚਾਹੀਦਾ ਹੈ|ਚਾਹੀਦਾ|ਖਰੀਦਣਾ ਹੈ|ਲੈਣਾ ਹੈ)$/)
  return local?.[1] ?? local?.[2] ?? choice
}

export function baleShape(reply) {
  const value = normalized(reply)
  if (/^(?:round(?: bales?)?|गोल|ਗੋਲ)$/.test(value)) return 'round'
  if (/^(?:rectangular(?: bales?)?|आयताकार|ਆਇਤਾਕਾਰ)$/.test(value)) return 'rect'
}

function baleVariant(fact, reply) {
  const match = reply.match(/^(?:(round|rectangular|गोल|आयताकार|ਗੋਲ|ਆਇਤਾਕਾਰ) )?(.+?)(?: ?(?:kg|kgs|kilograms?|kilos?|किलो|ਕਿਲੋ|ਕਿੱਲੋ))?$/)
  if (!match) return
  const shape = match[1] ? baleShape(match[1]) : fact.baleShape
  if (!shape) return
  const weights = [
    'sixteen|सोलह|ਸੋਲਾਂ', 'seventeen|सत्रह|ਸਤਾਰਾਂ', 'eighteen|अठारह|ਅਠਾਰਾਂ', 'nineteen|उन्नीस|ਉੱਨੀ',
    'twenty|बीस|ਵੀਹ', 'twenty one|इक्कीस|ਇੱਕੀ', 'twenty two|बाईस|ਬਾਈ', 'twenty three|तेईस|ਤੇਈ',
    'twenty four|चौबीस|ਚੌਵੀ', 'twenty five|पच्चीस|ਪੱਚੀ',
  ]
  const index = weights.findIndex(group => group.split('|').includes(match[2]))
  if (index < 0 && !/^\d+$/.test(match[2])) return
  const weight = index < 0 ? Number(match[2]) : 16 + index
  // Punjab CRM individual machines. No inference from weight alone (18–20 kg overlaps).
  let key
  if (shape === 'rect' && weight >= 18 && weight <= 20) key = 'rect'
  if (shape === 'round') {
    if (weight > 0 && weight <= 16) key = 'mini'
    else if (weight > 16 && weight <= 25) key = 'medium'
    else if (weight >= 180 && weight <= 200) key = 'big'
  }
  if (key) return fact.options.find(option => option.value === 'baler:' + key)?.value
}

function machineChoice(fact, reply) {
  if (['other', 'दूसरी', 'ਹੋਰ'].includes(reply)) return 'other'
  if (fact.field === 'crm_machine') {
    const names = {
      happy: ['happy seeder', 'हैप्पी सीडर', 'ਹੈਪੀ ਸੀਡਰ'],
      super: ['super seeder', 'सुपर सीडर', 'ਸੁਪਰ ਸੀਡਰ'],
      multi: ['multi crop super seeder', 'multicrop super seeder'],
      smart: ['smart seeder'], surface: ['surface seeder'], baler: ['baler', 'straw baler', 'bailer', 'baylor', 'बेलर', 'ਬੇਲਰ'],
      sms: ['super sms', 'super s m s'], slasher: ['rotary slasher', 'shrub master'],
      mounted: ['mounted mulcher', 'mounted straw chopper'], trailed: ['trailed straw chopper', 'chopper spreader'],
      drill: ['zero till seed cum fertilizer drill', 'spatial zero till drill'],
      reaper: ['crop reaper', 'reaper'], rake: ['straw rake'], loader: ['tractor mounted loader'],
      tedder: ['tractor drawn tedder'], plough: ['hydraulic reversible mb plough'],
      other: ['tractor', 'combine harvester', 'ट्रैक्टर', 'ਟਰੈਕਟਰ'],
    }
    const name = selectedName(reply)
    return fact.options.find(({ value, label }) => normalized(label) === name || names[value]?.includes(name))?.value
  }
  // Bales require both shape and weight. Other numeric shortcuts use a single measurement.
  const unit = fact.options[0].value.split(':')[0]
  reply = reply.replace(/[०-९੦-੯]/g, digit => String(digit.charCodeAt(0) - (digit < '੦' ? 0x966 : 0xa66)))
  if (unit === 'baler') return baleVariant(fact, reply)
  const units = {
    happy: / (tines?|दाँते|दांते|ਫਾਲੇ)$/, drill: / (tines?|दाँते|दांते|ਫਾਲੇ)$/,
    mounted: / (feet|ft|foot|फुट|ਫੁੱਟ)$/, plough: / (bottoms?|बॉटम|ਬੌਟਮ)$/,
  }
  if (!Object.hasOwn(units, unit)) return undefined
  const number = reply.replace(units[unit], '')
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
  if ((fact.field === 'crm_machine' || fact.baler) && /[?？]/.test(transcript)) return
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
