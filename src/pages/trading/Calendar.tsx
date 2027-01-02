import { Clock, Globe2, Newspaper, Sun } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { PageHero } from "../../components/ui";
import { GlideThumb } from "../../components/GlideThumb";
import { NEWS, newsCards, type NewsCard, type UsEvent } from "../../content/usNews";
import { l, useI18n, type L } from "../../lib/i18n";
import { EXCHANGES, exchangeState, forexWeek, overlaps, sessionsIn, ZONES, zoneDay, zoneTz, zoneWeek, type ExchangeState, type Zone } from "../../lib/marketHours";
import { Loading, LOAD_FAILED, marketName, useApi } from "./bits";

// The US news that matters, and which market is open now, in Syria's time (or Iraq's or Lebanon's). Hours are never fixed
// numbers: src/lib/marketHours.ts works each one out from the market's own clocks.

const ZONE_NAME: Record<Zone, L> = { sy: l("Syria", "سوريا"), iq: l("Iraq", "العراق"), lb: l("Lebanon", "لبنان") };
const ZONE_TIME: Record<Zone, L> = { sy: l("Syria time", "بتوقيت سوريا"), iq: l("Iraq time", "بتوقيت العراق"), lb: l("Lebanon time", "بتوقيت لبنان") };
const EXCHANGE: Record<string, { name: L; place: L }> = {
  nyse: { name: l("New York (NYSE)", "نيويورك (NYSE)"), place: l("United States", "أمريكا") },
  nasdaq: { name: l("Nasdaq", "ناسداك"), place: l("United States", "أمريكا") },
  london: { name: l("London", "لندن"), place: l("United Kingdom", "بريطانيا") },
  frankfurt: { name: l("Frankfurt (Xetra)", "فرانكفورت (Xetra)"), place: l("Germany", "ألمانيا") },
  tokyo: { name: l("Tokyo", "طوكيو"), place: l("Japan", "اليابان") },
  hongkong: { name: l("Hong Kong", "هونغ كونغ"), place: l("China", "الصين") },
  sydney: { name: l("Sydney", "سيدني"), place: l("Australia", "أستراليا") },
};
const SESSION: Record<string, { name: L; c: string }> = {
  sydney: { name: l("Sydney", "سيدني"), c: "bg-violet-400" },
  tokyo: { name: l("Tokyo", "طوكيو"), c: "bg-rose-400" },
  london: { name: l("London", "لندن"), c: "bg-sky-400" },
  newyork: { name: l("New York", "نيويورك"), c: "bg-emerald-400" },
};
const STATE: Record<ExchangeState["state"], { name: L; c: string }> = {
  open: { name: l("Open now", "مفتوح هلق"), c: "bg-emerald-400/15 text-emerald-300" },
  break: { name: l("Lunch break", "استراحة"), c: "bg-amber-400/15 text-amber-300" },
  closed: { name: l("Closed", "مغلق"), c: "bg-white/5 text-mute" },
  holiday: { name: l("Holiday", "عطلة"), c: "bg-rose-400/15 text-rose-300" },
};
const KEY = "aq_zone";
const savedZone = (): Zone => {
  try {
    return ZONES.find((z) => z === localStorage.getItem(KEY)) ?? "sy";
  } catch {
    return "sy";
  }
};
const STALE_MS = 6 * 3600_000;

/** The time now, renewed every `every` ms. */
function useNow(every: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}

/** "3 h 20 min", "2 days 4 h", and under an hour just the minutes. */
function useSpan() {
  const { lang } = useI18n();
  return (ms: number) => {
    const min = Math.max(1, Math.ceil(ms / 60_000)), h = Math.floor(min / 60), d = Math.floor(h / 24);
    const ar = lang === "ar";
    const days = ar ? (d === 1 ? "يوم" : d === 2 ? "يومين" : `${d} أيام`) : `${d} day${d === 1 ? "" : "s"}`;
    const hm = (hh: number, mm: number) => [hh ? (ar ? `${hh} س` : `${hh} h`) : "", mm ? (ar ? `${mm} د` : `${mm} min`) : ""].filter(Boolean).join(ar ? " و " : " ");
    return d ? [days, h % 24 ? hm(h % 24, 0) : ""].filter(Boolean).join(ar ? " و " : " ") : hm(h, min % 60);
  };
}

