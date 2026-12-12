export interface LanguageMeta {
  code: string;
  name: string; // Native endonym
  englishName: string; // English name for universal search
  dir: "ltr" | "rtl";
}

/**
 * Top 50 global languages by speakers and web reach.
 * Codes follow BCP-47 and match `client/src/i18n/locales/<code>.ts` (except bundled `en`).
 */
export const LANGUAGES: readonly LanguageMeta[] = [
  { code: "en", name: "English", englishName: "English", dir: "ltr" },
  { code: "zh-Hans", name: "简体中文", englishName: "Chinese (Simplified)", dir: "ltr" },
  { code: "zh-Hant", name: "繁體中文", englishName: "Chinese (Traditional)", dir: "ltr" },
  { code: "hi", name: "हिन्दी", englishName: "Hindi", dir: "ltr" },
  { code: "es", name: "Español", englishName: "Spanish", dir: "ltr" },
  { code: "fr", name: "Français", englishName: "French", dir: "ltr" },
  { code: "ar", name: "العربية", englishName: "Arabic", dir: "rtl" },
  { code: "bn", name: "বাংলা", englishName: "Bengali", dir: "ltr" },
  { code: "pt", name: "Português", englishName: "Portuguese", dir: "ltr" },
  { code: "ru", name: "Русский", englishName: "Russian", dir: "ltr" },
  { code: "ur", name: "اردو", englishName: "Urdu", dir: "rtl" },
  { code: "id", name: "Bahasa Indonesia", englishName: "Indonesian", dir: "ltr" },
  { code: "de", name: "Deutsch", englishName: "German", dir: "ltr" },
  { code: "ja", name: "日本語", englishName: "Japanese", dir: "ltr" },
  { code: "sw", name: "Kiswahili", englishName: "Swahili", dir: "ltr" },
  { code: "mr", name: "मराठी", englishName: "Marathi", dir: "ltr" },
  { code: "te", name: "తెలుగు", englishName: "Telugu", dir: "ltr" },
  { code: "tr", name: "Türkçe", englishName: "Turkish", dir: "ltr" },
  { code: "ta", name: "தமிழ்", englishName: "Tamil", dir: "ltr" },
  { code: "vi", name: "Tiếng Việt", englishName: "Vietnamese", dir: "ltr" },
  { code: "ko", name: "한국어", englishName: "Korean", dir: "ltr" },
  { code: "it", name: "Italiano", englishName: "Italian", dir: "ltr" },
  { code: "th", name: "ไทย", englishName: "Thai", dir: "ltr" },
  { code: "gu", name: "ગુજરાતી", englishName: "Gujarati", dir: "ltr" },
  { code: "fa", name: "فارسی", englishName: "Persian", dir: "rtl" },
  { code: "pl", name: "Polski", englishName: "Polish", dir: "ltr" },
  { code: "uk", name: "Українська", englishName: "Ukrainian", dir: "ltr" },
  { code: "ml", name: "മലയാളം", englishName: "Malayalam", dir: "ltr" },
  { code: "kn", name: "ಕನ್ನಡ", englishName: "Kannada", dir: "ltr" },
  { code: "pa", name: "ਪੰਜਾਬੀ", englishName: "Punjabi", dir: "ltr" },
  { code: "nl", name: "Nederlands", englishName: "Dutch", dir: "ltr" },
  { code: "ro", name: "Română", englishName: "Romanian", dir: "ltr" },
  { code: "el", name: "Ελληνικά", englishName: "Greek", dir: "ltr" },
  { code: "cs", name: "Čeština", englishName: "Czech", dir: "ltr" },
  { code: "sv", name: "Svenska", englishName: "Swedish", dir: "ltr" },
  { code: "hu", name: "Magyar", englishName: "Hungarian", dir: "ltr" },
  { code: "he", name: "עברית", englishName: "Hebrew", dir: "rtl" },
  { code: "tl", name: "Tagalog", englishName: "Filipino / Tagalog", dir: "ltr" },
  { code: "ms", name: "Bahasa Melayu", englishName: "Malay", dir: "ltr" },
  { code: "my", name: "မြန်မာ", englishName: "Burmese", dir: "ltr" },
  { code: "am", name: "አማርኛ", englishName: "Amharic", dir: "ltr" },
  { code: "ha", name: "Hausa", englishName: "Hausa", dir: "ltr" },
  { code: "yo", name: "Yorùbá", englishName: "Yoruba", dir: "ltr" },
  { code: "da", name: "Dansk", englishName: "Danish", dir: "ltr" },
  { code: "fi", name: "Suomi", englishName: "Finnish", dir: "ltr" },
  { code: "nb", name: "Norsk Bokmål", englishName: "Norwegian", dir: "ltr" },
  { code: "sk", name: "Slovenčina", englishName: "Slovak", dir: "ltr" },
  { code: "bg", name: "Български", englishName: "Bulgarian", dir: "ltr" },
  { code: "hr", name: "Hrvatski", englishName: "Croatian", dir: "ltr" },
  { code: "sr", name: "Српски", englishName: "Serbian", dir: "ltr" },
] as const;

