import { useEffect, useRef, useState } from "react";
import { l, useI18n } from "../../lib/i18n";
import { useApi } from "./bits";

type Event = { id: string; t: number; cur: string; impact: 2 | 3; actual: string; forecast: string; previous: string; name: string };

/** The events people look for most, in Arabic. Anything else keeps MetaTrader's English name. */
const AR: [RegExp, string][] = [
  [/^Nonfarm Payrolls/i, "الوظائف الأمريكية (NFP)"],
  [/^ADP Nonfarm/i, "وظائف القطاع الخاص (ADP)"],
  [/^Unemployment Rate/i, "معدل البطالة"],
  [/^Initial Jobless Claims/i, "طلبات إعانة البطالة"],
  [/^JOLTS/i, "الوظائف الشاغرة (JOLTS)"],
  [/^Core CPI/i, "التضخم الأساسي (Core CPI)"],
  [/^CPI/i, "التضخم (CPI)"],
  [/^Core PCE/i, "التضخم الأساسي (Core PCE)"],
  [/^PPI/i, "أسعار المنتجين (PPI)"],
  [/^GDP/i, "الناتج المحلي (GDP)"],
  [/^Core Retail Sales/i, "مبيعات التجزئة الأساسية"],
  [/^Retail Sales/i, "مبيعات التجزئة"],
  [/Interest Rate Decision/i, "قرار الفائدة"],
  [/^FOMC Minutes/i, "محضر اجتماع الفيدرالي"],
  [/^FOMC Press Conference/i, "المؤتمر الصحفي للفيدرالي"],
  [/^EIA Crude Oil Stocks/i, "مخزونات النفط الأمريكية"],
  [/Trade Balance/i, "الميزان التجاري"],
];
/** "m/m", "y/y" and "q/q" change what the number means, so they stay next to the Arabic name. */
const arabic = (name: string) => {
  const hit = AR.find(([re]) => re.test(name));
  const span = name.match(/\b[myq]\/[myq]\b/)?.[0];
  return hit ? `${hit[1]}${span ? ` ${span}` : ""}` : null;
};

/** This week's economic events from MetaTrader's own calendar, in the visitor's time. Opens at the next one. */
export function EventCalendar() {
  const { t, lang } = useI18n();
  const { data, failed } = useApi<{ events: Event[] | null }>("/api/calendar", 60_000);
  const [highOnly, setHighOnly] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLLIElement>(null);
  const locale = lang === "ar" ? "ar-u-nu-latn" : "en-GB";
  const events = (data?.events ?? []).filter((e) => !highOnly || e.impact === 3);
  const nextId = events.find((e) => e.t > Date.now())?.id;
  const loaded = events.length > 0;

  useEffect(() => {
    // only the list scrolls, never the page
    if (box.current && next.current) box.current.scrollTop = Math.max(0, next.current.offsetTop - 48);
  }, [loaded, highOnly]);

  const day = (ms: number) => new Date(ms).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  const figure = (label: string, v: string, strong = false) =>
    v && (
      <span className="whitespace-nowrap">
        {label} <b dir="ltr" className={`num font-medium ${strong ? "text-white" : "text-[#c4d4ea]"}`}>{v}</b>
      </span>
    );

  return (
    <>
      <div className="mb-3 flex gap-2">
        {[false, true].map((v) => (
          <button key={String(v)} type="button" aria-pressed={highOnly === v} onClick={() => setHighOnly(v)} className={`chip min-h-[40px] px-3 ${highOnly === v ? "border-aq/60 bg-aq/10 text-white" : "hover:text-white"}`}>
            {v ? t(l("High impact", "الأهم بس")) : t(l("All", "الكل"))}
          </button>
        ))}
      </div>
      {!loaded ? (
        <p className="grid min-h-[200px] place-items-center px-6 text-center text-sm text-mute">
          {data?.events
            ? t(l("No important events in the next days.", "ما في أحداث مهمة بالأيام الجاية."))
            : data || failed
              ? t(l("The calendar isn't available right now. It comes back by itself.", "التقويم مو متوفر هلق. بيرجع لحاله."))
              : t(l("Loading…", "عم يحمّل…"))}
        </p>
      ) : (
        <div ref={box} tabIndex={0} role="region" aria-label={t(l("Economic calendar", "التقويم الاقتصادي"))} className="relative h-[340px] overflow-y-auto overscroll-contain">
          <ul>
            {events.map((e, i) => {
              const past = e.t <= Date.now();
              const newDay = i === 0 || day(e.t) !== day(events[i - 1].t);
              const ar = lang === "ar" ? arabic(e.name) : null;
              return (
                <li key={e.id} ref={e.id === nextId ? next : undefined}>
                  {newDay && <p className="sticky top-0 z-10 bg-ink-2 py-2 text-xs font-semibold text-aq-light">{day(e.t)}</p>}
                  <div className={`flex gap-3 border-t border-ink-line py-2.5 text-sm ${past ? "opacity-60" : ""}`}>
                    <span dir="ltr" className="num w-11 shrink-0 text-mute">{new Date(e.t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>
                    <span className="w-9 shrink-0 font-semibold text-white">{e.cur}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start gap-2">
                        <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${e.impact === 3 ? "bg-rose-400" : "bg-amber-400"}`} role="img" aria-label={e.impact === 3 ? t(l("High impact", "تأثير قوي")) : t(l("Medium impact", "تأثير متوسط"))} />
                        {ar ? <span className="text-white">{ar}</span> : <bdi className="text-white">{e.name}</bdi>}
                      </span>
                      <span className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-mute">
                        {figure(t(l("Actual", "الفعلي")), e.actual, true)}
                        {figure(t(l("Forecast", "المتوقع")), e.forecast)}
                        {figure(t(l("Previous", "السابق")), e.previous)}
                      </span>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <p className="mt-3 text-xs text-mute">{t(l("Times are in your time zone. Red: high impact, yellow: medium.", "الأوقات حسب توقيت جهازك. الأحمر: تأثير قوي، الأصفر: متوسط."))}</p>
    </>
  );
}
