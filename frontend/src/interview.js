const yesNo = {
  en: ['No', 'Yes'],
  hi: ['नहीं', 'हाँ'],
  pa: ['ਨਹੀਂ', 'ਹਾਂ'],
}

const familyLand = [
  'Does the land record show farmland in your name, your spouse’s name or your minor child’s name?',
  'क्या खेती की ज़मीन आपके, आपके जीवनसाथी या आपके नाबालिग बच्चे के नाम दर्ज है?',
  'ਕੀ ਖੇਤੀ ਵਾਲੀ ਜ਼ਮੀਨ ਤੁਹਾਡੇ, ਤੁਹਾਡੇ ਜੀਵਨ ਸਾਥੀ ਜਾਂ ਤੁਹਾਡੇ ਨਾਬਾਲਗ ਬੱਚੇ ਦੇ ਨਾਮ ਦਰਜ ਹੈ?',
]
const ownership = [
  'Did your family own this land on 1 February 2019?',
  'क्या 1 फ़रवरी 2019 को यह ज़मीन आपके परिवार की थी?',
  'ਕੀ 1 ਫ਼ਰਵਰੀ 2019 ਨੂੰ ਇਹ ਜ਼ਮੀਨ ਤੁਹਾਡੇ ਪਰਿਵਾਰ ਦੀ ਸੀ?',
]
const inheritance = [
  'Did your family inherit the land after the owner died?',
  'क्या मालिक की मृत्यु के बाद यह ज़मीन आपके परिवार को विरासत में मिली?',
  'ਕੀ ਮਾਲਕ ਦੀ ਮੌਤ ਤੋਂ ਬਾਅਦ ਇਹ ਜ਼ਮੀਨ ਤੁਹਾਡੇ ਪਰਿਵਾਰ ਨੂੰ ਵਿਰਾਸਤ ਵਿੱਚ ਮਿਲੀ?',
]
const registration = [
  'Has that inheritance been entered in the land records?',
  'क्या विरासत का यह बदलाव ज़मीन के रिकॉर्ड में दर्ज हो गया है?',
  'ਕੀ ਵਿਰਾਸਤ ਦਾ ਇਹ ਬਦਲਾਅ ਜ਼ਮੀਨ ਦੇ ਰਿਕਾਰਡ ਵਿੱਚ ਦਰਜ ਹੋ ਗਿਆ ਹੈ?',
]
const publicOffice = [
  'Has anyone in your family ever held a constitutional or political office, including as a minister, legislator, mayor or district panchayat chairperson?',
  'क्या परिवार में कोई कभी संवैधानिक या राजनीतिक पद पर रहा है, जैसे मंत्री, सांसद, विधायक, विधान परिषद सदस्य, मेयर या ज़िला पंचायत अध्यक्ष?',
  'ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕੋਈ ਕਦੇ ਸੰਵਿਧਾਨਕ ਜਾਂ ਸਿਆਸੀ ਅਹੁਦੇ ਉੱਤੇ ਰਿਹਾ ਹੈ, ਜਿਵੇਂ ਮੰਤਰੀ, ਸੰਸਦ ਮੈਂਬਰ, ਵਿਧਾਇਕ, ਵਿਧਾਨ ਪ੍ਰੀਸ਼ਦ ਮੈਂਬਰ, ਮੇਅਰ ਜਾਂ ਜ਼ਿਲ੍ਹਾ ਪੰਚਾਇਤ ਚੇਅਰਪਰਸਨ?',
]
const workOrPension = [
  'Has anyone in your family ever worked for the government, a public sector organisation or a local body, or received any retirement pension?',
  'क्या परिवार में किसी ने कभी सरकार, सरकारी संस्थान, सार्वजनिक क्षेत्र या स्थानीय निकाय में काम किया है, या रिटायरमेंट पेंशन ली है?',
  'ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕਿਸੇ ਨੇ ਕਦੇ ਸਰਕਾਰ, ਸਰਕਾਰੀ ਅਦਾਰੇ, ਜਨਤਕ ਖੇਤਰ ਜਾਂ ਸਥਾਨਕ ਸੰਸਥਾ ਵਿੱਚ ਕੰਮ ਕੀਤਾ ਹੈ, ਜਾਂ ਰਿਟਾਇਰਮੈਂਟ ਪੈਨਸ਼ਨ ਲਈ ਹੈ?',
]

