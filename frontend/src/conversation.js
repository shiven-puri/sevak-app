// The transcript is for interview guidance only. Never merge it into farmer_profile.
const key = 'pks_conversation_v1'

// Only route the request here. Gemini interprets the conversation, including corrections.
export function asksForRecall(input) {
  return /\b(?:what|which)\b.*\b(?:did i|had i|have i|i had|i chose|i selected|was my|were my)\b/i.test(input)
    || /\b(?:do you remember|remind me|can you recall|what i (?:said|chose|selected|wanted))\b/i.test(input)
    || /मैंने .*?(?:क्या|कौन|चुन|बताया)|याद है|याद दिला|ਮੈਂ .*?(?:ਕੀ|ਕਿਹੜ|ਚੁਣ|ਦੱਸਿਆ)|ਯਾਦ ਹੈ|ਯਾਦ ਕਰਾ/.test(input)
}

export function asksAboutFit(input) {
  return /\b(choice|fit|suit\w*|right|good|better|buy|recommend\w*)\b|सही|ठीक|बेहतर|खरीद|ਸਹੀ|ਠੀਕ|ਵਧੀਆ|ਖਰੀਦ/i.test(input)
}

export function followUpMachine(result, fact, input) {
  const machine = result?.request?.crmMachine
  if (result?.closed_scheme?.id !== 'punjab-crm' || !machine || machine === 'other') return
  if (asksForRecall(input)) return
  // Explicit scheme requests go directly to the existing query pipeline.
  if (/\b(pm[\s-]*kisan|kusum|eligible|eligibility|qualify|subsidy|documents?|apply|applications?)\b|पीएम किसान|पात्र|सब्सिडी|आवेदन|ਪੀਐਮ ਕਿਸਾਨ|ਯੋਗਤਾ|ਸਬਸਿਡੀ|ਅਰਜ਼ੀ/i.test(input)) return
  // Keep short variant replies (such as "ten tines") on the deterministic path.
  if (fact && !asksAboutFit(input)) return
  return machine
}

export function readConversation(storage, profile) {
  try {
    const saved = JSON.parse(storage().getItem(key))
    if (!saved || !Array.isArray(saved.history) || !saved.history.every(turn =>
      typeof turn?.farmer === 'string' && typeof turn.assistant === 'string')) return null
    if (!saved.result?.request?.query || !saved.progress?.answers ||
        !Array.isArray(saved.result.missing_facts) ||
        JSON.stringify(saved.result.farmer_profile) !== JSON.stringify(profile)) return null
    return saved
  } catch {
    return null
  }
}

export function saveConversation(storage, session) {
  try {
    if (!session) return storage().removeItem(key)
    // A PDF blob URL is only valid in the page that created it.
    const { download, ...result } = session.result
    storage().setItem(key, JSON.stringify({ ...session, result }))
  } catch {
    // If storage is blocked or full, continue in memory without restoring stale answers.
    try { storage().removeItem(key) } catch { /* storage unavailable */ }
  }
}

// Keep every exchange locally. Bound each Gemini request by text size, not a
// rolling one-turn window. Keep complete pairs and never split a farmer's reply.
export function guidanceHistory(history) {
  let remaining = 64000
  let start = history.length
  while (start) {
    const { farmer, assistant } = history[start - 1]
    remaining -= farmer.length + assistant.length
    if (remaining < 0 || history.length - start === 512) break
    start--
  }
  return history.slice(start)
}

