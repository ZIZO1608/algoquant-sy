import { ArrowUpRight, BookOpen, Bot, FlaskConical, HelpCircle, LineChart, Search as SearchIcon, Target, X, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { INDICATORS, INSTRUMENTS, type IndicatorId } from "../content/indicators";
import { faq } from "../content/trading";
import { useConfig } from "../lib/config";
import { l, useI18n, type L } from "../lib/i18n";
import { IndicatorIcon } from "./IndicatorIcon";
import { MarketIcon } from "./MarketIcon";
import { play } from "../lib/sound";
import { track } from "../lib/track";

type Hit = { key: string; icon: LucideIcon; ind?: IndicatorId; market?: string; group: L; title: string; sub: string; to: string; words: string };

const PAGES: { to: string; title: L; words: string; feature?: "opportunities" | "insights" | "submissions" | "bots" }[] = [
  { to: "/opportunities", title: l("Opportunities", "قائمة الفرص"), words: "signals setups buy sell فرص إشارات شراء بيع توصيات", feature: "opportunities" },
  { to: "/opportunities#view", title: l("Market view", "فهم السوق"), words: "analysis ai news today تحليل اليوم نصيحة ذكاء", feature: "insights" },
  { to: "/account", title: l("My account and bots", "حسابي وبوتاتي"), words: "login sign in register password download دخول تسجيل كلمة سر تنزيل" },
  { to: "/indicators", title: l("Indicator Lab", "مختبر المؤشرات"), words: "settings tested إعدادات" },
  { to: "/markets", title: l("Live markets", "الأسواق المباشرة"), words: "charts heatmap شارت خريطة أسعار" },
  { to: "/calendar", title: l("US news and market hours", "الأخبار الأمريكية وساعات الأسواق"), words: "economic calendar cpi nfp fed fomc gdp open close session exchange new york london تقويم اقتصادي أخبار فائدة تضخم وظائف دوام بورصة جلسة افتتاح إغلاق" },
  { to: "/calculator", title: l("Risk calculator", "حاسبة المخاطرة"), words: "lot size position margin stop risk reward لوت حجم هامش وقف مخاطر حاسبة رافعة" },
  { to: "/bots", title: l("Bot Vault", "البوتات"), words: "expert advisor ea robot mt4 mt5 اكسبرت روبوت", feature: "bots" },
  { to: "/submit", title: l("Suggest or sell a bot", "اقترح أو بيع بوت"), words: "developer idea share مطور فكرة نسبة", feature: "submissions" },
  { to: "/my", title: l("My desk: favourites and alerts", "مساحتي: المفضلة والتنبيهات"), words: "star notify favorites اشعار إشعار تنبيه نجمة" },
  { to: "/connect", title: l("Connect MetaTrader 5", "اربط MetaTrader 5"), words: "mt5 account link ربط حساب" },
  { to: "/orbex", title: l("Open an Orbex account", "افتح حساب Orbex"), words: "broker register وسيط تسجيل" },
  { to: "/terms", title: l("Terms and conditions", "الشروط والأحكام"), words: "legal قانون" },
  { to: "/privacy", title: l("Privacy policy", "سياسة الخصوصية"), words: "data cookies بيانات كوكيز" },
];

/** Same letters, however they were typed: أ إ آ → ا, ة → ه, ى → ي, no diacritics, lower case. */
const norm = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f\u064b-\u0652\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[/\-_.]/g, "");

function useHits(q: string): Hit[] {
  const { t } = useI18n();
  const { bots, indicators, features } = useConfig();
  const all = useMemo<Hit[]>(() => {
    const G = { page: l("Pages", "الصفحات"), market: l("Markets", "الأسواق"), ind: l("Indicators", "المؤشرات"), bot: l("Bots", "البوتات"), faq: l("Questions", "الأسئلة") };
    return [
      ...INSTRUMENTS.map((i) => ({ key: `m${i.id}`, icon: LineChart, market: i.id, group: G.market, title: t(i.name), sub: i.id, to: `/indicators?s=${i.id}`, words: `${i.id} ${i.name.en} ${i.name.ar} ${i.group.en} ${i.group.ar}` })),
      ...INDICATORS.map((i) => ({ key: `i${i.id}`, icon: FlaskConical, ind: i.id, group: G.ind, title: t(i.name), sub: t(i.rule), to: `/indicators/${i.id}`, words: `${i.id} ${i.name.en} ${i.name.ar}` })),
      ...indicators.map((i) => ({ key: `c${i.id}`, icon: FlaskConical, group: G.ind, title: t(l(i.name_en || i.name_ar, i.name_ar || i.name_en)), sub: [i.source, i.market].filter(Boolean).join(" · "), to: "/indicators#catalog", words: `${i.name_en} ${i.name_ar} ${i.source} ${i.market}` })),
      ...bots.map((b) => ({ key: `b${b.id}`, icon: Bot, group: G.bot, title: b.name, sub: [b.platform === "MQL4" ? "MT4" : "MT5", b.market].filter(Boolean).join(" · "), to: `/bots#bot-${b.id}`, words: `${b.name} ${b.market} ${b.developer} ${b.desc_en} ${b.desc_ar}` })),
      ...PAGES.filter((p) => !p.feature || (p.feature === "bots" ? bots.length > 0 : features[p.feature])).map((p) => ({ key: p.to, icon: p.to.startsWith("/opportunities") ? Target : BookOpen, group: G.page, title: t(p.title), sub: "", to: p.to, words: `${p.title.en} ${p.title.ar} ${p.words}` })),
      ...faq.map((f, i) => ({ key: `f${i}`, icon: HelpCircle, group: G.faq, title: t(f.q), sub: "", to: "/risk", words: `${f.q.en} ${f.q.ar}` })),
    ];
  }, [t, bots, indicators, features]);
  return useMemo(() => {
    const words = q.trim().split(/\s+/).map(norm).filter(Boolean);
    if (!words.length) return all.filter((h) => h.key[0] === "/").slice(0, 6);
    return all
      .map((h) => {
        const title = norm(h.title);
        const text = `${title} ${norm(h.words)}`;
        // every word has to be there; titles count more, and starting with it most
        return { h, s: words.every((w) => text.includes(w)) ? words.reduce((n, w) => n + (title.startsWith(w) ? 3 : title.includes(w) ? 2 : 1), 0) : 0 };
      })
      .filter((x) => x.s)
      .sort((a, b) => b.s - a.s)
      .slice(0, 12)
      .map((x) => x.h);
  }, [all, q]);
}