const publicOfficeChecks = [
  [
    'Has anyone in your family held a constitutional post?',
    'क्या आपके परिवार में कोई कभी संवैधानिक पद पर रहा है?',
    'ਕੀ ਤੁਹਾਡੇ ਪਰਿਵਾਰ ਵਿੱਚ ਕੋਈ ਕਦੇ ਸੰਵਿਧਾਨਕ ਅਹੁਦੇ ਉੱਤੇ ਰਿਹਾ ਹੈ?',
  ],
  [
    'Has anyone in the family ever been a minister, a member of Parliament or a state legislator?',
    'क्या परिवार में कोई कभी मंत्री, सांसद, विधायक या विधान परिषद का सदस्य रहा है?',
    'ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕੋਈ ਕਦੇ ਮੰਤਰੀ, ਸੰਸਦ ਮੈਂਬਰ, ਵਿਧਾਇਕ ਜਾਂ ਵਿਧਾਨ ਪ੍ਰੀਸ਼ਦ ਦਾ ਮੈਂਬਰ ਰਿਹਾ ਹੈ?',
  ],
  [
    'Has anyone in the family ever been a municipal corporation mayor or a district panchayat chairperson?',
    'क्या परिवार में कोई कभी नगर निगम का मेयर या ज़िला पंचायत का अध्यक्ष रहा है?',
    'ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕੋਈ ਕਦੇ ਨਗਰ ਨਿਗਮ ਦਾ ਮੇਅਰ ਜਾਂ ਜ਼ਿਲ੍ਹਾ ਪੰਚਾਇਤ ਦਾ ਚੇਅਰਪਰਸਨ ਰਿਹਾ ਹੈ?',
  ],
]

const workOrPensionChecks = [
  [
    'Leave out MTS, Class four and Group D jobs. Does anyone in the family work for, or have they retired from, government, a public enterprise, an autonomous government body or a regular local body post?',
    'एमटीएस, चतुर्थ श्रेणी और ग्रुप डी को छोड़ दें। क्या परिवार में कोई सरकारी विभाग, सरकारी उद्यम, सरकारी स्वायत्त संस्था या स्थानीय निकाय के नियमित पद पर काम करता है या वहाँ से रिटायर हुआ है?',
    'ਐੱਮਟੀਐੱਸ, ਚੌਥੀ ਸ਼੍ਰੇਣੀ ਅਤੇ ਗਰੁੱਪ ਡੀ ਨੂੰ ਛੱਡੋ। ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕੋਈ ਸਰਕਾਰੀ ਵਿਭਾਗ, ਸਰਕਾਰੀ ਅਦਾਰੇ, ਸਰਕਾਰੀ ਖ਼ੁਦਮੁਖ਼ਤਿਆਰ ਸੰਸਥਾ ਜਾਂ ਸਥਾਨਕ ਸੰਸਥਾ ਦੇ ਪੱਕੇ ਅਹੁਦੇ ਉੱਤੇ ਕੰਮ ਕਰਦਾ ਹੈ ਜਾਂ ਉੱਥੋਂ ਰਿਟਾਇਰ ਹੋਇਆ ਹੈ?',
  ],
  [
    'Apart from MTS, Class four and Group D retirees, does anyone in your family receive a retirement pension of ten thousand rupees a month or more?',
    'एमटीएस, चतुर्थ श्रेणी और ग्रुप डी से रिटायर लोगों को छोड़कर, क्या परिवार में किसी को हर महीने दस हज़ार रुपये या अधिक की रिटायरमेंट पेंशन मिलती है?',
    'ਐੱਮਟੀਐੱਸ, ਚੌਥੀ ਸ਼੍ਰੇਣੀ ਅਤੇ ਗਰੁੱਪ ਡੀ ਤੋਂ ਰਿਟਾਇਰ ਹੋਏ ਲੋਕਾਂ ਨੂੰ ਛੱਡ ਕੇ, ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕਿਸੇ ਨੂੰ ਮਹੀਨੇ ਦੀ ਦਸ ਹਜ਼ਾਰ ਰੁਪਏ ਜਾਂ ਵੱਧ ਦੀ ਰਿਟਾਇਰਮੈਂਟ ਪੈਨਸ਼ਨ ਮਿਲਦੀ ਹੈ?',
  ],
]

