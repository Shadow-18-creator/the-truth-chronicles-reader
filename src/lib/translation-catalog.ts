export type TranslationLanguage = {
  code: string;
  name: string;
  nativeName: string;
  group: string;
  dir?: "ltr" | "rtl";
};

export const TRANSLATION_LANGUAGES: TranslationLanguage[] = [
  // Indian & South Asian languages (21)
  { code: "hi", name: "Hindi", nativeName: "हिन्दी", group: "Indian & South Asian" },
  { code: "bn", name: "Bengali", nativeName: "বাংলা", group: "Indian & South Asian" },
  { code: "ta", name: "Tamil", nativeName: "தமிழ்", group: "Indian & South Asian" },
  { code: "te", name: "Telugu", nativeName: "తెలుగు", group: "Indian & South Asian" },
  { code: "mr", name: "Marathi", nativeName: "मराठी", group: "Indian & South Asian" },
  { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી", group: "Indian & South Asian" },
  { code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ", group: "Indian & South Asian" },
  { code: "ml", name: "Malayalam", nativeName: "മലയാളം", group: "Indian & South Asian" },
  { code: "pa", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ", group: "Indian & South Asian" },
  { code: "ur", name: "Urdu", nativeName: "اردو", group: "Indian & South Asian", dir: "rtl" },
  { code: "or", name: "Odia", nativeName: "ଓଡ଼ିଆ", group: "Indian & South Asian" },
  { code: "as", name: "Assamese", nativeName: "অসমীয়া", group: "Indian & South Asian" },
  { code: "ne", name: "Nepali", nativeName: "नेपाली", group: "Indian & South Asian" },
  { code: "si", name: "Sinhala", nativeName: "සිංහල", group: "Indian & South Asian" },
  { code: "sd", name: "Sindhi", nativeName: "سنڌي", group: "Indian & South Asian", dir: "rtl" },
  { code: "ks", name: "Kashmiri", nativeName: "کٲشُر", group: "Indian & South Asian", dir: "rtl" },
  { code: "kok", name: "Konkani", nativeName: "कोंकणी", group: "Indian & South Asian" },
  { code: "mai", name: "Maithili", nativeName: "मैथिली", group: "Indian & South Asian" },
  { code: "doi", name: "Dogri", nativeName: "डोगरी", group: "Indian & South Asian" },
  { code: "mni", name: "Manipuri (Meitei)", nativeName: "ꯃꯩꯇꯩꯂꯣꯟ", group: "Indian & South Asian" },
  { code: "dv", name: "Dhivehi", nativeName: "ދިވެހި", group: "Indian & South Asian", dir: "rtl" },
  { code: "sa", name: "Sanskrit", nativeName: "संस्कृतम्", group: "Indian & South Asian" },
  { code: "ps", name: "Pashto", nativeName: "پښتو", group: "Indian & South Asian", dir: "rtl" },

  // European languages (34)
  { code: "fr", name: "French", nativeName: "Français", group: "European" },
  { code: "de", name: "German", nativeName: "Deutsch", group: "European" },
  { code: "it", name: "Italian", nativeName: "Italiano", group: "European" },
  { code: "es", name: "Spanish", nativeName: "Español", group: "European" },
  { code: "pt-BR", name: "Portuguese (Brazil)", nativeName: "Português (Brasil)", group: "European" },
  { code: "pt-PT", name: "Portuguese (Portugal)", nativeName: "Português (Portugal)", group: "European" },
  { code: "nl", name: "Dutch", nativeName: "Nederlands", group: "European" },
  { code: "tr", name: "Turkish", nativeName: "Türkçe", group: "European" },
  { code: "ru", name: "Russian", nativeName: "Русский", group: "European" },
  { code: "pl", name: "Polish", nativeName: "Polski", group: "European" },
  { code: "uk", name: "Ukrainian", nativeName: "Українська", group: "European" },
  { code: "ro", name: "Romanian", nativeName: "Română", group: "European" },
  { code: "el", name: "Greek", nativeName: "Ελληνικά", group: "European" },
  { code: "cs", name: "Czech", nativeName: "Čeština", group: "European" },
  { code: "sk", name: "Slovak", nativeName: "Slovenčina", group: "European" },
  { code: "hu", name: "Hungarian", nativeName: "Magyar", group: "European" },
  { code: "sv", name: "Swedish", nativeName: "Svenska", group: "European" },
  { code: "da", name: "Danish", nativeName: "Dansk", group: "European" },
  { code: "no", name: "Norwegian", nativeName: "Norsk", group: "European" },
  { code: "fi", name: "Finnish", nativeName: "Suomi", group: "European" },
  { code: "bg", name: "Bulgarian", nativeName: "Български", group: "European" },
  { code: "hr", name: "Croatian", nativeName: "Hrvatski", group: "European" },
  { code: "sr", name: "Serbian", nativeName: "Српски", group: "European" },
  { code: "sl", name: "Slovenian", nativeName: "Slovenščina", group: "European" },
  { code: "bs", name: "Bosnian", nativeName: "Bosanski", group: "European" },
  { code: "sq", name: "Albanian", nativeName: "Shqip", group: "European" },
  { code: "mk", name: "Macedonian", nativeName: "Македонски", group: "European" },
  { code: "lt", name: "Lithuanian", nativeName: "Lietuvių", group: "European" },
  { code: "lv", name: "Latvian", nativeName: "Latviešu", group: "European" },
  { code: "et", name: "Estonian", nativeName: "Eesti", group: "European" },
  { code: "is", name: "Icelandic", nativeName: "Íslenska", group: "European" },
  { code: "ga", name: "Irish", nativeName: "Gaeilge", group: "European" },
  { code: "cy", name: "Welsh", nativeName: "Cymraeg", group: "European" },
  { code: "ca", name: "Catalan", nativeName: "Català", group: "European" },
  { code: "eu", name: "Basque", nativeName: "Euskara", group: "European" },
  { code: "gl", name: "Galician", nativeName: "Galego", group: "European" },
  { code: "mt", name: "Maltese", nativeName: "Malti", group: "European" },
  { code: "be", name: "Belarusian", nativeName: "Беларуская", group: "European" },
  { code: "lb", name: "Luxembourgish", nativeName: "Lëtzebuergesch", group: "European" },
  { code: "gd", name: "Scottish Gaelic", nativeName: "Gàidhlig", group: "European" },
  { code: "yi", name: "Yiddish", nativeName: "ייִדיש", group: "European", dir: "rtl" },

  // East & Southeast Asian languages (16)
  { code: "zh-CN", name: "Mandarin Chinese (Simplified)", nativeName: "简体中文", group: "East & Southeast Asian" },
  { code: "zh-TW", name: "Chinese (Traditional)", nativeName: "繁體中文", group: "East & Southeast Asian" },
  { code: "yue", name: "Cantonese", nativeName: "廣東話", group: "East & Southeast Asian" },
  { code: "ja", name: "Japanese", nativeName: "日本語", group: "East & Southeast Asian" },
  { code: "ko", name: "Korean", nativeName: "한국어", group: "East & Southeast Asian" },
  { code: "vi", name: "Vietnamese", nativeName: "Tiếng Việt", group: "East & Southeast Asian" },
  { code: "th", name: "Thai", nativeName: "ไทย", group: "East & Southeast Asian" },
  { code: "id", name: "Indonesian", nativeName: "Bahasa Indonesia", group: "East & Southeast Asian" },
  { code: "ms", name: "Malay", nativeName: "Bahasa Melayu", group: "East & Southeast Asian" },
  { code: "tl", name: "Filipino (Tagalog)", nativeName: "Tagalog", group: "East & Southeast Asian" },
  { code: "my", name: "Burmese", nativeName: "မြန်မာ", group: "East & Southeast Asian" },
  { code: "km", name: "Khmer", nativeName: "ភាសាខ្មែរ", group: "East & Southeast Asian" },
  { code: "lo", name: "Lao", nativeName: "ລາວ", group: "East & Southeast Asian" },
  { code: "jv", name: "Javanese", nativeName: "Basa Jawa", group: "East & Southeast Asian" },
  { code: "su", name: "Sundanese", nativeName: "Basa Sunda", group: "East & Southeast Asian" },
  { code: "ceb", name: "Cebuano", nativeName: "Cebuano", group: "East & Southeast Asian" },
  { code: "mn", name: "Mongolian", nativeName: "Монгол", group: "East & Southeast Asian" },
  { code: "bo", name: "Tibetan", nativeName: "བོད་སྐད", group: "East & Southeast Asian" },

  // Middle Eastern & Central Asian languages (12)
  { code: "ar", name: "Arabic", nativeName: "العربية", group: "Middle Eastern & Central Asian", dir: "rtl" },
  { code: "he", name: "Hebrew", nativeName: "עברית", group: "Middle Eastern & Central Asian", dir: "rtl" },
  { code: "fa", name: "Persian (Farsi)", nativeName: "فارسی", group: "Middle Eastern & Central Asian", dir: "rtl" },
  { code: "ku", name: "Kurdish (Kurmanji)", nativeName: "Kurmancî", group: "Middle Eastern & Central Asian" },
  { code: "ckb", name: "Kurdish (Sorani)", nativeName: "سۆرانی", group: "Middle Eastern & Central Asian", dir: "rtl" },
  { code: "ug", name: "Uyghur", nativeName: "ئۇيغۇرچە", group: "Middle Eastern & Central Asian", dir: "rtl" },
  { code: "az", name: "Azerbaijani", nativeName: "Azərbaycan", group: "Middle Eastern & Central Asian" },
  { code: "ka", name: "Georgian", nativeName: "ქართული", group: "Middle Eastern & Central Asian" },
  { code: "hy", name: "Armenian", nativeName: "Հայերեն", group: "Middle Eastern & Central Asian" },
  { code: "kk", name: "Kazakh", nativeName: "Қазақ тілі", group: "Middle Eastern & Central Asian" },
  { code: "uz", name: "Uzbek", nativeName: "Oʻzbek", group: "Middle Eastern & Central Asian" },
  { code: "ky", name: "Kyrgyz", nativeName: "Кыргызча", group: "Middle Eastern & Central Asian" },
  { code: "tg", name: "Tajik", nativeName: "Тоҷикӣ", group: "Middle Eastern & Central Asian" },
  { code: "tk", name: "Turkmen", nativeName: "Türkmençe", group: "Middle Eastern & Central Asian" },

  // African languages (14)
  { code: "sw", name: "Swahili", nativeName: "Kiswahili", group: "African" },
  { code: "am", name: "Amharic", nativeName: "አማርኛ", group: "African" },
  { code: "ha", name: "Hausa", nativeName: "Hausa", group: "African" },
  { code: "yo", name: "Yoruba", nativeName: "Yorùbá", group: "African" },
  { code: "ig", name: "Igbo", nativeName: "Igbo", group: "African" },
  { code: "zu", name: "Zulu", nativeName: "isiZulu", group: "African" },
  { code: "xh", name: "Xhosa", nativeName: "isiXhosa", group: "African" },
  { code: "af", name: "Afrikaans", nativeName: "Afrikaans", group: "African" },
  { code: "so", name: "Somali", nativeName: "Soomaali", group: "African" },
  { code: "rw", name: "Kinyarwanda", nativeName: "Ikinyarwanda", group: "African" },
  { code: "sn", name: "Shona", nativeName: "chiShona", group: "African" },
  { code: "mg", name: "Malagasy", nativeName: "Malagasy", group: "African" },
  { code: "om", name: "Oromo", nativeName: "Afaan Oromoo", group: "African" },
  { code: "ti", name: "Tigrinya", nativeName: "ትግርኛ", group: "African" },

  // Americas, Pacific & Classical (6)
  { code: "ht", name: "Haitian Creole", nativeName: "Kreyòl ayisyen", group: "Americas & Other" },
  { code: "qu", name: "Quechua", nativeName: "Runasimi", group: "Americas & Other" },
  { code: "haw", name: "Hawaiian", nativeName: "ʻŌlelo Hawaiʻi", group: "Americas & Other" },
  { code: "mi", name: "Māori", nativeName: "Te Reo Māori", group: "Americas & Other" },
  { code: "sm", name: "Samoan", nativeName: "Gagana Samoa", group: "Americas & Other" },
  { code: "eo", name: "Esperanto", nativeName: "Esperanto", group: "Americas & Other" },
  { code: "la", name: "Latin", nativeName: "Latina", group: "Americas & Other" },
];

export const getTranslationLanguage = (code: string) =>
  TRANSLATION_LANGUAGES.find((language) => language.code === code);

/** Filters supported translation languages by English name, native name, group, or code. */
export function filterTranslationLanguages(query: string): TranslationLanguage[] {
  const q = query.trim().toLowerCase();
  if (!q) return TRANSLATION_LANGUAGES;
  return TRANSLATION_LANGUAGES.filter(
    (lang) =>
      lang.name.toLowerCase().includes(q) ||
      lang.nativeName.toLowerCase().includes(q) ||
      lang.code.toLowerCase().includes(q) ||
      lang.group.toLowerCase().includes(q),
  );
}