// Same distinctions as the CRM guidance notes. Never select equipment for the farmer.
const machineHelp = {
  en: [
    'You don’t need to know the name. After harvesting paddy, what do you want to do with the straw — sow wheat through it or make bundles?',
    'Happy Seeder sows wheat and leaves straw on top. Super Seeder mixes straw into the soil while sowing. Where do you want the straw to stay?',
    'A baler picks up loose straw and presses it into tight bundles called bales. Do you want bundles or just rows of loose straw?',
    'A straw rake gathers straw into rows. A baler presses it into round or rectangular bundles. Which name would you like to check?',
  ],
  hi: [
    'नाम जानना ज़रूरी नहीं है। धान काटने के बाद आप पराली में गेहूँ बोना चाहते हैं या पराली की गाँठें बनाना चाहते हैं?',
    'हैप्पी सीडर गेहूँ बोता है और पराली ऊपर छोड़ता है। सुपर सीडर बुवाई के साथ पराली मिट्टी में मिलाता है। आप पराली कहाँ रखना चाहेंगे?',
    'बेलर ढीली पराली उठाकर उसे दबाता है और कसी हुई गाँठें बनाता है। आपको गाँठें चाहिए या सिर्फ़ पराली की कतारें?',
    'स्ट्रॉ रेक पराली को कतारों में इकट्ठा करता है। बेलर उसे दबाकर गोल या चौकोर गाँठें बनाता है। आप किस मशीन के बारे में जाँच करना चाहते हैं?',
  ],
  pa: [
    'ਨਾਂ ਪਤਾ ਹੋਣਾ ਜ਼ਰੂਰੀ ਨਹੀਂ। ਝੋਨਾ ਵੱਢਣ ਤੋਂ ਬਾਅਦ ਤੁਸੀਂ ਪਰਾਲੀ ਵਿੱਚ ਕਣਕ ਬੀਜਣੀ ਹੈ ਜਾਂ ਪਰਾਲੀ ਦੀਆਂ ਗੰਢਾਂ ਬਣਾਉਣੀਆਂ ਹਨ?',
    'ਹੈਪੀ ਸੀਡਰ ਕਣਕ ਬੀਜਦਾ ਹੈ ਤੇ ਪਰਾਲੀ ਉੱਪਰ ਛੱਡਦਾ ਹੈ। ਸੁਪਰ ਸੀਡਰ ਬਿਜਾਈ ਵੇਲੇ ਪਰਾਲੀ ਮਿੱਟੀ ਵਿੱਚ ਮਿਲਾਉਂਦਾ ਹੈ। ਤੁਸੀਂ ਪਰਾਲੀ ਕਿੱਥੇ ਰੱਖਣੀ ਚਾਹੁੰਦੇ ਹੋ?',
    'ਬੇਲਰ ਖਿੱਲਰੀ ਪਰਾਲੀ ਚੁੱਕ ਕੇ ਦਬਾਉਂਦਾ ਹੈ ਤੇ ਘੁੱਟੀਆਂ ਹੋਈਆਂ ਗੰਢਾਂ ਬਣਾਉਂਦਾ ਹੈ। ਤੁਹਾਨੂੰ ਗੰਢਾਂ ਚਾਹੀਦੀਆਂ ਹਨ ਜਾਂ ਸਿਰਫ਼ ਪਰਾਲੀ ਦੀਆਂ ਕਤਾਰਾਂ?',
    'ਸਟਰਾਅ ਰੇਕ ਪਰਾਲੀ ਨੂੰ ਕਤਾਰਾਂ ਵਿੱਚ ਇਕੱਠਾ ਕਰਦਾ ਹੈ। ਬੇਲਰ ਇਸ ਨੂੰ ਦਬਾ ਕੇ ਗੋਲ ਜਾਂ ਚੌਰਸ ਗੰਢਾਂ ਬਣਾਉਂਦਾ ਹੈ। ਤੁਸੀਂ ਕਿਹੜੀ ਮਸ਼ੀਨ ਬਾਰੇ ਪੁੱਛਣਾ ਚਾਹੁੰਦੇ ਹੋ?',
  ],
}

function comparable(text) {
  return text.toLowerCase().replace(/[\p{P}\s]+/gu, ' ').trim()
}

export function machineGuidance(language, transcript, previous, message, history = []) {
  const steps = machineHelp[language]
  const recent = history.slice(-4).map(turn => comparable(turn.assistant))
  const last = typeof previous === 'string' ? previous : ''
  recent.push(comparable(last))
  if (message && !recent.includes(comparable(message))) {
    const question = message.match(/[^.!?।？]*[?？]$/u)?.[0]
    const ending = question && comparable(question).split(' ').slice(-6).join(' ')
    if (ending && !recent.some(line => line.endsWith(ending))) return message
    // Keep a useful new explanation even if the closing question repeats.
    const explanation = question ? message.slice(0, -question.length).trim() : message
    if (question && explanation.length >= 45) return explanation
    if (explanation.length >= 45) return explanation + ' ' + {
      en: 'Which machine would you like to check?',
      hi: 'किस मशीन के बारे में जाँच करें?',
      pa: 'ਕਿਹੜੀ ਮਸ਼ੀਨ ਬਾਰੇ ਜਾਣਨਾ ਚਾਹੁੰਦੇ ਹੋ?',
    }[language]
  }
  const bundles = /\b(bal(e|es|er|ing)|bundles?|rake|rows?)\b|गाँठ|गांठ|बेलर|रेक|ਗੰਢ|ਬੇਲਰ|ਰੇਕ/i
  const sowing = /\b(sow|wheat|seed|soil|surface|mulch)\b|गेहूँ|गेहूं|बोना|मिट्टी|ਕਣਕ|ਬੀਜ|ਮਿੱਟੀ/i.test(transcript)
  if (sowing && previous !== steps[1]) return steps[1]
  if (bundles.test(transcript) || (last !== steps[0] && bundles.test(last)) || bundles.test(message || '')) {
    if (previous === steps[3]) return {
      en: 'For rows, say Straw Rake. For tight bundles, say Baler. If you need time to check, say stop.',
      hi: 'कतारों के लिए स्ट्रॉ रेक कहें। कसी हुई गाँठों के लिए बेलर कहें। समय चाहिए तो रुकें कहें।',
      pa: 'ਕਤਾਰਾਂ ਲਈ ਸਟਰਾਅ ਰੇਕ ਕਹੋ। ਘੁੱਟੀਆਂ ਗੰਢਾਂ ਲਈ ਬੇਲਰ ਕਹੋ। ਸਮਾਂ ਚਾਹੀਦਾ ਹੈ ਤਾਂ ਰੁਕੋ ਕਹੋ।',
    }[language]
    return previous === steps[2] || /\b(rake|rows?)\b|रेक|ਰੇਕ/i.test(transcript) ? steps[3] : steps[2]
  }
  return steps[(steps.indexOf(previous) + 1) % steps.length]
}
