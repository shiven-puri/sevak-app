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

// Keep simplified wording separate from the original prompts used as answer keys.
const explanations = new Map([
  [familyLand, [
    'Think of the owner’s name on the land papers. Is it you, your husband or wife, or a child of yours under 18? Just farming rented land does not count.',
    'ज़मीन के कागज़ में मालिक का नाम देखिए। क्या वह आपका, आपके पति या पत्नी का, या आपके 18 साल से छोटे बच्चे का नाम है? सिर्फ़ ठेके पर खेती करना काफ़ी नहीं है।',
    'ਜ਼ਮੀਨ ਦੇ ਕਾਗਜ਼ਾਂ ਵਿੱਚ ਮਾਲਕ ਦਾ ਨਾਂ ਵੇਖੋ। ਕੀ ਇਹ ਤੁਹਾਡਾ, ਤੁਹਾਡੇ ਪਤੀ ਜਾਂ ਪਤਨੀ ਦਾ, ਜਾਂ ਤੁਹਾਡੇ 18 ਸਾਲ ਤੋਂ ਛੋਟੇ ਬੱਚੇ ਦਾ ਨਾਂ ਹੈ? ਸਿਰਫ਼ ਠੇਕੇ ਉੱਤੇ ਖੇਤੀ ਕਰਨਾ ਕਾਫ਼ੀ ਨਹੀਂ।',
  ]],
  [ownership, [
    'Think back to 1 February 2019. On that day, did you, your husband or wife, or your child under 18 already own this land?',
    '1 फ़रवरी 2019 की बात याद कीजिए। क्या उस दिन यह ज़मीन आपकी, आपके पति या पत्नी की, या आपके नाबालिग बच्चे की थी?',
    '1 ਫ਼ਰਵਰੀ 2019 ਦਾ ਦਿਨ ਯਾਦ ਕਰੋ। ਕੀ ਉਸ ਦਿਨ ਇਹ ਜ਼ਮੀਨ ਤੁਹਾਡੀ, ਤੁਹਾਡੇ ਪਤੀ ਜਾਂ ਪਤਨੀ ਦੀ, ਜਾਂ ਤੁਹਾਡੇ ਨਾਬਾਲਗ ਬੱਚੇ ਦੀ ਸੀ?',
  ]],
  [inheritance, [
    'When the previous owner died, did this land pass to your family as their heirs? Buying it or getting it as a gift is different.',
    'क्या पुराने मालिक की मृत्यु पर यह ज़मीन आपके परिवार को वारिस के तौर पर मिली थी? खरीदना या तोहफ़े में मिलना अलग बात है।',
    'ਕੀ ਪਿਛਲੇ ਮਾਲਕ ਦੀ ਮੌਤ ਤੋਂ ਬਾਅਦ ਇਹ ਜ਼ਮੀਨ ਤੁਹਾਡੇ ਪਰਿਵਾਰ ਨੂੰ ਵਾਰਸ ਵਜੋਂ ਮਿਲੀ ਸੀ? ਖਰੀਦਣਾ ਜਾਂ ਤੋਹਫ਼ੇ ਵਿੱਚ ਮਿਲਣਾ ਵੱਖਰੀ ਗੱਲ ਹੈ।',
  ]],
  [registration, [
    'After you inherited the land, was the new owner’s name written in the official land records?',
    'विरासत में ज़मीन मिलने के बाद क्या नए मालिक का नाम सरकारी ज़मीन रिकॉर्ड में चढ़ गया है?',
    'ਵਿਰਾਸਤ ਵਿੱਚ ਜ਼ਮੀਨ ਮਿਲਣ ਤੋਂ ਬਾਅਦ ਕੀ ਸਰਕਾਰੀ ਰਿਕਾਰਡ ਵਿੱਚ ਨਵੇਂ ਮਾਲਕ ਦਾ ਨਾਂ ਚੜ੍ਹ ਗਿਆ ਹੈ?',
  ]],
  [exclusions[0], [
    'Do the land papers list an organisation, like a trust or a school, as the owner?',
    'क्या ज़मीन के कागज़ में मालिक की जगह किसी संस्था का नाम है, जैसे कोई ट्रस्ट या स्कूल?',
    'ਕੀ ਜ਼ਮੀਨ ਦੇ ਕਾਗਜ਼ਾਂ ਵਿੱਚ ਮਾਲਕ ਵਜੋਂ ਕਿਸੇ ਸੰਸਥਾ ਦਾ ਨਾਂ ਹੈ, ਜਿਵੇਂ ਕੋਈ ਟਰੱਸਟ ਜਾਂ ਸਕੂਲ?',
  ]],
  [exclusions[1], [
    'Think about PM-KISAN instalments. Does your husband, wife or child under 18 already get this money?',
    'पीएम-किसान की किस्त के बारे में सोचिए। क्या आपके पति, पत्नी या 18 साल से छोटे बच्चे को यह पैसा पहले से मिल रहा है?',
    'ਪੀਐੱਮ-ਕਿਸਾਨ ਦੀ ਕਿਸ਼ਤ ਬਾਰੇ ਸੋਚੋ। ਕੀ ਤੁਹਾਡੇ ਪਤੀ, ਪਤਨੀ ਜਾਂ 18 ਸਾਲ ਤੋਂ ਛੋਟੇ ਬੱਚੇ ਨੂੰ ਇਹ ਪੈਸੇ ਪਹਿਲਾਂ ਹੀ ਮਿਲ ਰਹੇ ਹਨ?',
  ]],
  [exclusions[2], [
    'Think of the last assessment year on the tax papers. Did you, your husband or wife, or a child under 18 actually pay income tax for that year? Filing a return alone is different.',
    'टैक्स के कागज़ में पिछला असेसमेंट ईयर देखिए। क्या उस साल आपने, आपके पति या पत्नी ने या आपके नाबालिग बच्चे ने इनकम टैक्स चुकाया था? सिर्फ़ रिटर्न भरना अलग बात है।',
    'ਟੈਕਸ ਦੇ ਕਾਗਜ਼ਾਂ ਵਿੱਚ ਪਿਛਲਾ ਅਸੈੱਸਮੈਂਟ ਸਾਲ ਵੇਖੋ। ਕੀ ਉਸ ਸਾਲ ਤੁਸੀਂ, ਤੁਹਾਡੇ ਪਤੀ ਜਾਂ ਪਤਨੀ ਜਾਂ ਨਾਬਾਲਗ ਬੱਚੇ ਨੇ ਇਨਕਮ ਟੈਕਸ ਭਰਿਆ ਸੀ? ਸਿਰਫ਼ ਰਿਟਰਨ ਭਰਨਾ ਵੱਖਰੀ ਗੱਲ ਹੈ।',
  ]],
  [publicOffice, [
    'Has anyone in your family ever had a role under the Constitution or in politics, like a governor, minister or mayor? If so, I will ask which role.',
    'क्या परिवार में किसी के पास कभी संविधान या राजनीति से जुड़ा पद था, जैसे राज्यपाल, मंत्री या मेयर? अगर हाँ, तो मैं पद के बारे में पूछूँगा।',
    'ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕਿਸੇ ਕੋਲ ਕਦੇ ਸੰਵਿਧਾਨ ਜਾਂ ਸਿਆਸਤ ਨਾਲ ਜੁੜਿਆ ਅਹੁਦਾ ਸੀ, ਜਿਵੇਂ ਰਾਜਪਾਲ, ਮੰਤਰੀ ਜਾਂ ਮੇਅਰ? ਜੇ ਹਾਂ, ਤਾਂ ਮੈਂ ਅਹੁਦੇ ਬਾਰੇ ਪੁੱਛਾਂਗਾ।',
  ]],
  [publicOfficeChecks[0], [
    'A constitutional post is a role set up by the Constitution, like President or Governor. Has anyone in your family ever held such a post?',
    'संवैधानिक पद वह है जो संविधान में तय है, जैसे राष्ट्रपति या राज्यपाल। क्या परिवार में कोई कभी ऐसे पद पर रहा है?',
    'ਸੰਵਿਧਾਨਕ ਅਹੁਦਾ ਉਹ ਹੈ ਜੋ ਸੰਵਿਧਾਨ ਵਿੱਚ ਤੈਅ ਹੈ, ਜਿਵੇਂ ਰਾਸ਼ਟਰਪਤੀ ਜਾਂ ਰਾਜਪਾਲ। ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕੋਈ ਕਦੇ ਅਜਿਹੇ ਅਹੁਦੇ ਉੱਤੇ ਰਿਹਾ ਹੈ?',
  ]],
  [publicOfficeChecks[1], [
    'Count past roles too. Has anyone in the family been a minister, an MP, an MLA or a member of a state legislative council?',
    'पुराने पद भी गिनें। क्या परिवार में कोई कभी मंत्री, सांसद, विधायक या विधान परिषद का सदस्य रहा है?',
    'ਪੁਰਾਣੇ ਅਹੁਦੇ ਵੀ ਗਿਣੋ। ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕੋਈ ਕਦੇ ਮੰਤਰੀ, ਸੰਸਦ ਮੈਂਬਰ, ਵਿਧਾਇਕ ਜਾਂ ਵਿਧਾਨ ਪ੍ਰੀਸ਼ਦ ਦਾ ਮੈਂਬਰ ਰਿਹਾ ਹੈ?',
  ]],
  [publicOfficeChecks[2], [
    'Think of two roles only. Has anyone in your family ever headed a municipal corporation as mayor or headed a district panchayat as chairperson?',
    'सिर्फ़ दो पदों की बात है। क्या परिवार में कोई कभी नगर निगम का मेयर या ज़िला पंचायत का अध्यक्ष रहा है? गाँव के सरपंच का पद अलग है।',
    'ਸਿਰਫ਼ ਦੋ ਅਹੁਦਿਆਂ ਦੀ ਗੱਲ ਹੈ। ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕੋਈ ਕਦੇ ਨਗਰ ਨਿਗਮ ਦਾ ਮੇਅਰ ਜਾਂ ਜ਼ਿਲ੍ਹਾ ਪੰਚਾਇਤ ਦਾ ਮੁਖੀ ਰਿਹਾ ਹੈ? ਪਿੰਡ ਦੇ ਸਰਪੰਚ ਦਾ ਅਹੁਦਾ ਵੱਖਰਾ ਹੈ।',
  ]],
  [workOrPension, [
    'Two things count here. Has anyone in your family ever worked for the government, a government company or a local body like a municipality? Or has anyone received a pension after retiring? Either one counts for this question.',
    'दो बातें हैं। क्या परिवार में किसी ने कभी सरकार, सरकारी कंपनी या नगरपालिका जैसी स्थानीय संस्था में काम किया है? या किसी को रिटायर होने पर पेंशन मिली है? इनमें से एक भी बात हो तो हाँ कहें।',
    'ਦੋ ਗੱਲਾਂ ਹਨ। ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕਿਸੇ ਨੇ ਕਦੇ ਸਰਕਾਰ, ਸਰਕਾਰੀ ਕੰਪਨੀ ਜਾਂ ਨਗਰ ਪਾਲਿਕਾ ਵਰਗੀ ਸਥਾਨਕ ਸੰਸਥਾ ਵਿੱਚ ਕੰਮ ਕੀਤਾ ਹੈ? ਜਾਂ ਕਿਸੇ ਨੂੰ ਰਿਟਾਇਰ ਹੋਣ ਤੇ ਪੈਨਸ਼ਨ ਮਿਲੀ ਹੈ? ਇੱਕ ਵੀ ਗੱਲ ਹੋਵੇ ਤਾਂ ਹਾਂ ਕਹੋ।',
  ]],
  [workOrPensionChecks[0], [
    'Skip MTS, Class four and Group D jobs. Think of government departments, government companies, autonomous government bodies and regular jobs in local bodies. Does anyone in your family work in one of these jobs now, or did they retire from one?',
    'एमटीएस, चतुर्थ श्रेणी और ग्रुप डी की नौकरी छोड़ दें। सरकारी विभाग, सरकारी कंपनी, सरकारी स्वायत्त संस्था या स्थानीय संस्था की पक्की नौकरी के बारे में सोचें। क्या परिवार में कोई ऐसी नौकरी करता है या उससे रिटायर हुआ है?',
    'ਐੱਮਟੀਐੱਸ, ਚੌਥੀ ਸ਼੍ਰੇਣੀ ਅਤੇ ਗਰੁੱਪ ਡੀ ਦੀ ਨੌਕਰੀ ਛੱਡ ਦਿਓ। ਸਰਕਾਰੀ ਵਿਭਾਗ, ਸਰਕਾਰੀ ਕੰਪਨੀ, ਸਰਕਾਰੀ ਖ਼ੁਦਮੁਖ਼ਤਿਆਰ ਅਦਾਰੇ ਜਾਂ ਸਥਾਨਕ ਸੰਸਥਾ ਦੀ ਪੱਕੀ ਨੌਕਰੀ ਬਾਰੇ ਸੋਚੋ। ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕੋਈ ਅਜਿਹੀ ਨੌਕਰੀ ਕਰਦਾ ਹੈ ਜਾਂ ਉਸ ਤੋਂ ਰਿਟਾਇਰ ਹੋਇਆ ਹੈ?',
  ]],
  [workOrPensionChecks[1], [
    'Leave out people who retired from MTS, Class four or Group D jobs. Look at each other person separately. Does anyone in your family get a monthly retirement pension of ten thousand rupees or more? Exactly ten thousand counts too.',
    'एमटीएस, चतुर्थ श्रेणी या ग्रुप डी से रिटायर लोगों को छोड़ दें। बाकी लोगों की पेंशन अलग-अलग देखें। क्या परिवार में किसी एक की रिटायरमेंट पेंशन महीने की दस हज़ार रुपये या ज़्यादा है? पूरे दस हज़ार भी गिनें।',
    'ਐੱਮਟੀਐੱਸ, ਚੌਥੀ ਸ਼੍ਰੇਣੀ ਜਾਂ ਗਰੁੱਪ ਡੀ ਤੋਂ ਰਿਟਾਇਰ ਹੋਏ ਲੋਕਾਂ ਨੂੰ ਛੱਡ ਦਿਓ। ਬਾਕੀਆਂ ਦੀ ਪੈਨਸ਼ਨ ਵੱਖ-ਵੱਖ ਵੇਖੋ। ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕਿਸੇ ਇੱਕ ਦੀ ਰਿਟਾਇਰਮੈਂਟ ਪੈਨਸ਼ਨ ਮਹੀਨੇ ਦੀ ਦਸ ਹਜ਼ਾਰ ਰੁਪਏ ਜਾਂ ਵੱਧ ਹੈ? ਪੂਰੇ ਦਸ ਹਜ਼ਾਰ ਵੀ ਗਿਣੋ।',
  ]],
  [exclusions[5], [
    'Does anyone in the family have professional registration and actually work in that profession, for example as a doctor, engineer, lawyer, chartered accountant or architect? A degree alone is different.',
    'क्या परिवार में किसी का पेशे के लिए रजिस्ट्रेशन है और वह उस पेशे में काम भी करता है, जैसे डॉक्टर, इंजीनियर, वकील, चार्टर्ड अकाउंटेंट या आर्किटेक्ट? सिर्फ़ डिग्री होना अलग बात है।',
    'ਕੀ ਪਰਿਵਾਰ ਵਿੱਚ ਕਿਸੇ ਦੀ ਪੇਸ਼ੇ ਲਈ ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਹੈ ਤੇ ਉਹ ਉਸ ਪੇਸ਼ੇ ਵਿੱਚ ਕੰਮ ਵੀ ਕਰਦਾ ਹੈ, ਜਿਵੇਂ ਡਾਕਟਰ, ਇੰਜੀਨੀਅਰ, ਵਕੀਲ, ਚਾਰਟਰਡ ਅਕਾਊਂਟੈਂਟ ਜਾਂ ਆਰਕੀਟੈਕਟ? ਸਿਰਫ਼ ਡਿਗਰੀ ਹੋਣਾ ਵੱਖਰੀ ਗੱਲ ਹੈ।',
  ]],
  [exclusions[6], [
    'Is this a new PM-KISAN application as an NRI, meaning an Indian living abroad? This question is about the applicant.',
    'क्या पीएम-किसान के लिए यह नया आवेदन एनआरआई यानी विदेश में रहने वाले भारतीय के तौर पर है? यहाँ बात आवेदन करने वाले की है।',
    'ਕੀ ਪੀਐੱਮ-ਕਿਸਾਨ ਲਈ ਇਹ ਨਵੀਂ ਅਰਜ਼ੀ ਐੱਨਆਰਆਈ ਯਾਨੀ ਵਿਦੇਸ਼ ਵਿੱਚ ਰਹਿਣ ਵਾਲੇ ਭਾਰਤੀ ਵਜੋਂ ਹੈ? ਇੱਥੇ ਗੱਲ ਅਰਜ਼ੀ ਦੇਣ ਵਾਲੇ ਦੀ ਹੈ।',
  ]],
])

