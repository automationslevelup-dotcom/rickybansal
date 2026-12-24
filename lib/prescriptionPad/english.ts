/**
 * Hindi / Sanskrit names used inside the app → the English wording printed in the report.
 * Only whole known words are changed. Text the astrologer typed in Hindi that is not in these
 * lists is printed exactly as typed (never half-translated).
 */
const WORDS: Record<string, string> = {
  "सूर्य": "Sun", "चंद्र": "Moon", "चन्द्र": "Moon", "चंद्रमा": "Moon", "मंगल": "Mars", "बुध": "Mercury", "गुरु": "Jupiter",
  "शुक्र": "Venus", "शनि": "Saturn", "राहु": "Rahu", "केतु": "Ketu", "लग्न": "Ascendant",
  "जाप": "Jap", "पाठ": "Path", "दान": "Daan", "मंत्र": "Mantra", "शांति": "Shanti", "पूजा": "Puja", "पूजन": "Pujan", "हवन": "Havan",
  "होम": "Hom", "अभिषेक": "Abhishek", "अनुष्ठान": "Anushthan", "रुद्र": "Rudra", "रुद्राक्ष": "Rudraksha", "यंत्र": "Yantra", "ग्रह": "Graha",
  "दोष": "Dosha", "योग": "Yoga", "काल": "Kaal", "कालसर्प": "Kaal Sarp", "सर्प": "Sarp", "व्रत": "Vrat", "उपवास": "Upvas", "उपाय": "Upay",
  "गायत्री": "Gayatri", "महामृत्युंजय": "Mahamrityunjaya", "हनुमान": "Hanuman", "चालीसा": "Chalisa", "सुंदरकांड": "Sundarkand",
  "स्तोत्र": "Stotra", "नवग्रह": "Navagraha", "बृहस्पति": "Brihaspati", "बार": "times", "दिन": "days", "रत्न": "Gemstone",
  "मांगलिक": "Manglik", "सर्पदोष": "Sarp Dosha", "गजकेसरी": "Gajakesari", "पितृ": "Pitra", "पुरुष": "Male", "स्त्री": "Female", "अन्य": "Other",
  "रत्ती": "ratti", "कैरेट": "carat", "मुखी": "Mukhi",
};

