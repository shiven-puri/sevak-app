"""Punjab CRM 2026–27, individual ownership only. No application or approval decision."""

from backend.app.models import MissingFact

GUIDELINES = "https://agrimachinerypb.com/filies/CRM_Guidelines_2026-27.pdf#page=25"

# Annexure I, printed pages 23–24. Each leaf is a per-machine ceiling in rupees,
# inclusive of GST. Annexure II covers hiring centres and must not be mixed in.
def sizes(unit, limits):
    return {str(n): (tuple(f"{n} {word}" for word in unit), cap) for n, cap in limits.items()}


TINES = ("tines", "दाँते", "ਫਾਲੇ")
MACHINES = {
    "sms": (("Super SMS for a combine", "कंबाइन का सुपर एसएमएस", "ਕੰਬਾਈਨ ਦਾ ਸੁਪਰ ਐੱਸਐੱਮਐੱਸ"), 59700),
    "happy": (("Happy Seeder", "हैप्पी सीडर", "ਹੈਪੀ ਸੀਡਰ"), sizes(TINES, {9: 81400, 10: 84150, 11: 86350, 12: 90200})),
    "smart": (("Smart Seeder", "स्मार्ट सीडर", "ਸਮਾਰਟ ਸੀਡਰ"), 110000),
    "mounted": (("Mounted straw chopper or mulcher", "माउंटेड चॉपर या मल्चर", "ਮਾਊਂਟਿਡ ਚੌਪਰ ਜਾਂ ਮਲਚਰ"),
                sizes(("feet", "फुट", "ਫੁੱਟ"), {5: 72500, 6: 85800, 7: 90200, 8: 95700})),
    "trailed": (("Trailed straw chopper or chopper-spreader", "ट्रेल्ड चॉपर या चॉपर स्प्रेडर", "ਟ੍ਰੇਲਡ ਚੌਪਰ ਜਾਂ ਚੌਪਰ ਸਪ੍ਰੈਡਰ"), 147100),
    "slasher": (("Shrub Master or rotary slasher", "श्रब मास्टर या रोटरी स्लैशर", "ਸ਼ਰਬ ਮਾਸਟਰ ਜਾਂ ਰੋਟਰੀ ਸਲੈਸ਼ਰ"), 27500),
    "plough": (("Hydraulic reversible MB plough", "हाइड्रोलिक रिवर्सिबल एमबी हल", "ਹਾਈਡ੍ਰੌਲਿਕ ਰਿਵਰਸੀਬਲ ਐੱਮਬੀ ਹਲ"),
               sizes(("bottoms", "बॉटम", "ਬੌਟਮ"), {2: 70500, 3: 91500, 4: 125400})),
    "drill": (("Zero till seed and fertiliser drill or spatial zero till drill", "ज़ीरो टिल बीज खाद ड्रिल या स्पेशल ज़ीरो टिल ड्रिल",
               "ਜ਼ੀਰੋ ਟਿੱਲ ਬੀਜ ਖਾਦ ਡਰਿੱਲ ਜਾਂ ਸਪੇਸ਼ਲ ਜ਼ੀਰੋ ਟਿੱਲ ਡਰਿੱਲ"),
              sizes(TINES, {9: 24800, 11: 28200, 13: 30800, 15: 33000})),
    "super": (("Super Seeder", "सुपर सीडर", "ਸੁਪਰ ਸੀਡਰ"), 120000),
    "multi": (("Multi-crop Super Seeder", "मल्टी क्रॉप सुपर सीडर", "ਮਲਟੀ ਕ੍ਰਾਪ ਸੁਪਰ ਸੀਡਰ"), 150000),
    "surface": (("Surface Seeder", "सरफेस सीडर", "ਸਰਫੇਸ ਸੀਡਰ"), 44000),
    "baler": (("Baler", "बेलर", "ਬੇਲਰ"), {
        "mini": (("Round up to 16 kg", "गोल 16 किलो तक", "ਗੋਲ 16 ਕਿੱਲੋ ਤੱਕ"), 220000),
        "medium": (("Round over 16 to 25 kg", "गोल 16 से अधिक, 25 किलो तक", "ਗੋਲ 16 ਤੋਂ ਵੱਧ, 25 ਕਿੱਲੋ ਤੱਕ"), 239500),
        "big": (("Round 180–200 kg", "गोल 180–200 किलो", "ਗੋਲ 180–200 ਕਿੱਲੋ"), 990000),
        "rect": (("Rectangular 18–20 kg", "आयताकार 18–20 किलो", "ਆਇਤਾਕਾਰ 18–20 ਕਿੱਲੋ"), 660000),
    }),
    "rake": (("Straw rake", "स्ट्रॉ रेक", "ਸਟਰਾਅ ਰੇਕ"), 165000),
    "reaper": (("Crop reaper", "फसल रीपर", "ਫ਼ਸਲ ਰੀਪਰ"), {
        "mounted": (("Tractor mounted", "ट्रैक्टर पर लगा", "ਟਰੈਕਟਰ ਉੱਤੇ ਲੱਗਾ"), 82500),
        "self": (("Self-propelled", "खुद चलने वाला", "ਆਪ ਚੱਲਣ ਵਾਲਾ"), 90000),
        "3": (("Self-propelled binder, 3 wheels", "खुद चलने वाला बाइंडर, 3 पहिए", "ਆਪ ਚੱਲਣ ਵਾਲਾ ਬਾਈਂਡਰ, 3 ਪਹੀਏ"), 192500),
        "4": (("Self-propelled binder, 4 wheels", "खुद चलने वाला बाइंडर, 4 पहिए", "ਆਪ ਚੱਲਣ ਵਾਲਾ ਬਾਈਂਡਰ, 4 ਪਹੀਏ"), 260000),
    }),
    "loader": (("Tractor mounted loader, excluding tractor", "ट्रैक्टर पर लगा लोडर, ट्रैक्टर अलग", "ਟਰੈਕਟਰ ਉੱਤੇ ਲੱਗਾ ਲੋਡਰ, ਟਰੈਕਟਰ ਵੱਖਰਾ"), 305000),
    "tedder": (("Tractor drawn tedder", "ट्रैक्टर से चलने वाला टेडर", "ਟਰੈਕਟਰ ਨਾਲ ਚੱਲਣ ਵਾਲਾ ਟੈਡਰ"), 262000),
}