const exclusions = [
  [
    'Is the farmland owned by an institution?',
    'क्या खेती की ज़मीन किसी संस्था की है?',
    'ਕੀ ਖੇਤੀ ਵਾਲੀ ਜ਼ਮੀਨ ਕਿਸੇ ਸੰਸਥਾ ਦੀ ਹੈ?',
  ],
  [
    'Does your spouse or a minor child already receive PM-KISAN payments?',
    'क्या आपके जीवनसाथी या नाबालिग बच्चे को पहले से पीएम-किसान का पैसा मिलता है?',
    'ਕੀ ਤੁਹਾਡੇ ਜੀਵਨ ਸਾਥੀ ਜਾਂ ਨਾਬਾਲਗ ਬੱਚੇ ਨੂੰ ਪਹਿਲਾਂ ਹੀ ਪੀਐੱਮ-ਕਿਸਾਨ ਦੇ ਪੈਸੇ ਮਿਲਦੇ ਹਨ?',
  ],
  [
    'For these questions, family means you, your spouse and minor children. Did anyone in the family pay income tax last assessment year?',
    'यहाँ परिवार में आप, आपके जीवनसाथी और नाबालिग बच्चे शामिल हैं। क्या परिवार में किसी ने पिछले निर्धारण वर्ष में आयकर दिया था?',
    'ਇੱਥੇ ਪਰਿਵਾਰ ਵਿੱਚ ਤੁਸੀਂ, ਤੁਹਾਡਾ ਜੀਵਨ ਸਾਥੀ ਅਤੇ ਨਾਬਾਲਗ ਬੱਚੇ ਸ਼ਾਮਲ ਹਨ। ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕਿਸੇ ਨੇ ਪਿਛਲੇ ਕਰ ਨਿਰਧਾਰਨ ਸਾਲ ਵਿੱਚ ਆਮਦਨ ਕਰ ਭਰਿਆ ਸੀ?',
  ],
  { screen: publicOffice, checks: publicOfficeChecks },
  { screen: workOrPension, checks: workOrPensionChecks },
  [
    'Does anyone in the family practise a registered profession, such as a doctor, engineer, lawyer, chartered accountant or architect?',
    'क्या परिवार में कोई पंजीकृत पेशेवर के रूप में प्रैक्टिस करता है, जैसे डॉक्टर, इंजीनियर, वकील, चार्टर्ड अकाउंटेंट या आर्किटेक्ट?',
    'ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕੋਈ ਰਜਿਸਟਰਡ ਪੇਸ਼ੇਵਰ ਵਜੋਂ ਪ੍ਰੈਕਟਿਸ ਕਰਦਾ ਹੈ, ਜਿਵੇਂ ਡਾਕਟਰ, ਇੰਜੀਨੀਅਰ, ਵਕੀਲ, ਚਾਰਟਰਡ ਅਕਾਊਂਟੈਂਟ ਜਾਂ ਆਰਕੀਟੈਕਟ?',
  ],
  [
    'Is your family applying as a new non-resident Indian beneficiary?',
    'क्या आपका परिवार नए अनिवासी भारतीय लाभार्थी के रूप में आवेदन कर रहा है?',
    'ਕੀ ਤੁਹਾਡਾ ਪਰਿਵਾਰ ਨਵੇਂ ਪਰਵਾਸੀ ਭਾਰਤੀ ਲਾਭਪਾਤਰੀ ਵਜੋਂ ਅਰਜ਼ੀ ਦੇ ਰਿਹਾ ਹੈ?',
  ],
]

const promptsByField = {
  pm_kisan_family_land: [familyLand],
  pm_kisan_land_history: [ownership, inheritance, registration],
  pm_kisan_no_exclusions: exclusions,
}
const languageIndex = { en: 0, hi: 1, pa: 2 }

export function currentQuestion(result, progress) {
  if (progress.review) return progress.review
  const fact = result?.missing_facts?.find((item) => !Object.hasOwn(progress.answers, item.field))
  if (!fact) return null
  const prompts = promptsByField[fact.field]
  if (!prompts) return fact
  const language = result.response_language
  const index = languageIndex[language]
  const item = prompts[progress.step]
  const prompt = progress.detail === undefined ? (item.screen ?? item) : item.checks[progress.detail]
  return {
    ...fact, step: progress.step, prompt: prompt[index],
    options: yesNo[language].map((label, value) => ({ label, value: Boolean(value) })),
  }
}

