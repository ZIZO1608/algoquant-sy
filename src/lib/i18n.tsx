import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "en" | "ar";
export type L = { en: string; ar: string };

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (l: L) => string; dir: "ltr" | "rtl" };
const I18n = createContext<Ctx | null>(null);

/** ?lang=ar or ?lang=en in the address (links shared in Arabic, search results) wins over the saved choice. */
const urlLang = (): Lang | null => {
  const q = new URLSearchParams(window.location.search).get("lang");
  return q === "ar" || q === "en" ? q : null;
};

export function readLang(): Lang {
  const fromUrl = urlLang();
  if (fromUrl) return fromUrl;
  try {
    const saved = localStorage.getItem("aq_lang");
    if (saved === "en" || saved === "ar") return saved;
  } catch {
    /* storage blocked */
  }
  return navigator.language?.toLowerCase().startsWith("ar") ? "ar" : "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readLang);
  const dir = lang === "ar" ? "rtl" : "ltr";

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  const setLang = (l: Lang) => {
    setLangState(l);
    // keep the address in step, so a copied link opens in the same language (Arabic pages are ?lang=ar)
    const url = new URL(window.location.href);
    if (l === "ar") url.searchParams.set("lang", "ar");
    else url.searchParams.delete("lang");
    window.history.replaceState(window.history.state, "", url);
    try {
      localStorage.setItem("aq_lang", l);
    } catch {
      /* storage blocked */
    }
  };

  return <I18n.Provider value={{ lang, setLang, dir, t: (l) => l[lang] }}>{children}</I18n.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18n);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}

/** Shorthand for a bilingual string. */
export const l = (en: string, ar: string): L => ({ en, ar });
