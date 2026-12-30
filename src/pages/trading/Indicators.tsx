import { ChevronDown, ExternalLink, FlaskConical, Info, Sparkles, Trophy } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { MarketIcon } from "../../components/MarketIcon";
import { Fav } from "../../components/Fav";
import { IndicatorIcon } from "../../components/IndicatorIcon";
import { SectionHead } from "../../components/ui";
import { useConfig } from "../../lib/config";
import {
  INDICATORS,
  INSTRUMENTS,
  MIN_TRADES,
  PERIOD_LABEL,
  PERIODS,
  studyNote,
  TF_LABEL,
  FAST_PERIODS,
  isFast,
  LAB_TFS,
  type IndicatorId,
  type Period,
  type LabTf,
} from "../../content/indicators";
import { l, useI18n, type Lang } from "../../lib/i18n";
import { setStyle, STYLE_LAB_TFS, styleOf, useStyle } from "../../lib/style";
import { SignalAlert } from "./bits";
import { Optimizer } from "./Optimizer";
import { StyleSwitch } from "./StylePicker";

// Results of the daily indicator study (server/indicators.mjs).

/** [trades, wins, net %, profit factor or null, max drawdown %, best %, worst %] */
type Stat = [number, number, number, number | null, number, number, number];
type Setting = { p: number[]; now: { side: 1 | -1; t0: number; p0: number; r: number } | null; w: Partial<Record<Period, Stat>> };
type TfSummary = { from: number; to: number; bars: number; last: number; hold: Partial<Record<Period, number | null>>; ind: Record<IndicatorId, Setting[]> };
type Study = { symbol: string; updatedAt: string; tf: Partial<Record<LabTf, TfSummary>> };
type Trade = [number, number, 1 | -1, number, number, number];

const pct = (v: number, digits = 2) => `${v > 0 ? "+" : ""}${v.toFixed(digits)}%`;
const tone = (v: number) => (v > 0 ? "text-emerald-300" : v < 0 ? "text-rose-300" : "text-white");
/** "11 Dec, 04:00" in English; numbers only in Arabic ("11/12 04:00"), so the date reads the same inside numbers. */
const fmtDate = (ms: number, lang: Lang, withTime: boolean) => {
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, "0");
  const time = `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
  if (lang === "ar") return `${d.getUTCDate()}/${d.getUTCMonth() + 1}${withTime ? ` ${time}` : `/${String(d.getUTCFullYear()).slice(2)}`}`;
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
  return withTime ? `${day}, ${time}` : `${day} ${String(d.getUTCFullYear()).slice(2)}`;
};
const fmtPx = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: v < 10 ? 5 : v < 1000 ? 3 : 2 });

/** The setting with the best net result among those with enough trades; `few` when none has enough. */
function bestOf(list: Setting[], period: Period) {
  const withData = list.map((s, k) => ({ s, k, st: s.w[period] })).filter((x): x is { s: Setting; k: number; st: Stat } => !!x.st && x.st[0] > 0);
  if (!withData.length) return null;
  const enough = withData.filter((x) => x.st[0] >= MIN_TRADES[period]);
  const pool = enough.length ? enough : withData;
  const top = pool.reduce((a, b) => (b.st[2] > a.st[2] || (b.st[2] === a.st[2] && b.st[1] / b.st[0] > a.st[1] / a.st[0]) ? b : a));
  return { ...top, few: !enough.length };
}

/** In how many of the test periods this setting made money. */
function consistency(s: Setting) {
  const ws = PERIODS.map((p) => s.w[p]).filter((x): x is Stat => !!x && x[0] > 0);
  return { ok: ws.filter((x) => x[2] > 0).length, of: ws.length };
}

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; text: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap rounded-xl border border-ink-line bg-ink-2 p-1 sm:inline-flex sm:flex-nowrap">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={`min-h-[40px] whitespace-nowrap rounded-lg px-2.5 text-sm font-semibold transition-colors sm:px-3 ${value === o.id ? "bg-aq/20 text-white" : "text-mute hover:text-white"}`}
        >
          {o.text}
        </button>
      ))}
    </div>
  );
}

function WinBar({ wins, n }: { wins: number; n: number }) {
  const w = n ? (wins / n) * 100 : 0;
  return (
    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-rose-400/40" aria-hidden>
      <div className="h-full bg-emerald-400" style={{ width: `${w}%` }} />
    </div>
  );
}

function SignalNow({ now, lang, withTime }: { now: Setting["now"]; lang: Lang; withTime: boolean }) {
  const { t } = useI18n();
  if (!now) return <span className="text-xs text-mute">{t(l("No signal yet", "ما في إشارة لهلق"))}</span>;
  const buy = now.side === 1;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-xs">
      <span className="text-mute">{t(l("Signal now:", "الإشارة الحالية:"))}</span>
      <span className={`rounded-md px-1.5 py-0.5 font-bold ${buy ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"}`}>
        {buy ? t(l("BUY", "شراء")) : t(l("SELL", "بيع"))}
      </span>
      <span className="text-mute">
        {t(l("since", "من"))} <bdi dir="ltr">{fmtDate(now.t0, lang, withTime)} @ {fmtPx(now.p0)}</bdi> ·{" "}
        <bdi dir="ltr" className={tone(now.r)}>
          {pct(now.r)}
        </bdi>
      </span>
    </span>
  );
}