function useClock(tz: string) {
  const { lang } = useI18n();
  return useMemo(() => {
    const locale = lang === "ar" ? "ar-u-nu-latn" : "en-GB";
    const time = new Intl.DateTimeFormat(locale, { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: true });
    const day = new Intl.DateTimeFormat(locale, { timeZone: tz, weekday: "long", day: "numeric", month: "long" });
    const weekday = new Intl.DateTimeFormat(locale, { timeZone: tz, weekday: "long" });
    return { time: (ms: number) => time.format(ms), day: (ms: number) => day.format(ms), weekday: (ms: number) => weekday.format(ms) };
  }, [tz, lang]);
}
type Clock = ReturnType<typeof useClock>;

function Countdown({ to }: { to: number }) {
  const left = Math.max(0, to - useNow(1000));
  const s = Math.floor(left / 1000), d = Math.floor(s / 86400);
  const { t } = useI18n();
  const two = (n: number) => String(n).padStart(2, "0");
  return (
    <span className="inline-flex items-baseline gap-2">
      {d > 0 && <span>{d} <span className="text-base font-semibold">{t(d === 1 ? l("day", "يوم") : l("days", d >= 3 && d <= 10 ? "أيام" : "يوم"))}</span></span>}
      <bdi dir="ltr" className="num">{two(Math.floor((s % 86400) / 3600))}:{two(Math.floor((s % 3600) / 60))}:{two(s % 60)}</bdi>
    </span>
  );
}

