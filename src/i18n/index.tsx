import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { en, type TKey } from "./en";
import { hi } from "./hi";
import { hinglish } from "./hinglish";

export type LangCode = string;

export interface LangInfo {
  code: LangCode;
  native: string;
  english: string;
  rtl?: boolean;
  /** "ready": has a translation file. "pending": listed target, no translation started. */
  status: "ready" | "pending";
  speech: string; // BCP-47 locale used for speech synthesis lookup
}

const READY: LangInfo[] = [
  { code: "en", native: "English", english: "English", status: "ready", speech: "en-IN" },
  { code: "hi", native: "हिन्दी", english: "Hindi", status: "ready", speech: "hi-IN" },
  { code: "hinglish", native: "Hinglish", english: "Hinglish (Hindi in Latin script)", status: "ready", speech: "hi-IN" },
];

const PENDING: Array<[string, string, string, string, boolean?]> = [
  ["pa", "ਪੰਜਾਬੀ", "Punjabi", "pa-IN"], ["gu", "ગુજરાતી", "Gujarati", "gu-IN"], ["mr", "मराठी", "Marathi", "mr-IN"],
  ["bn", "বাংলা", "Bengali", "bn-IN"], ["ta", "தமிழ்", "Tamil", "ta-IN"], ["te", "తెలుగు", "Telugu", "te-IN"],
  ["kn", "ಕನ್ನಡ", "Kannada", "kn-IN"], ["ml", "മലയാളം", "Malayalam", "ml-IN"], ["or", "ଓଡ଼ିଆ", "Odia", "or-IN"],
  ["as", "অসমীয়া", "Assamese", "as-IN"], ["ur", "اردو", "Urdu", "ur-IN", true], ["sa", "संस्कृतम्", "Sanskrit", "sa-IN"],
  ["ne", "नेपाली", "Nepali", "ne-NP"], ["gbm", "गढ़वळी", "Garhwali", "hi-IN"], ["kfy", "कुमाऊँनी", "Kumaoni", "hi-IN"],
  ["bho", "भोजपुरी", "Bhojpuri", "hi-IN"], ["mai", "मैथिली", "Maithili", "hi-IN"], ["kok", "कोंकणी", "Konkani", "kok-IN"],
  ["ks", "کٲشُر", "Kashmiri", "ks-IN", true], ["sd", "سنڌي", "Sindhi", "sd-IN", true], ["sat", "ᱥᱟᱱᱛᱟᱲᱤ", "Santali", "sat-IN"],
  ["es", "Español", "Spanish", "es-ES"], ["fr", "Français", "French", "fr-FR"], ["de", "Deutsch", "German", "de-DE"],
  ["pt", "Português", "Portuguese", "pt-BR"], ["ar", "العربية", "Arabic", "ar-SA", true], ["ru", "Русский", "Russian", "ru-RU"],
  ["id", "Bahasa Indonesia", "Indonesian", "id-ID"], ["ja", "日本語", "Japanese", "ja-JP"], ["ko", "한국어", "Korean", "ko-KR"],
  ["zh", "简体中文", "Simplified Chinese", "zh-CN"], ["tr", "Türkçe", "Turkish", "tr-TR"], ["vi", "Tiếng Việt", "Vietnamese", "vi-VN"],
  ["th", "ไทย", "Thai", "th-TH"], ["fil", "Filipino", "Filipino", "fil-PH"],
];

export const LANGUAGES: LangInfo[] = [
  ...READY,
  ...PENDING.map(([code, native, english, speech, rtl]) => ({ code, native, english, speech, rtl, status: "pending" as const })),
];

const TABLES: Record<string, Partial<Record<TKey, string>>> = { en, hi, hinglish };

export function translate(lang: LangCode, key: TKey): string {
  return TABLES[lang]?.[key] ?? en[key];
}

/** Keys the app can show in a language, for coverage reporting. */
export function coverage(lang: LangCode): { have: number; total: number } {
  const total = Object.keys(en).length;
  const have = lang === "en" ? total : Object.keys(TABLES[lang] ?? {}).length;
  return { have, total };
}

/** Financial and safety keys that must have a verified (non-fallback) string before a language is activated. */
export const CRITICAL_KEYS: TKey[] = [
  "net.realValue", "net.testValue", "wallet.send", "wallet.confirm", "wallet.fee", "wallet.insufficient",
  "wallet.mainnetGated", "wallet.invalidAddress", "wallet.invalidAmount", "safety.title", "safety.body", "games.unranked",
];

interface I18nCtx {
  lang: LangCode;
  info: LangInfo;
  setLang: (c: LangCode) => void;
  t: (k: TKey) => string;
}
const Ctx = createContext<I18nCtx | null>(null);
const KEY = "gullyarc:lang";

function detect(): LangCode {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && READY.some((l) => l.code === saved)) return saved;
  } catch {
    /* ignore */
  }
  return navigator.language?.toLowerCase().startsWith("hi") ? "hi" : "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<LangCode>(detect);
  const info = LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0];
  useEffect(() => {
    document.documentElement.lang = lang === "hinglish" ? "hi-Latn" : lang;
    document.documentElement.dir = info.rtl ? "rtl" : "ltr";
  }, [lang, info.rtl]);
  const setLang = useCallback((c: LangCode) => {
    if (!READY.some((l) => l.code === c)) return;
    setLangState(c);
    try {
      localStorage.setItem(KEY, c);
    } catch {
      /* ignore */
    }
  }, []);
  const value = useMemo<I18nCtx>(() => ({ lang, info, setLang, t: (k) => translate(lang, k) }), [lang, info, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useI18n outside I18nProvider");
  return c;
}