const PHRASES: Record<string, string> = {
  "कोई प्रमुख दोष नहीं": "No major doshas",
  "काल सर्प दोष": "Kaal Sarp Dosha", "मांगलिक दोष": "Manglik Dosha", "गजकेसरी योग": "Gajakesari Yoga", "चंद्र-मंगल योग": "Chandra-Mangal Yoga",
  "विशेष उपाय": "Special Remedies", "विशेष": "Special",
  // built-in remedies
  "प्रतिदिन प्रातः सूर्य को जल अर्पित करें": "Offer water to the Sun every morning.",
  "आदित्य हृदय स्तोत्र का पाठ करें": "Recite the Aditya Hridaya Stotra.",
  "रविवार को गुड़-गेहूँ का दान करें": "Donate jaggery and wheat on Sundays.",
  "तांबे का कड़ा धारण करें": "Wear a copper bangle (kada).",
  "ॐ सूर्याय नमः — 108 बार जाप करें": "Chant “Om Suryaya Namah” 108 times.",
  "शिव जी को जल चढ़ाएं": "Offer water to Lord Shiva.",
  "चांदी धारण करें": "Wear silver.",
  "सोमवार को दूध/चावल का दान करें": "Donate milk and rice on Mondays.",
  "ॐ चन्द्राय नमः — 108 बार जाप करें": "Chant “Om Chandraya Namah” 108 times.",
  "माता का आशीर्वाद लें": "Seek your mother’s blessings.",
  "हनुमान चालीसा का पाठ करें": "Recite the Hanuman Chalisa.",
  "मंगलवार का व्रत रखें": "Fast on Tuesdays.",
  "मसूर की दाल का दान करें": "Donate red lentils (masoor dal).",
  "सुन्दरकाण्ड का पाठ करें": "Recite the Sundarkand.",
  "ॐ मंगलाय नमः — 108 बार जाप करें": "Chant “Om Mangalaya Namah” 108 times.",
  "विष्णु सहस्रनाम का पाठ करें": "Recite the Vishnu Sahasranama.",
  "बुधवार को हरी वस्तु/मूँग का दान करें": "Donate green items or moong on Wednesdays.",
  "गणेश जी की पूजा करें": "Worship Lord Ganesha.",
  "ॐ बुधाय नमः — 108 बार जाप करें": "Chant “Om Budhaya Namah” 108 times.",
  "कन्या/विद्यार्थियों की सहायता करें": "Help young girls and students.",
  "गुरुवार का व्रत रखें": "Fast on Thursdays.",
  "पीपल को जल दें": "Offer water to a peepal tree.",
  "चने की दाल / हल्दी का दान करें": "Donate chana dal and turmeric.",
  "विष्णु/गुरु मंत्र का जाप करें": "Chant the Vishnu or Guru mantra.",
  "ॐ गुरवे नमः — 108 बार जाप करें": "Chant “Om Gurave Namah” 108 times.",
  "शुक्रवार को लक्ष्मी पूजा करें": "Worship Goddess Lakshmi on Fridays.",
  "सफेद वस्त्र/मिष्ठान्न का दान करें": "Donate white clothes or sweets.",
  "शुक्र मंत्र का जाप करें": "Chant the Shukra (Venus) mantra.",
  "गौ सेवा करें": "Serve cows.",
  "ॐ शुक्राय नमः — 108 बार जाप करें": "Chant “Om Shukraya Namah” 108 times.",
  "शनि को सरसों का तेल अर्पित करें": "Offer mustard oil to Lord Shani.",
  "शनिवार का व्रत रखें": "Fast on Saturdays.",
  "काले तिल/उड़द का दान करें": "Donate black sesame or urad.",
  "हनुमान जी की पूजा करें": "Worship Lord Hanuman.",
  "पीपल के नीचे दीप जलाएं": "Light a lamp under a peepal tree.",
  "ॐ शं शनैश्चराय नमः — 108 बार जाप करें": "Chant “Om Sham Shanaishcharaya Namah” 108 times.",
  "कौवे/गरीब को भोजन कराएं": "Feed crows and the poor.",
  "राहु मंत्र का जाप करें": "Chant the Rahu mantra.",
  "नीले/साबुत उड़द का दान करें": "Donate whole urad or blue items.",
  "भैरव जी की पूजा करें": "Worship Lord Bhairava.",
  "ॐ राम राहवे नमः — 108 बार जाप करें": "Chant “Om Ram Rahave Namah” 108 times.",
  "कम्बल का दान करें": "Donate a blanket.",
  "केतु मंत्र का जाप करें": "Chant the Ketu mantra.",
  "कुत्ते को रोटी खिलाएं": "Feed roti to dogs.",
  "ॐ कें केतवे नमः — 108 बार जाप करें": "Chant “Om Kem Ketave Namah” 108 times.",
  "दो-रंगी कम्बल का दान करें": "Donate a two-coloured blanket.",
};
const nfc = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim();
const PHRASE_MAP = new Map(Object.entries(PHRASES).map(([k, v]) => [nfc(k), v]));
const WORD_MAP = new Map(Object.entries(WORDS).map(([k, v]) => [nfc(k), v]));
const DEV = /[\u0900-\u097f]+/g;

const RASHI_EN: Record<string, string> = {
  Mesha: "Aries", Vrishabha: "Taurus", Mithuna: "Gemini", Karka: "Cancer", Simha: "Leo", Kanya: "Virgo",
  Tula: "Libra", Vrishchika: "Scorpio", Dhanu: "Sagittarius", Makara: "Capricorn", Kumbha: "Aquarius", Meena: "Pisces",
};
export const SIGNS_EN = Object.values(RASHI_EN);
export const signEn = (s: string) => RASHI_EN[s] ?? s;

export function toEnglish(text: string): string {
  const src = nfc(text ?? "");
  if (!src || !/[\u0900-\u097f]/.test(src)) return text ?? "";
  const whole = PHRASE_MAP.get(src);
  if (whole) return whole;
  // "remedy text (11)" — keep the count
  const c = src.match(/^(.*?)\s*\(([^()]*)\)$/);
  if (c && PHRASE_MAP.has(c[1])) return `${PHRASE_MAP.get(c[1])!.replace(/\.$/, "")} (${toEnglish(c[2])})`;
  if (src.includes(", ")) return src.split(", ").map(toEnglish).join(", ");
  const words = src.match(DEV) ?? [];
  return words.every((w) => WORD_MAP.has(w)) ? src.replace(DEV, (w) => WORD_MAP.get(w)!) : text;
}

export const ABBR_EN: Record<string, string> = { Sun: "Su", Moon: "Mo", Mars: "Ma", Mercury: "Me", Jupiter: "Ju", Venus: "Ve", Saturn: "Sa", Rahu: "Ra", Ketu: "Ke" };