export type LocaleCode = (typeof LANGUAGES)[number]["code"];

const LANGUAGE_MAP = new Map<string, LanguageMeta>(LANGUAGES.map((l) => [l.code.toLowerCase(), l]));

const ALIAS_MAP: Record<string, LocaleCode> = {
  zh: "zh-Hans",
  "zh-cn": "zh-Hans",
  "zh-sg": "zh-Hans",
  "zh-hans": "zh-Hans",
  "zh-tw": "zh-Hant",
  "zh-hk": "zh-Hant",
  "zh-mo": "zh-Hant",
  "zh-hant": "zh-Hant",
  fil: "tl",
  no: "nb",
  nn: "nb",
  iw: "he",
  in: "id",
  cmn: "zh-Hans",
  yue: "zh-Hant",
  bs: "hr",
};

export function getLanguageMeta(code: LocaleCode): LanguageMeta {
  return LANGUAGE_MAP.get(code.toLowerCase()) ?? LANGUAGES[0]!;
}

/**
 * Infers the best supported LocaleCode from browser `navigator.languages`
 * without touching network, IP, or storage.
 */
export function inferLocale(browserLanguages?: readonly string[]): LocaleCode {
  const candidates =
    browserLanguages && browserLanguages.length > 0
      ? browserLanguages
      : typeof navigator !== "undefined"
        ? navigator.languages?.length
          ? navigator.languages
          : navigator.language
            ? [navigator.language]
            : []
        : [];

  for (const raw of candidates) {
    if (!raw) continue;
    const normalized = raw.trim().replace(/_/g, "-").toLowerCase();
    if (!normalized) continue;

    const exact = LANGUAGE_MAP.get(normalized);
    if (exact) return exact.code as LocaleCode;

    const exactAlias = ALIAS_MAP[normalized];
    if (exactAlias) return exactAlias;

    // Handle script/region variants like zh-Hans-CN, zh-Hant-TW
    const parts = normalized.split("-");
    if (parts.length >= 2) {
      const twoPart = `${parts[0]}-${parts[1]}`;
      const matchTwo =
        LANGUAGE_MAP.get(twoPart) ??
        (ALIAS_MAP[twoPart] ? getLanguageMeta(ALIAS_MAP[twoPart]!) : undefined);
      if (matchTwo) return matchTwo.code as LocaleCode;
    }

    const base = parts[0] ?? "";
    const baseMatch = LANGUAGE_MAP.get(base);
    if (baseMatch) return baseMatch.code as LocaleCode;

    const baseAlias = ALIAS_MAP[base];
    if (baseAlias) return baseAlias;
  }

  return "en";
}