const OPEN = "aq:search";
export const openSearch = () => window.dispatchEvent(new Event(OPEN));

/** The search window. Mounted once in the trading shell; opens with Ctrl/⌘ K, "/" or any search button. */
export function SearchDialog() {
  const { t } = useI18n();
  const go = useNavigate();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const back = useRef<Element | null>(null);
  const hits = useHits(q);

  useEffect(() => {
    const show = () => {
      back.current = document.activeElement;
      setQ("");
      setAt(0);
      setOpen(true);
      play("open");
    };
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as Element | null)?.closest?.("input, textarea, select, [contenteditable]");
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing)) {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener(OPEN, show);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener(OPEN, show);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      (back.current as HTMLElement | null)?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  const pick = (h: Hit) => {
    track("trading", "search", window.location.pathname, { q: q.slice(0, 60), to: h.to });
    setOpen(false);
    go(h.to);
  };
  return createPortal(
    <div className="animate-fade-in fixed inset-0 z-[80] bg-black/70 p-3 pt-[max(12px,8vh)] backdrop-blur-sm" onMouseDown={() => setOpen(false)}>
      <div role="dialog" aria-modal="true" aria-label={t(l("Search", "بحث"))} className="animate-pop-in mx-auto flex max-h-[80dvh] max-w-2xl flex-col overflow-hidden rounded-2xl border border-ink-line bg-ink-2 shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-ink-line px-4">
          <SearchIcon size={20} className="shrink-0 text-aq-light" aria-hidden />
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setAt(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
              else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setAt((n) => (hits.length ? (n + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length : 0));
              } else if (e.key === "Enter" && hits[at]) {
                // closing gives the focus back to the search button, which the same key press would click again
                e.preventDefault();
                pick(hits[at]);
              }
            }}
            role="combobox"
            aria-expanded="true"
            aria-controls="aq-hits"
            aria-activedescendant={hits[at] ? `aq-hit-${at}` : undefined}
            className="h-16 min-w-0 flex-1 bg-transparent text-lg text-white outline-none placeholder:text-mute/70"
            placeholder={t(l("Gold, RSI, a bot…", "الذهب، RSI، بوت…"))}
            autoComplete="off"
            enterKeyHint="go"
          />
          <button type="button" onClick={() => setOpen(false)} className="grid h-11 w-11 place-items-center rounded-lg text-mute hover:bg-white/5 hover:text-white" aria-label={t(l("Close", "إغلاق"))}>
            <X size={18} />
          </button>
        </div>
        <ul id="aq-hits" role="listbox" className="overflow-y-auto p-2">
          {hits.map((h, i) => (
            <li key={h.key} id={`aq-hit-${i}`} role="option" aria-selected={i === at}>
              <button type="button" tabIndex={-1} onMouseMove={() => setAt(i)} onClick={() => pick(h)} className={`flex min-h-[52px] w-full items-center gap-3 rounded-xl px-3 py-2 text-start ${i === at ? "bg-aq/15" : ""}`}>
                {h.ind ? <IndicatorIcon id={h.ind} size={30} className="-mx-1.5" /> : h.market ? <MarketIcon id={h.market} size={30} className="-mx-1.5" /> : <h.icon size={18} className="shrink-0 text-aq-light" aria-hidden />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-white">{h.title}</span>
                  {h.sub && <span className="block truncate text-xs text-mute">{h.sub}</span>}
                </span>
                <span className="shrink-0 text-xs text-mute">{t(h.group)}</span>
                <ArrowUpRight size={15} className="shrink-0 text-mute rtl:-scale-x-100" aria-hidden />
              </button>
            </li>
          ))}
          {!hits.length && <li className="px-4 py-10 text-center text-sm text-mute">{t(l("Nothing found. Try another word, like “gold” or “MACD”.", "ما لقينا شي. جرّب كلمة تانية، متل «ذهب» أو «MACD»."))}</li>}
        </ul>
      </div>
    </div>,
    document.body,
  );
}

/** The big search field on the home page and the tools pages. */
export function SearchBar({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  return (
    <button type="button" data-tour="search" onClick={openSearch} className={`search-bar flex h-14 w-full items-center gap-3 rounded-2xl border border-ink-line bg-ink-2 px-5 text-start text-mute sm:h-16 sm:text-lg ${className}`}>
      <SearchIcon size={22} className="shrink-0 text-aq-light" aria-hidden />
      <span className="flex-1 truncate">{t(l("Search markets, indicators and bots", "دوّر على سوق، مؤشر أو بوت"))}</span>
      <kbd className="hidden rounded-md border border-ink-line px-2 py-0.5 font-mono text-xs sm:block" dir="ltr">Ctrl K</kbd>
    </button>
  );
}