const Impact = ({ high }: { high: boolean }) => {
  const { t } = useI18n();
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${high ? "bg-rose-400/15 text-rose-300" : "bg-amber-400/15 text-amber-300"}`}>{t(high ? l("Very important", "مهم كتير") : l("Medium", "متوسط"))}</span>;
};

function News({ c, clock, now, tour }: { c: NewsCard; clock: Clock; now: number; tour?: boolean }) {
  const { t } = useI18n();
  const span = useSpan();
  const k = NEWS[c.kind];
  const past = c.t <= now;
  const waiting = past && c.figures.some((f) => (f.forecast || f.previous) && !f.actual) && now - c.t < 3600_000;
  return (
    <article data-tour={tour ? "cal-news" : undefined} className={`card p-4 sm:p-5 ${past ? "opacity-75" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-bold leading-snug">{t(k.name)}{c.who && <bdi dir="ltr" className="text-sm font-medium text-mute"> · {c.who}</bdi>}</h3>
          <p className="mt-1 text-sm text-[#c4d4ea]"><b className="text-white">{clock.time(c.t)}</b> · {past ? t(l("Out", "صدر")) : <>{t(l("in", "بعد"))} {span(c.t - now)}</>}</p>
        </div>
        <Impact high={c.high} />
      </div>
      {c.figures.length > 0 && (
        <table className="mt-3 w-full text-sm">
          <thead><tr className="text-xs text-mute"><th className="pb-1 text-start font-medium"><span className="sr-only">{t(l("Figure", "الرقم"))}</span></th><th className="pb-1 text-end font-medium">{t(l("Before", "السابق"))}</th><th className="pb-1 text-end font-medium">{t(l("Expected", "المتوقع"))}</th><th className="pb-1 text-end font-medium">{t(l("Actual", "الفعلي"))}</th></tr></thead>
          <tbody>
            {c.figures.map((f) => (
              <tr key={f.id} className="border-t border-ink-line/60">
                <th scope="row" className="py-2 pe-2 text-start font-medium text-[#c4d4ea]">{f.label ? t(f.label) : <bdi>{f.name}</bdi>} {f.span && <span className="text-xs font-normal text-mute">{t(f.span)}</span>}</th>
                {[f.previous, f.forecast].map((v, i) => <td key={i} className="num py-2 ps-2 text-end"><bdi dir="ltr">{v || "–"}</bdi></td>)}
                <td className="num py-2 ps-2 text-end font-bold text-aq-light"><bdi dir="ltr">{f.actual || "–"}</bdi></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {waiting && <p className="mt-2 text-xs text-amber-300">{t(l("The result reaches us within about five minutes.", "النتيجة بتوصلنا خلال حوالي خمس دقايق."))}</p>}
      <p className="mt-3 text-sm leading-relaxed text-mute">{t(k.why)}</p>
      <p className="mt-2 flex flex-wrap gap-1.5 text-xs"><span className="py-0.5 text-mute">{t(l("May move:", "ممكن يحرّك:"))}</span>{k.markets.map((m) => <span key={m} className="chip">{t(marketName(m))}</span>)}</p>
    </article>
  );
}

type Tab = "today" | "tomorrow" | "week";
const TABS: [Tab, L][] = [["today", l("Today", "اليوم")], ["tomorrow", l("Tomorrow", "بكرا")], ["week", l("This week", "هالأسبوع")]];

function UsNews({ tz, clock, now, data, failed }: { tz: string; clock: Clock; now: number; data: Api | null; failed: boolean }) {
  const { t } = useI18n();
  const [picked, setTab] = useState<Tab | null>(null);
  const cards = useMemo(() => newsCards(data?.events ?? []), [data]);
  const within = (tab: Tab) => {
    const r = tab === "week" ? zoneWeek(tz, now) : zoneDay(tz, now, tab === "today" ? 0 : 1);
    return cards.filter((c) => c.t >= r.from && c.t < r.to);
  };
  // open where there is something to read
  const tab = picked ?? TABS.map(([id]) => id).find((id) => within(id).some((c) => c.high || c.kind !== "speech")) ?? "week";
  const list = within(tab);
  const main = list.filter((c) => c.high || c.kind !== "speech");
  const small = list.filter((c) => !main.includes(c));
  const days = [...new Set(main.map((c) => clock.day(c.t)))];
  return (
    <section className="wrap scroll-mt-24" id="news">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 text-2xl font-extrabold"><Newspaper size={22} className="text-aq-light" aria-hidden /> {t(l("US news", "الأخبار الأمريكية"))}</h2>
        <div role="group" aria-label={t(l("Show", "عرض"))} className="flex gap-1.5" data-tour="cal-days">
          {TABS.map(([id, name]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`min-h-[40px] rounded-xl border px-4 text-sm font-bold ${tab === id ? "border-aq bg-aq/15" : "border-ink-line text-mute hover:text-white"}`}>{t(name)}</button>)}
        </div>
      </div>
      {!data ? (failed ? <p className="text-sm text-mute">{t(LOAD_FAILED)}</p> : <Loading />) : (
        <>
          {!data.events.length || (data.at && now - data.at > STALE_MS) ? <p className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3.5 text-sm text-amber-200">{t(data.events.length ? l("The calendar hasn't been updated for a few hours. Times may have changed.", "التقويم ما تحدّث من كم ساعة. ممكن تكون المواعيد تغيّرت.") : l("The calendar isn't available right now. It comes back by itself.", "التقويم مو متوفر هلق. بيرجع لحاله."))}</p> : null}
          {!main.length && data.events.length > 0 && <p className="card py-10 text-center text-sm text-mute">{t(l("No important US news here.", "ما في أخبار أمريكية مهمة بهالوقت."))}</p>}
          <div className="space-y-6">
            {days.map((d, i) => (
              <div key={d}>
                <h3 className="mb-2.5 text-sm font-bold text-aq-light">{d}</h3>
                <div className="grid items-start gap-3 md:grid-cols-2">{main.filter((c) => clock.day(c.t) === d).map((c, j) => <News key={c.key} c={c} clock={clock} now={now} tour={!i && !j} />)}</div>
              </div>
            ))}
          </div>
          {small.length > 0 && (
            <details className="mt-4 rounded-[14px] border border-ink-line">
              <summary className="flex min-h-[48px] cursor-pointer items-center px-4 text-sm font-semibold text-[#c4d4ea]">{t(l(`Less important: speeches by Fed members (${small.length})`, `أقل أهمية: تصريحات أعضاء الفيدرالي (${small.length})`))}</summary>
              <ul className="divide-y divide-ink-line border-t border-ink-line px-4 text-sm">
                {small.map((c) => <li key={c.key} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3"><bdi dir="ltr">{c.who}</bdi><span className="text-mute">{clock.weekday(c.t)} · {clock.time(c.t)}</span></li>)}
              </ul>
            </details>
          )}
          <p className="mt-3 text-xs leading-relaxed text-mute">{t(l("From MetaTrader's economic calendar, updated by itself. News can move a price either way, and the spread often widens for a few minutes.", "من التقويم الاقتصادي لـ MetaTrader، وبيتحدّث لحاله. الخبر ممكن يحرّك السعر لأي جهة، والسبريد غالباً بيوسع لكم دقيقة."))}</p>
        </>
      )}
    </section>
  );
}

function Exchanges({ clock, now }: { clock: Clock; now: number }) {
  const { t } = useI18n();
  const span = useSpan();
  const list = EXCHANGES.map((x) => ({ x, s: exchangeState(x, now) }));
  return (
    <section className="wrap mt-14 scroll-mt-24" id="exchanges">
      <h2 className="mb-4 flex items-center gap-2.5 text-2xl font-extrabold"><Globe2 size={22} className="text-aq-light" aria-hidden /> {t(l("World exchanges", "البورصات العالمية"))}</h2>
      <ul data-tour="cal-exchanges" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map(({ x, s }) => {
          const other = s.day.from > now && clock.day(s.day.from) !== clock.day(now);
          return (
            <li key={x.id} className={`card p-4 ${s.state === "open" ? "border-emerald-400/40" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <div><h3 className="font-bold leading-snug">{t(EXCHANGE[x.id].name)}</h3><p className="text-xs text-mute">{t(EXCHANGE[x.id].place)}</p></div>
                <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${STATE[s.state].c}`}>{t(STATE[s.state].name)}</span>
              </div>
              <p className="mt-3 text-sm"><b>{clock.time(s.day.from)}</b> <span className="text-mute">{t(l("to", "لـ"))}</span> <b>{clock.time(s.day.to)}</b> {other && <span className="text-mute">· {clock.weekday(s.day.from)}</span>}</p>
              <p className="mt-1 text-sm text-mute">{s.state === "open" ? (s.next < s.day.to ? t(l("Lunch break in", "الاستراحة بعد")) : t(l("Closes in", "بيسكّر بعد"))) : s.state === "break" ? t(l("Opens again in", "بيرجع يفتح بعد")) : t(l("Opens in", "بيفتح بعد"))} <b className="text-white">{span(s.next - now)}</b></p>
              {s.day.early && <p className="mt-1.5 text-xs text-amber-300">{t(l("Closes early that day", "بيسكّر بكير بهاليوم"))}</p>}
              {!s.known && <p className="mt-1.5 text-xs text-amber-300">{t(l("This year's holidays aren't added yet", "عطل هالسنة لسا ما انضافت"))}</p>}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-mute">{t(l("Worked out from each country's own clock, its holidays and its short days. Tokyo and Hong Kong stop for lunch. A sudden closure by an exchange may not show here.", "محسوبة من ساعة كل بلد وعطله والأيام القصيرة عنده. طوكيو وهونغ كونغ بيوقفوا استراحة غدا. إذا بورصة سكّرت فجأة ممكن ما يبيّن هون."))}</p>
    </section>
  );
}

function Forex({ tz, clock, now }: { tz: string; clock: Clock; now: number }) {
  const { t } = useI18n();
  const span = useSpan();
  const week = forexWeek(now);
  const closed = now < week.from;
  // on a weekend, the Monday that is coming
  const today = zoneDay(tz, now);
  const day = sessionsIn(today).length > 1 ? today : zoneDay(tz, week.from);
  const list = sessionsIn(day);
  const shared = overlaps(list).filter((o) => o.to - o.from >= 3600_000);
  // the picture stops at midnight; the written hours go on to the real end
  const whole = sessionsIn({ from: day.from - 864e5, to: day.to + 864e5 });
  const starts = <T extends { from: number }>(x: T[]) => x.filter((s) => s.from >= day.from && s.from < day.to);
  const together = starts(overlaps(whole)).filter((o) => o.to - o.from >= 3600_000);
  const at = (ms: number) => ((ms - day.from) / (day.to - day.from)) * 100;
  const inDay = now >= day.from && now < day.to;
  const running = [...new Set(list.filter((s) => now >= s.from && now < s.to).map((s) => s.id))];
  const names = (ids: readonly string[]) => ids.map((id) => t(SESSION[id].name)).join(" + ");
  const order = ["sydney", "tokyo", "london", "newyork"];
  const ticks = [0, 6, 12, 18, 24];
  return (
    <section className="wrap mt-14 scroll-mt-24" id="forex">
      <h2 className="mb-1 flex items-center gap-2.5 text-2xl font-extrabold"><Sun size={22} className="text-aq-light" aria-hidden /> {t(l("Forex sessions", "جلسات الفوركس"))}</h2>
      <p className="mb-4 text-sm text-mute">{t(l("Currencies trade day and night from Monday to Friday. This is separate from the exchanges above.", "العملات بتشتغل ليل نهار من الاثنين للجمعة. وهي غير دوام البورصات اللي فوق."))}</p>
      <div className="card p-4 sm:p-6" data-tour="cal-forex">
        <p className="mb-4 text-sm font-semibold">{closed ? <>{t(l("Closed now. Opens in", "مسكّر هلق. بيفتح بعد"))} <b className="text-aq-light">{span(week.from - now)}</b> <span className="font-normal text-mute">({clock.weekday(week.from)} {clock.time(week.from)})</span></> : running.length ? <>{t(l("Running now:", "شغّال هلق:"))} <b className="text-emerald-300">{names(running)}</b></> : t(l("Between two sessions now.", "هلق بين جلستين."))}{!inDay && <span className="font-normal text-mute"> · {t(l("below:", "تحت:"))} {clock.day(day.from + 3600_000)}</span>}</p>
        <div dir="ltr" className="flex gap-3">
          <ul className="w-16 shrink-0 space-y-2 text-xs font-semibold sm:w-20 sm:text-sm">{order.map((id) => <li key={id} className="flex h-8 items-center">{t(SESSION[id].name)}</li>)}</ul>
          <div className="relative min-w-0 flex-1">
            {shared.map((o) => <span key={o.from} className="absolute bottom-6 top-0 rounded bg-white/[0.07]" style={{ left: `${at(o.from)}%`, width: `${at(o.to) - at(o.from)}%` }} aria-hidden />)}
            <ul className="relative space-y-2">
              {order.map((id) => (
                <li key={id} className="relative h-8 rounded-lg bg-white/[0.04]">
                  {list.filter((s) => s.id === id).map((s) => <span key={s.from} title={`${clock.time(s.from)} – ${clock.time(s.to)}`} className={`absolute inset-y-1 rounded-md ${SESSION[id].c} ${running.includes(s.id) && now >= s.from && now < s.to ? "" : "opacity-60"}`} style={{ left: `${at(s.from)}%`, width: `${at(s.to) - at(s.from)}%` }} />)}
                </li>
              ))}
            </ul>
            {inDay && <span className="absolute -inset-y-1.5 w-0.5 bg-white" style={{ left: `${at(now)}%` }} aria-hidden />}
            <div className="relative mt-2 h-4 text-[11px] text-mute">{ticks.map((h) => <span key={h} className={`num absolute ${h === 0 ? "" : h === 24 ? "-translate-x-full" : "-translate-x-1/2"}`} style={{ left: `${(h / 24) * 100}%` }}>{String(h).padStart(2, "0")}:00</span>)}</div>
          </div>
        </div>
        <ul className="mt-4 grid gap-x-6 gap-y-1.5 border-t border-ink-line pt-4 text-sm sm:grid-cols-2">
          {order.map((id) => {
            const s = starts(whole).find((x) => x.id === id);
            return s && <li key={id} className="flex justify-between gap-3"><span className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${SESSION[id].c}`} aria-hidden />{t(SESSION[id].name)}</span><span className="text-[#c4d4ea]">{clock.time(s.from)} {t(l("to", "لـ"))} {clock.time(s.to)}</span></li>;
          })}
        </ul>
        {together.length > 0 && (
          <div className="mt-4 border-t border-ink-line pt-4 text-sm">
            <p className="font-semibold">{t(l("Two sessions together (usually more movement)", "جلستين سوا (عادةً الحركة أكتر)"))}</p>
            <ul className="mt-1.5 space-y-1 text-[#c4d4ea]">{together.map((o) => <li key={o.from} className="flex flex-wrap justify-between gap-x-3"><span>{names(o.ids)}</span><span>{clock.time(o.from)} {t(l("to", "لـ"))} {clock.time(o.to)}</span></li>)}</ul>
          </div>
        )}
      </div>
      <p className="mt-3 text-xs text-mute">{t(l("Session hours are the usual working day of each centre, not an official rule.", "أوقات الجلسات هي دوام كل مركز المتعارف عليه، مو قاعدة رسمية."))}</p>
    </section>
  );
}

type Api = { at: number | null; events: UsEvent[] };

export default function CalendarPage() {
  const { t } = useI18n();
  const [zone, setZoneRaw] = useState(savedZone);
  const setZone = (z: Zone) => {
    setZoneRaw(z);
    try {
      localStorage.setItem(KEY, z);
    } catch {
      /* not saved, still works */
    }
  };
  const tz = zoneTz(zone);
  const clock = useClock(tz);
  const span = useSpan();
  const now = useNow(15_000);
  const { data, failed } = useApi<Api>("/api/calendar/us", 60_000);
  const next = useMemo(() => newsCards(data?.events ?? []).find((c) => c.t > now && (c.high || c.kind !== "speech")), [data, now]);
  const states = EXCHANGES.map((x) => ({ x, s: exchangeState(x, now) }));
  const open = states.filter(({ s }) => s.state === "open");
  const soonest = states.filter(({ s }) => s.state !== "open").sort((a, b) => a.s.next - b.s.next)[0];
  const box = "card flex flex-col p-4 sm:p-5";
  return (
    <>
      <PageHero title={l("Economic calendar and market hours", "التقويم الاقتصادي وساعات الأسواق")} lead={l("What news is coming, when, and which market is open now.", "شو الأخبار الجاية، إيمتى، وأي سوق مفتوح هلق.")}>
        <div role="group" aria-label={t(l("Show times in", "اعرض الوقت بتوقيت"))} data-tour="cal-zone" className="relative flex w-fit rounded-xl border border-ink-line bg-ink-2 p-1 text-sm">
          <GlideThumb on={zone} className="rounded-lg bg-aq" />
          {ZONES.map((z) => <button key={z} type="button" aria-pressed={zone === z} onClick={() => setZone(z)} className={`relative min-h-[40px] rounded-lg px-4 font-bold transition-colors ${zone === z ? "text-white" : "text-mute hover:text-white"}`}>{t(ZONE_NAME[z])}</button>)}
        </div>
        <p className="flex items-center gap-2 text-sm text-mute"><Clock size={16} aria-hidden /> <b className="text-white">{clock.time(now)}</b> {t(ZONE_TIME[zone])} · {clock.day(now)}</p>
      </PageHero>

      <section className="wrap mb-12 grid gap-3 md:grid-cols-[1.3fr_1fr]" data-tour="cal-now">
        <div className={`${box} border-aq/50 bg-aq/10`}>
          <p className="text-sm text-[#c4d4ea]">{t(l("Next important US news", "أهم خبر أمريكي جاي"))}</p>
          {next ? (
            <>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xl font-extrabold">{t(NEWS[next.kind].name)} <Impact high={next.high} /></p>
              <p className="mt-2 text-3xl font-extrabold text-aq-light" aria-label={span(next.t - now)}><Countdown to={next.t} /></p>
              <p className="mt-1 text-sm text-mute">{clock.day(next.t)} · {clock.time(next.t)}</p>
            </>
          ) : (
            <p className="mt-2 text-sm text-mute">{data ? t(l("Nothing important in the coming days.", "ما في شي مهم بالأيام الجاية.")) : failed ? t(LOAD_FAILED) : "…"}</p>
          )}
        </div>
        <div className={box}>
          <p className="text-sm text-[#c4d4ea]">{t(l("Open right now", "مفتوح هلق"))}</p>
          {open.length ? <p className="mt-1 text-xl font-extrabold leading-relaxed text-emerald-300">{open.map(({ x }) => t(EXCHANGE[x.id].name)).join(t(l(", ", "، ")))}</p> : <p className="mt-1 text-xl font-extrabold">{t(l("No exchange is open", "ولا بورصة مفتوحة"))}</p>}
          {soonest && <p className="mt-auto pt-2 text-sm text-mute">{t(l("Next to open:", "أول وحدة بتفتح:"))} <b className="text-white">{t(EXCHANGE[soonest.x.id].name)}</b> {t(l("in", "بعد"))} {span(soonest.s.next - now)}</p>}
        </div>
      </section>

      <UsNews tz={tz} clock={clock} now={now} data={data} failed={failed} />
      <Exchanges clock={clock} now={now} />
      <Forex tz={tz} clock={clock} now={now} />
    </>
  );
}