// PM-KISAN replays earlier answers by prompt text. Move all keys together,
// including replies awaiting confirmation and answers saved for later branches.
export function translateProgress(progress, language) {
  const index = languageIndex[language]
  const labels = new Map()
  for (const translations of explanations.keys()) {
    for (const label of translations) labels.set(label, translations[index])
  }
  const translate = entries => Object.fromEntries(Object.entries(entries).map(([key, value]) =>
    [labels.get(key) ?? key, value]))
  const next = { ...progress }
  if (progress.history) next.history = translate(progress.history)
  if (progress.saved) next.saved = translate(progress.saved)
  if (progress.review) {
    const proposed = translate(progress.review.proposed)
    next.review = reviewReplies(language, Object.keys(proposed), Object.values(proposed))
  }
  return next
}

export function switchInterviewLanguage(result, language) {
  const view = result.interview_translations?.[language]
  const { answer, closed_scheme, eligible_schemes, potentially_eligible_schemes, missing_facts } = result
  const original = { answer, closed_scheme, eligible_schemes, potentially_eligible_schemes, missing_facts }
  // A stale tab may need to load translations once. Never accept a different interview.
  const identity = facts => facts.map(item =>
    [item.field, item.scheme_ids, item.options.map(option => option.value)])
  if (!view || JSON.stringify(identity(missing_facts)) !== JSON.stringify(identity(view.missing_facts))) {
    throw new Error('Interview questions changed')
  }
  const translations = { ...result.interview_translations, [result.response_language]: original }
  delete translations[language]
  return {
    ...result, ...view, interview_translations: translations, response_language: language,
    request: { ...result.request, responseLanguage: language, autoLanguage: false },
  }
}