function Trades({ symbol, tf, ind, k }: { symbol: string; tf: LabTf; ind: IndicatorId; k: number }) {
  const { t, lang } = useI18n();
  const [rows, setRows] = useState<Trade[] | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    setRows(null);
    setErr(false);
    const ac = new AbortController();
    fetch(`/api/indicators/${symbol}/trades?tf=${tf}&ind=${ind}&k=${k}`, { signal: ac.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: { trades: Trade[] }) => setRows(j.trades.slice().reverse()))
      .catch(() => !ac.signal.aborted && setErr(true));
    return () => ac.abort();
  }, [symbol, tf, ind, k]);
  if (err) return <p className="p-4 text-sm text-mute">{t(l("Couldn't load the trades. Try again in a moment.", "ما قدرنا نحمّل الصفقات. جرّب كمان شوي."))}</p>;
  if (!rows) return <div className="m-4 h-32 animate-pulse rounded-xl bg-white/5" />;
  if (!rows.length) return <p className="p-4 text-sm text-mute">{t(l("No closed trades yet.", "ما في صفقات مسكّرة لهلق."))}</p>;
  const time = tf !== "D1";
  return (
    <div className="max-h-80 overflow-auto" dir="ltr">
      <table className="w-full whitespace-nowrap text-xs">
        <thead className="sticky top-0 bg-ink-2 text-mute">
          <tr>
            <th className="px-3 py-2 text-start font-medium">{t(l("Side", "النوع"))}</th>
            <th className="px-3 py-2 text-end font-medium">{t(l("Result", "النتيجة"))}</th>
            <th className="px-3 py-2 text-start font-medium">{t(l("Opened", "الدخول"))}</th>
            <th className="px-3 py-2 text-start font-medium">{t(l("Closed", "الخروج"))}</th>
            <th className="hidden px-3 py-2 text-end font-medium sm:table-cell">{t(l("Entry", "سعر الدخول"))}</th>
            <th className="hidden px-3 py-2 text-end font-medium sm:table-cell">{t(l("Exit", "سعر الخروج"))}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-t border-ink-line/60">
              <td className={`px-3 py-2 font-bold ${r[2] === 1 ? "text-emerald-300" : "text-rose-300"}`}>{r[2] === 1 ? t(l("Buy", "شراء")) : t(l("Sell", "بيع"))}</td>
              <td className={`num px-3 py-2 text-end font-bold ${tone(r[5])}`}>{pct(r[5])}</td>
              <td className="px-3 py-2 text-[#c4d4ea]">{fmtDate(r[0], lang, time)}</td>
              <td className="px-3 py-2 text-[#c4d4ea]">{fmtDate(r[1], lang, time)}</td>
              <td className="num hidden px-3 py-2 text-end text-[#c4d4ea] sm:table-cell">{fmtPx(r[3])}</td>
              <td className="num hidden px-3 py-2 text-end text-[#c4d4ea] sm:table-cell">{fmtPx(r[4])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Every setting of one indicator, like a sheet: the best is marked, picking a row shows its trades. */
function SettingsTable({ symbol, tf, period, ind, list, bestK }: { symbol: string; tf: LabTf; period: Period; ind: (typeof INDICATORS)[number]; list: Setting[]; bestK: number | null }) {
  const { t } = useI18n();
  const [k, setK] = useState<number>(bestK ?? 0);
  useEffect(() => setK(bestK ?? 0), [bestK]);
  return (
    <div className="border-t border-ink-line">
      <p className="flex items-start gap-2 px-4 pt-4 text-sm text-[#c4d4ea] sm:px-5">
        <Info size={15} className="mt-0.5 shrink-0 text-aq-light" /> {t(ind.rule)}
      </p>
      <div className="overflow-x-auto p-2 sm:p-3" dir="ltr">
        <table className="w-full whitespace-nowrap text-sm">
          <thead>
            <tr className="text-xs text-mute">
              <th className="px-3 py-2 text-start font-medium">{t(l("Setting", "الإعداد"))}</th>
              <th className="px-3 py-2 text-end font-medium">{t(l("Net result", "صافي النتيجة"))}</th>
              <th className="px-3 py-2 text-end font-medium">{t(l("Trades", "صفقات"))}</th>
              <th className="px-3 py-2 text-end font-medium">{t(l("Won / Lost", "ربح / خسارة"))}</th>
              <th className="px-3 py-2 text-end font-medium">{t(l("Win rate", "نسبة النجاح"))}</th>
              <th className="hidden px-3 py-2 text-end font-medium md:table-cell">{t(l("Profit factor", "معامل الربح"))}</th>
              <th className="hidden px-3 py-2 text-end font-medium md:table-cell">{t(l("Max drawdown", "أقصى تراجع"))}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((s, i) => {
              const st = s.w[period];
              const on = i === k;
              return (
                <tr
                  key={i}
                  onClick={() => setK(i)}
                  className={`cursor-pointer border-t border-ink-line/60 transition-colors ${on ? "bg-aq/10" : "hover:bg-white/[0.03]"}`}
                >
                  <td className="px-3 py-2.5">
                    <button type="button" aria-pressed={on} className="inline-flex items-center gap-1.5 text-start font-semibold text-white" onClick={(e) => (e.stopPropagation(), setK(i))}>
                      {ind.label(s.p)}
                      {i === bestK && <Trophy size={13} className="text-amber-300" aria-label={t(l("Best", "الأفضل"))} />}
                    </button>
                  </td>
                  {st && st[0] > 0 ? (
                    <>
                      <td className={`num px-3 py-2.5 text-end font-bold ${tone(st[2])}`}>{pct(st[2])}</td>
                      <td className="num px-3 py-2.5 text-end">{st[0]}</td>
                      <td className="num px-3 py-2.5 text-end">
                        <span className="text-emerald-300">{st[1]}</span> / <span className="text-rose-300">{st[0] - st[1]}</span>
                      </td>
                      <td className="num px-3 py-2.5 text-end">{Math.round((st[1] / st[0]) * 100)}%</td>
                      <td className="num hidden px-3 py-2.5 text-end md:table-cell">{st[3] == null ? "∞" : st[3].toFixed(2)}</td>
                      <td className="num hidden px-3 py-2.5 text-end text-rose-300/90 md:table-cell">{st[4] ? `-${st[4].toFixed(2)}%` : "0%"}</td>
                    </>
                  ) : (
                    <td colSpan={6} className="px-3 py-2.5 text-end text-xs text-mute">
                      {t(l("No trades in this period", "ما في صفقات بهالفترة"))}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mx-2 mb-3 rounded-xl border border-ink-line bg-ink/40 sm:mx-3">
        <p className="border-b border-ink-line px-3 py-2 text-xs font-semibold text-[#c4d4ea]">
          {t(l("Latest trades of", "آخر صفقات"))} <span dir="ltr">{ind.label(list[k].p)}</span>
        </p>
        <Trades symbol={symbol} tf={tf} ind={ind.id} k={k} />
      </div>
    </div>
  );
}

/** Indicators the team adds from the admin (its own, or from Orbex). */
function Catalog() {
  const { t } = useI18n();
  const { indicators } = useConfig();
  if (!indicators.length) return null;
  const pick = (en: string, ar: string) => t(l(en || ar, ar || en));
  return (
    <div id="catalog" className="scroll-mt-24 pt-12">
      <SectionHead title={l("More indicators to install", "مؤشرات تانية لتركّبها")} lead={l("Picked by our team for MetaTrader and TradingView.", "اختارها فريقنا لـ MetaTrader و TradingView.")} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {indicators.map((i) => (
          <article key={i.id} className="card card-hover flex flex-col overflow-hidden p-0">
            {i.image_url && <img src={i.image_url} alt="" loading="lazy" className="h-40 w-full object-cover" />}
            <div className="flex flex-1 flex-col p-5">
              <div className="flex items-start gap-2">
                <h3 className="min-w-0 flex-1 text-lg font-bold">{pick(i.name_en, i.name_ar)}</h3>
                <Fav kind="indicator" id={`c${i.id}`} name={pick(i.name_en, i.name_ar)} className="-me-2 -mt-1.5" />
              </div>
              <p className="mt-1 text-xs text-mute">{[i.platform, i.source, i.market].filter(Boolean).join(" · ")}</p>
              <p className="mt-3 text-sm leading-relaxed text-mute">{pick(i.desc_en, i.desc_ar)}</p>
              {i.link_url && <a href={i.link_url} target="_blank" rel="noopener noreferrer" className="btn-ghost mt-auto w-fit translate-y-1 px-4 text-xs"><ExternalLink size={15} /> {t(l("Open the indicator", "افتح المؤشر"))}</a>}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function IndicatorCard({ rank, symbol, tf, period, ind, list }: { rank: number; symbol: string; tf: LabTf; period: Period; ind: (typeof INDICATORS)[number]; list: Setting[] }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState<"" | "find" | "all">("");
  const best = bestOf(list, period);
  const st = best?.st;
  const cons = best ? consistency(best.s) : null;
  return (
    <article id={`ind-${ind.id}`} data-tour={rank === 1 ? "ind-top" : undefined} className={`card scroll-mt-24 overflow-hidden p-0 ${rank === 1 && st && st[2] > 0 ? "border-aq/50" : ""}`}>
      <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)_auto] lg:items-center">
        <div className="min-w-0">
          <div className="mb-2 flex items-center gap-3">
            <IndicatorIcon id={ind.id} />
            <span className="num text-xs font-bold text-mute">#{rank}</span>
            <h2 className="truncate text-lg font-bold">{t(ind.name)}</h2>
            <span className="ms-auto flex lg:ms-0">
              {best && !isFast(tf) && <SignalAlert symbol={symbol} tf={tf} ind={ind.id} k={best.k} label={ind.label(best.s.p)} />}
              <Fav kind="indicator" id={ind.id} name={t(ind.name)} />
            </span>
          </div>
          {best ? (
            <p className="text-sm text-[#c4d4ea]">
              {t(l("Best setting:", "أفضل إعداد:"))}{" "}
              <b className="rounded-md border border-aq/40 bg-aq/10 px-1.5 py-0.5 text-white" dir="ltr">
                {ind.label(best.s.p)}
              </b>
            </p>
          ) : (
            <p className="text-sm text-mute">{t(l("No trades in this period", "ما في صفقات بهالفترة"))}</p>
          )}
          {/* the study runs once a day: on a fast chart its last signal is long over */}
          {best && !isFast(tf) && (
            <div className="mt-2">
              <SignalNow now={best.s.now} lang={lang} withTime={tf !== "D1"} />
            </div>
          )}
        </div>

        {st ? (
          <div className="grid grid-cols-3 gap-3 text-center sm:grid-cols-5" dir="ltr">
            <dl className="contents">
            <div className="col-span-3 sm:col-span-1">
              <dt className="text-xs text-mute">{t(l("Net result", "صافي النتيجة"))}</dt>
              <dd className={`num text-xl font-extrabold ${tone(st[2])}`}>{pct(st[2])}</dd>
            </div>
            <div>
              <dt className="text-xs text-mute">{t(l("Trades", "صفقات"))}</dt>
              <dd className="num font-bold">{st[0]}</dd>
            </div>
            <div>
              <dt className="text-xs text-mute">{t(l("Won / Lost", "ربح / خسارة"))}</dt>
              <dd className="num font-bold">
                <span className="text-emerald-300">{st[1]}</span> / <span className="text-rose-300">{st[0] - st[1]}</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-mute">{t(l("Win rate", "نسبة النجاح"))}</dt>
              <dd className="num font-bold">{Math.round((st[1] / st[0]) * 100)}%</dd>
            </div>
            <div className="hidden sm:block">
              <dt className="text-xs text-mute">{t(l("Max drawdown", "أقصى تراجع"))}</dt>
              <dd className="num font-bold text-rose-300/90">{st[4] ? `-${st[4].toFixed(2)}%` : "0%"}</dd>
            </div>
            </dl>
            <div className="col-span-3 sm:col-span-5">
              <WinBar wins={st[1]} n={st[0]} />
              <p className="mt-1.5 text-xs text-mute" dir={lang === "ar" ? "rtl" : "ltr"}>
                {best!.few
                  ? t(l(`Fewer than ${MIN_TRADES[period]} trades in this period: too few to trust.`, `أقل من ${MIN_TRADES[period]} صفقات بهالفترة: قليلة لنعتمد عليها.`))
                  : st[2] <= 0
                    ? t(l("No setting of this indicator made money in this period.", "ولا إعداد من هالمؤشر ربح بهالفترة."))
                    : cons && t(l(`Profitable in ${cons.ok} of ${cons.of} test periods.`, `رابح بـ ${cons.ok} من أصل ${cons.of} فترات اختبار.`))}
              </p>
            </div>
          </div>
        ) : (
          <div />
        )}

        <div className="flex flex-wrap gap-2 lg:flex-col">
          <button type="button" data-tour={rank === 1 ? "ind-find" : undefined} onClick={() => setOpen(open === "find" ? "" : "find")} aria-expanded={open === "find"} className="btn-primary h-10 min-h-10 flex-1 justify-center whitespace-nowrap px-3 text-xs">
            <Sparkles size={15} /> {t(l("Best numbers", "أحسن أرقام"))}
          </button>
          <button type="button" onClick={() => setOpen(open === "all" ? "" : "all")} aria-expanded={open === "all"} className="btn-ghost h-10 min-h-10 flex-1 justify-center whitespace-nowrap px-3 text-xs">
            {t(l("All settings & trades", "كل الإعدادات والصفقات"))}
            <ChevronDown size={15} className={`transition ${open === "all" ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>
      {open === "find" && <Optimizer symbol={symbol} tf={tf} ind={ind.id} />}
      {open === "all" && <SettingsTable symbol={symbol} tf={tf} period={period} ind={ind} list={list} bestK={best?.k ?? null} />}
    </article>
  );
}

export function IndicatorLab() {
  const { t, lang } = useI18n();
  const [params, setParams] = useSearchParams();
  const symbol = INSTRUMENTS.some((i) => i.id === params.get("s")) ? params.get("s")! : "XAUUSD";
  const style = useStyle();
  const tfs = STYLE_LAB_TFS[style];
  const asked = LAB_TFS.find((x) => x === params.get("tf"));
  const tf: LabTf = asked && tfs.includes(asked) ? asked : style === "day" ? "H1" : "D1";
  // a link to one chart (from an alert or a favourite) opens on the style that chart belongs to
  useEffect(() => {
    if (asked) setStyle(styleOf(asked));
  }, [asked]);
  const periods = isFast(tf) ? FAST_PERIODS : PERIODS;
  const period = (periods as readonly string[]).includes(params.get("p") || "") ? (params.get("p") as Period) : style === "day" ? "1M" : "1Y"; // a month of daily bars is a handful of trades
  const set = (k: string, v: string) =>
    setParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        n.set(k, v);
        return n;
      },
      { replace: true, preventScrollReset: true },
    );

  const [data, setData] = useState<Study | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "notready" | "error">("loading");
  useEffect(() => {
    setState("loading");
    const ac = new AbortController();
    fetch(`/api/indicators/${symbol}`, { signal: ac.signal })
      .then(async (r) => {
        if (r.status === 503) return setState("notready");
        if (!r.ok) throw new Error();
        setData(await r.json());
        setState("ok");
      })
      .catch(() => !ac.signal.aborted && setState("error"));
    return () => ac.abort();
  }, [symbol]);

  const sum = state === "ok" && data?.symbol === symbol ? data.tf[tf] : undefined;
  const ranked = useMemo(() => {
    if (!sum) return [];
    return INDICATORS.map((ind) => ({ ind, list: sum.ind[ind.id] ?? [], best: bestOf(sum.ind[ind.id] ?? [], period) })).sort((a, b) => {
      // trustworthy results first, then by net result
      const score = (x: typeof a) => (x.best ? (x.best.few ? -1e6 : 0) + x.best.st[2] : -2e6);
      return score(b) - score(a);
    });
  }, [sum, period]);
  const profitable = ranked.filter((r) => r.best && !r.best.few && r.best.st[2] > 0).length;
  const hold = sum?.hold[period];
  const inst = INSTRUMENTS.find((i) => i.id === symbol)!;
  // links from search and favourites point at one indicator (#ind-rsi): its card arrives after the page does
  const { hash } = useLocation();
  useEffect(() => {
    if (sum && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [Boolean(sum), hash]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = [...new Map(INSTRUMENTS.map((i) => [i.group.en, i.group])).values()];

  return (
    <section className="wrap space-y-6">
      <StyleSwitch
        onPick={() =>
          setParams(
            (prev) => {
              const n = new URLSearchParams(prev);
              n.delete("tf");
              n.delete("p");
              return n;
            },
            { replace: true, preventScrollReset: true },
          )
        }
      />
      {/* 1. the market */}
      <div className="card p-4 sm:p-5" data-tour="ind-market">
        <p className="mb-3 text-sm font-semibold">{t(l("1. Pick a market", "1. اختار السوق"))}</p>
        <div className="space-y-2.5">
          {groups.map((g) => (
            <div key={g.en} className="flex items-start gap-2">
              <span className="w-16 shrink-0 text-xs leading-[40px] text-mute">{t(g)}</span>
              <div className="flex min-w-0 flex-1 flex-wrap gap-2">
              {INSTRUMENTS.filter((i) => i.group.en === g.en).map((i) => (
                <button
                  key={i.id}
                  type="button"
                  onClick={() => set("s", i.id)}
                  aria-pressed={symbol === i.id}
                  className={`flex min-h-[40px] items-center gap-2 rounded-xl border pe-3.5 ps-1.5 text-sm font-semibold transition ${symbol === i.id ? "border-aq bg-aq/15 text-white" : "border-ink-line text-[#c4d4ea] hover:text-white"}`}
                >
                  <MarketIcon id={i.id} /> {t(i.name)}
                </button>
              ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. timeframe and period */}
      <div data-tour="ind-options" className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="text-sm font-semibold">{t(l("2. Your chart timeframe", "2. فريم الشارت تبعك"))}</p>
          <Seg label={t(l("Timeframe", "الفريم"))} value={tf} onChange={(v) => set("tf", v)} options={tfs.map((x) => ({ id: x, text: t(TF_LABEL[x]) }))} />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-semibold">{t(l("3. Test period", "3. فترة الاختبار"))}</p>
          <Seg label={t(l("Period", "الفترة"))} value={period} onChange={(v) => set("p", v)} options={periods.map((x) => ({ id: x, text: t(PERIOD_LABEL[x]) }))} />
          {isFast(tf) && <p className="text-xs text-mute">{t(l("Fast charts have 60 days of price history, so a week or a month.", "الفريمات السريعة إلها بيانات 60 يوم بس، فالاختبار أسبوع أو شهر."))}</p>}
        </div>
      </div>

      {/* summary */}
      {sum && (
        <div data-tour="ind-summary" className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="card p-3 sm:p-4">
            <p className="text-xs leading-tight text-mute">{t(l("Market", "السوق"))}</p>
            <p className="mt-1 text-base font-bold sm:text-lg">
              <span className="flex items-center justify-between">{t(inst.name)} <Fav kind="market" id={symbol} name={t(inst.name)} className="-my-2 -me-2" /></span> <span className="num block text-xs font-medium text-mute sm:inline sm:text-sm">{fmtPx(sum.last)}</span>
            </p>
          </div>
          <div className="card p-3 sm:p-4">
            <p className="text-xs leading-tight text-mute">{t(l("Indicators that made money", "مؤشرات ربحت"))}</p>
            <p className="num mt-1 text-base font-bold sm:text-lg">
              {profitable} / {INDICATORS.length}
            </p>
          </div>
          <div className="card p-3 sm:p-4">
            <p className="text-xs leading-tight text-mute">{t(l("Just buying and holding", "لو اشتريت وتركت"))}</p>
            <p className={`num mt-1 text-base font-bold sm:text-lg ${hold != null ? tone(hold) : "text-mute"}`} dir="ltr">
              {hold != null ? pct(hold) : "–"}
            </p>
            {hold != null && hold !== 0 && <p className="mt-1 text-[11px] leading-snug text-mute">{hold < 0 ? t(l("The price itself fell in this period.", "السعر نفسه نزل بهالفترة.")) : t(l("The price itself rose in this period.", "السعر نفسه طلع بهالفترة."))}</p>}
          </div>
        </div>
      )}

      {/* results */}
      {state === "loading" && (
        <div className="space-y-3" aria-busy>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-[14px] border border-ink-line bg-ink-2" />
          ))}
        </div>
      )}
      {(state === "notready" || state === "error" || (state === "ok" && !sum)) && (
        <div className="card flex flex-col items-center py-14 text-center">
          <FlaskConical size={36} className="mb-3 text-aq-light" />
          <h2 className="mb-1 text-lg font-bold">
            {state === "error" ? t(l("Couldn't load the study", "ما قدرنا نحمّل الدراسة")) : t(l("The study for this market is being prepared", "دراسة هالسوق عم تتجهّز"))}
          </h2>
          <p className="max-w-md text-sm text-mute">
            {state === "error"
              ? t(l("Check your connection and try again.", "تأكّد من الاتصال وجرّب مرة تانية."))
              : t(l("Results are calculated every day. Come back in a few minutes.", "النتائج بتنحسب كل يوم. ارجع بعد كم دقيقة."))}
          </p>
        </div>
      )}
      {sum && (
        <div className="space-y-3">
          {ranked.map((r, i) => (
            <IndicatorCard key={`${symbol}-${tf}-${r.ind.id}`} rank={i + 1} symbol={symbol} tf={tf} period={period} ind={r.ind} list={r.list} />
          ))}
        </div>
      )}

      <div className="rounded-[14px] border border-ink-line bg-ink-2/60 p-4 text-xs leading-relaxed text-mute sm:p-5">
        <p>{t(studyNote)}</p>
        {data && state === "ok" && (
          <p className="mt-2">
            {t(l("Last updated:", "آخر تحديث:"))}{" "}
            <span dir="ltr">
              {new Intl.DateTimeFormat(lang === "ar" ? "ar-u-nu-latn" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(data.updatedAt))}
            </span>
          </p>
        )}
      </div>
      <Catalog />
    </section>
  );
}