# Stable choice IDs, independent of the spoken language. Only full variants reach SQL.
LABELS = {}
LIMITS = {}
for key, (names, spec) in MACHINES.items():
    if isinstance(spec, int):
        LABELS[key], LIMITS[key] = names, spec
    else:
        for variant, (details, limit) in spec.items():
            choice = f"{key}:{variant}"
            LABELS[choice] = tuple(f"{name}, {detail}" for name, detail in zip(names, details))
            LIMITS[choice] = limit

QUESTION = (
    "Which machine would you buy? Say its name, like Happy Seeder, or say other.",
    "आप कौन सी मशीन खरीदते? नाम बोलें, जैसे हैप्पी सीडर, या कहें दूसरी।",
    "ਤੁਸੀਂ ਕਿਹੜੀ ਮਸ਼ੀਨ ਖਰੀਦਦੇ? ਨਾਂ ਬੋਲੋ, ਜਿਵੇਂ ਹੈਪੀ ਸੀਡਰ, ਜਾਂ ਕਹੋ ਹੋਰ।",
)
VARIANT = ("Which version of {}?", "{} का कौन सा प्रकार?", "{} ਦੀ ਕਿਹੜੀ ਕਿਸਮ?")
OTHER = ("Other", "दूसरी", "ਹੋਰ")
UNKNOWN = (
    "I cannot verify that machine or version on the individual list. Ask the district agriculture office about Punjab’s approved models.",
    "व्यक्तिगत सूची में इस मशीन या प्रकार की पुष्टि नहीं कर सकता। पंजाब के मंज़ूर मॉडल ज़िला कृषि कार्यालय से पूछें।",
    "ਵਿਅਕਤੀਗਤ ਸੂਚੀ ਵਿੱਚ ਇਸ ਮਸ਼ੀਨ ਜਾਂ ਕਿਸਮ ਦੀ ਪੁਸ਼ਟੀ ਨਹੀਂ ਹੋ ਸਕਦੀ। ਪੰਜਾਬ ਦੇ ਮਨਜ਼ੂਰ ਮਾਡਲ ਜ਼ਿਲ੍ਹਾ ਖੇਤੀਬਾੜੀ ਦਫ਼ਤਰ ਤੋਂ ਪੁੱਛੋ।",
)
LISTED = (
    "{} was listed for individual farmers. Assistance was the lower of half the cost or ₹{}. "
    "Punjab must verify the model and approved manufacturer. This does not guarantee selection.",
    "{} व्यक्तिगत किसानों की सूची में थी। कीमत का आधा या ₹{}, जो कम हो, उतनी सहायता थी। "
    "पंजाब में मॉडल और मंज़ूर निर्माता की पुष्टि ज़रूरी है। चयन की गारंटी नहीं है।",
    "{} ਵਿਅਕਤੀਗਤ ਕਿਸਾਨਾਂ ਦੀ ਸੂਚੀ ਵਿੱਚ ਸੀ। ਕੀਮਤ ਦਾ ਅੱਧ ਜਾਂ ₹{}, ਜੋ ਘੱਟ ਹੋਵੇ, ਓਨੀ ਮਦਦ ਸੀ। "
    "ਪੰਜਾਬ ਵਿੱਚ ਮਾਡਲ ਅਤੇ ਮਨਜ਼ੂਰ ਨਿਰਮਾਤਾ ਦੀ ਪੁਸ਼ਟੀ ਜ਼ਰੂਰੀ ਹੈ। ਚੋਣ ਦੀ ਗਾਰੰਟੀ ਨਹੀਂ ਹੈ।",
)


def machine_check(choice: str | None, sql_limit: int | None, index: int) -> tuple[str, list[MissingFact]]:
    if choice is None:
        field, prompt, options = "crm_machine", QUESTION[index], MACHINES
        prefix = ""
    elif choice in MACHINES and isinstance(MACHINES[choice][1], dict):
        names, options = MACHINES[choice]
        field, prompt = "crm_variant", VARIANT[index].format(names[index])
        prefix = choice + ":"
    elif choice in LABELS and sql_limit == LIMITS[choice]:
        digits = str(sql_limit)
        amount = f"{digits[:-5]},{digits[-5:-3]},{digits[-3:]}" if len(digits) > 5 else f"{sql_limit:,}"
        return LISTED[index].format(LABELS[choice][index], amount), []
    else:
        return UNKNOWN[index], []
    choices = [{"value": prefix + key, "label": labels[index]} for key, (labels, _) in options.items()]
    choices.append({"value": "other", "label": OTHER[index]})
    return "", [MissingFact(field=field, type="select", prompt=prompt, options=choices, scheme_ids=["punjab-crm"])]