export function currentQuestion(result, progress) {
  if (progress.review) return progress.review
  const fact = result?.missing_facts?.find((item) => !Object.hasOwn(progress.answers, item.field))
  if (!fact) return null
  const prompts = promptsByField[fact.field]
  if (fact.field === 'crm_variant' && fact.options.some(option => option.value.startsWith('baler:'))) {
    const index = languageIndex[result.response_language]
    const shape = progress.baleShape
    const prompt = !shape ? [
      'You chose a baler. Does it make round or rectangular bales?',
      'आपने बेलर चुना है। यह गोल गाँठें बनाता है या आयताकार?',
      'ਤੁਸੀਂ ਬੇਲਰ ਚੁਣਿਆ ਹੈ। ਇਹ ਗੋਲ ਗੰਢਾਂ ਬਣਾਉਂਦਾ ਹੈ ਜਾਂ ਆਇਤਾਕਾਰ?',
    ] : shape === 'round' ? [
      'How many kilograms does one round bale weigh?',
      'एक गोल गाँठ का वज़न कितने किलो है?',
      'ਇੱਕ ਗੋਲ ਗੰਢ ਦਾ ਭਾਰ ਕਿੰਨੇ ਕਿਲੋ ਹੈ?',
    ] : [
      'How many kilograms does one rectangular bale weigh?',
      'एक आयताकार गाँठ का वज़न कितने किलो है?',
      'ਇੱਕ ਆਇਤਾਕਾਰ ਗੰਢ ਦਾ ਭਾਰ ਕਿੰਨੇ ਕਿਲੋ ਹੈ?',
    ]
    return { ...fact, prompt: prompt[index], baleShape: shape, baler: true, explanation: [
      'I have your baler choice. The next detail is about the straw bundle it produces. Check the model specifications if unsure.',
      'बेलर का चुनाव दर्ज है। अब उसकी बनाई पराली की गाँठ के बारे में पूछ रहे हैं। ज़रूरत हो तो मॉडल की जानकारी देखें।',
      'ਬੇਲਰ ਦੀ ਚੋਣ ਦਰਜ ਹੈ। ਹੁਣ ਉਸ ਦੀ ਬਣਾਈ ਪਰਾਲੀ ਦੀ ਗੰਢ ਬਾਰੇ ਪੁੱਛ ਰਹੇ ਹਾਂ। ਲੋੜ ਪਵੇ ਤਾਂ ਮਾਡਲ ਦੀ ਜਾਣਕਾਰੀ ਵੇਖੋ।',
    ][index] + ' ' + prompt[index] }
  }
  if (fact.field === 'crm_machine' || fact.field === 'crm_variant') return { ...fact, explanation: [
    'You can check the name and size on the machine plate or price quote. Say stop if you need time. ' + fact.prompt,
    'मशीन की प्लेट या कीमत के कागज़ पर नाम और आकार देखें। समय चाहिए तो रुकें कहें। ' + fact.prompt,
    'ਮਸ਼ੀਨ ਦੀ ਪਲੇਟ ਜਾਂ ਕੀਮਤ ਦੇ ਕਾਗਜ਼ ਉੱਤੇ ਨਾਂ ਤੇ ਆਕਾਰ ਵੇਖੋ। ਸਮਾਂ ਚਾਹੀਦਾ ਹੈ ਤਾਂ ਰੁਕੋ ਕਹੋ। ' + fact.prompt,
  ][languageIndex[result.response_language]] }
  if (fact.field === 'applicant_type') return { ...fact, explanation: [
    'Who would apply for the machine? For yourself, say individual farmer. For a group, say the type of organisation.',
    'मशीन के लिए आवेदन कौन करेगा? अपने लिए हो तो व्यक्तिगत किसान कहें। समूह के लिए हो तो संस्था का प्रकार बताएं।',
    'ਮਸ਼ੀਨ ਲਈ ਅਰਜ਼ੀ ਕੌਣ ਦੇਵੇਗਾ? ਆਪਣੇ ਲਈ ਹੋਵੇ ਤਾਂ ਵਿਅਕਤੀਗਤ ਕਿਸਾਨ ਕਹੋ। ਸਮੂਹ ਲਈ ਹੋਵੇ ਤਾਂ ਸੰਸਥਾ ਦੀ ਕਿਸਮ ਦੱਸੋ।',
  ][languageIndex[result.response_language]] }
  if (fact.field === 'state') return { ...fact, explanation: [
    'Tell me the name of the state where your farm is, for example Punjab. You can just say the state name.',
    'जिस राज्य में आपका खेत है उसका नाम बताइए, जैसे पंजाब। सिर्फ़ राज्य का नाम बोलें।',
    'ਜਿਸ ਸੂਬੇ ਵਿੱਚ ਤੁਹਾਡਾ ਖੇਤ ਹੈ ਉਸ ਦਾ ਨਾਂ ਦੱਸੋ, ਜਿਵੇਂ ਪੰਜਾਬ। ਸਿਰਫ਼ ਸੂਬੇ ਦਾ ਨਾਂ ਬੋਲੋ।',
  ][languageIndex[result.response_language]] }
  if (!prompts) return fact
  const language = result.response_language
  const index = languageIndex[language]
  const item = prompts[progress.step]
  const prompt = progress.detail === undefined ? (item.screen ?? item) : item.checks[progress.detail]
  return {
    ...fact, step: progress.step, prompt: prompt[index], explanation: explanations.get(prompt)[index],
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
    explanation: [
      'Check the answers I read back. Say yes only if every answer is right. Say no to try again.',
      'मेरे दोहराए जवाब सुनें। सभी जवाब सही हों तभी हाँ कहें। फिर से जवाब देने के लिए नहीं कहें।',
      'ਮੇਰੇ ਦੁਹਰਾਏ ਜਵਾਬ ਸੁਣੋ। ਸਾਰੇ ਜਵਾਬ ਸਹੀ ਹੋਣ ਤਾਂ ਹੀ ਹਾਂ ਕਹੋ। ਮੁੜ ਜਵਾਬ ਦੇਣ ਲਈ ਨਹੀਂ ਕਹੋ।',
    ][index],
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