// Keep the current question first. Earlier answers can be corrected by name.
export function pendingPrompts(result, progress) {
  const current = currentQuestion(result, progress)
  const index = languageIndex[result.response_language]
  const prompts = []
  for (const { field } of result.missing_facts) {
    if (Object.hasOwn(progress.answers, field)) continue
    const items = promptsByField[field] ?? []
    const start = field === current.field ? progress.step : 0
    for (const item of items.slice(start)) {
      if (item === items[start] && field === current.field && progress.detail !== undefined) {
        for (const check of item.checks.slice(progress.detail)) prompts.push(check[index])
      } else {
        prompts.push((item.screen ?? item)[index])
      }
    }
  }
  const known = { ...progress.history, ...progress.saved }
  return [...prompts.filter(prompt => !Object.hasOwn(known, prompt)), ...Object.keys(known)]
}

export function reviewReplies(language, prompts, replies) {
  const labels = yesNo[language]
  const proposed = {}
  const lines = []
  for (const [index, prompt] of prompts.entries()) {
    const value = replies[index]
    if (typeof value !== 'boolean') continue
    proposed[prompt] = value
    lines.push(`${prompt} ${labels[Number(value)]}.`)
  }
  if (!lines.length) return null
  const index = languageIndex[language]
  const intro = ['I heard these answers.', 'मैंने ये जवाब सुने।', 'ਮੈਂ ਇਹ ਜਵਾਬ ਸੁਣੇ।'][index]
  const confirm = ['Is that correct?', 'क्या यह सही है?', 'ਕੀ ਇਹ ਸਹੀ ਹੈ?'][index]
  return {
    field: 'confirmReplies', type: 'boolean', proposed,
    prompt: [intro, ...lines, confirm].join(' '),
    options: labels.map((label, value) => ({ label, value: Boolean(value) })),
  }
}

export function applyReply(result, progress, fact, value) {
  const { review, saved = {}, ...position } = progress
  if (review && !value) return { ...position, saved }
  if (!review && fact.step === undefined) return advance(position, fact, value)
  // Replay confirmed component answers through the same branches. A correction
  // can reopen an exception check or invalidate a previously completed fact.
  const pending = { ...position.history, ...saved, ...(review?.proposed ?? { [fact.prompt]: value }) }
  const index = languageIndex[result.response_language]
  for (const { screen, checks } of exclusions.filter(item => item.screen)) {
    if (pending[screen[index]] === false) {
      for (const check of checks) delete pending[check[index]]
    }
  }
  if (pending[ownership[index]]) delete pending[inheritance[index]]
  if (pending[ownership[index]] || pending[inheritance[index]] === false) delete pending[registration[index]]
  const answers = Object.fromEntries(Object.entries(position.answers).filter(([field]) => !promptsByField[field]))
  const history = {}
  let next = { answers, step: 0 }
  while (!Object.values(next.answers).includes(false)) {
    const question = currentQuestion(result, next)
    if (!question || !Object.hasOwn(pending, question.prompt)) break
    history[question.prompt] = pending[question.prompt]
    next = advance(next, question, pending[question.prompt])
    delete pending[question.prompt]
  }
  return { ...next, history, saved: pending }
}

// Collect the component answers locally. Only completed facts go to the SQL evaluator.
export function advance(progress, fact, value) {
  const { field, step } = fact
  if (field === 'pm_kisan_land_history') {
    if ((step === 0 && !value) || (step === 1 && value)) {
      return { ...progress, step: step + 1 }
    }
  }
  if (field === 'pm_kisan_no_exclusions') {
    if (typeof value !== 'boolean') return progress
    const { checks } = exclusions[step]
    // Only a specific check can establish an exclusion.
    if (checks && progress.detail === undefined && value) return { ...progress, detail: 0 }
    if (!value && progress.detail !== undefined && progress.detail + 1 < checks.length) {
      return { ...progress, detail: progress.detail + 1 }
    }
    if (!value && step + 1 < exclusions.length) return { answers: progress.answers, step: step + 1 }
    value = !value
  }
  return { step: 0, answers: { ...progress.answers, [field]: value } }
}
