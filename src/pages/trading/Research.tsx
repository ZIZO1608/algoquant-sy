import { Clock, FlaskConical, SearchX, ShieldCheck, TriangleAlert } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { IndicatorIcon } from "../../components/IndicatorIcon";
import { MarketIcon } from "../../components/MarketIcon";
import { Select } from "../../components/Select";
import { PageHero, SectionHead } from "../../components/ui";
import type { IndicatorId } from "../../content/indicators";
import { l, useI18n, type L } from "../../lib/i18n";
import { fmtPx, fmtWhen, Loading, LOAD_FAILED, marketName, Risk, Side, useApi } from "./bits";
import { Candles, type Bar } from "./CandleChart";

// Results of the research engine (research/). This page only reads what was approved: the visitor picks the section, the
// market and the indicator, and gets the one timeframe that won. The settings that lost are never sent here.

type Mode = "scalp" | "long";
type Metrics = { n: number; expectancy_r: number | null; profit_factor: number | null; win_rate: number | null; max_drawdown_pct: number | null; avg_minutes: number | null; first_barrier: Record<string, number | null> | null };
type Winner = {
  status: "APPROVED" | "STALE" | "NO_ELIGIBLE" | "STUDYING";
  data_as_of: string | null;
  last_study: string | null;
  next_due_estimate: string | null;
  winner: null | { winner_version: string; timeframe: string; interval_bars: number; lookback_days: number; horizon_minutes: number; validation: Metrics; entry_params?: Record<string, number | string>; exit_policy?: Record<string, number | string> };
};
type Signal = {
  event_id: string;
  status: "ACTIVE" | "STALE" | "TARGET_REACHED" | "STOP_REACHED" | "EXPIRED";
  side: "BUY" | "SELL";
  timeframe: string;
  signal_time: string;
  entry_ref: number;
  stop_loss: number;
  take_profit: number;
  expiry_at: string;
  outcome: { exit_time: string; exit_ref: number; net_r: number } | null;
};
type Latest = { status: "ACTIVE" | "NONE"; signal: Signal | null; previous?: Signal | null };
type Series = { timeframe: string; candles: Bar[] };

const MODES: { id: Mode; name: L; note: L }[] = [
  { id: "scalp", name: l("Scalping", "سكالبينج"), note: l("5 minutes to 1 hour charts, closed within 4 hours", "شارت من 5 دقايق لساعة، والإغلاق خلال 4 ساعات") },
  { id: "long", name: l("Long term", "طويل الأمد"), note: l("1 hour to daily charts, held up to 5 trading days", "شارت من ساعة ليوم، وبتضل لحد 5 أيام تداول") },
];
const NAMES: Record<string, { name: L; icon: IndicatorId | null }> = {
  RSI: { name: l("RSI", "RSI"), icon: "rsi" },
  MACD: { name: l("MACD", "الماكدي"), icon: "macd" },
  MA: { name: l("Moving averages", "المتوسطات المتحركة"), icon: "sma" },
  BOLLINGER: { name: l("Bollinger Bands", "البولينجر"), icon: "bb" },
  STOCHASTIC: { name: l("Stochastic", "ستوكاستيك"), icon: "stoch" },
  ADX: { name: l("ADX", "ADX"), icon: null },
  CCI: { name: l("CCI", "CCI"), icon: null },
  MOMENTUM: { name: l("Momentum", "الزخم"), icon: null },
  WILLIAMS: { name: l("Williams %R", "ويليامز %R"), icon: null },
  SUPERTREND: { name: l("SuperTrend", "سوبر ترند"), icon: null },
  ICHIMOKU: { name: l("Ichimoku", "إيشيموكو"), icon: null },
  ZSCORE: { name: l("Z-Score", "Z-Score"), icon: null },
};
const indName = (id: string): L => NAMES[id]?.name ?? l(id, id);

/** "M15" -> "15 minutes" / "15 دقيقة" */
export function tfName(tf: string): L {
  const n = Number(tf.replace(/\D/g, "")) || 1;
  const [en, one, two, few, many] = tf.startsWith("MN") ? ["month", "شهر", "شهرين", "شهور", "شهر"] : tf[0] === "M" ? ["minute", "دقيقة", "دقيقتين", "دقايق", "دقيقة"] : tf[0] === "H" ? ["hour", "ساعة", "ساعتين", "ساعات", "ساعة"] : tf[0] === "D" ? ["day", "يوم", "يومين", "أيام", "يوم"] : ["week", "أسبوع", "أسبوعين", "أسابيع", "أسبوع"];
  return l(`${n} ${en}${n > 1 ? "s" : ""}`, n === 1 ? one : n === 2 ? two : `${n} ${n <= 10 ? few : many}`);
}
const span = (min: number): L => (min >= 1440 && min % 1440 === 0 ? tfName(`D${min / 1440}`) : min >= 60 ? tfName(`H${Math.round(min / 60)}`) : tfName(`M${Math.round(min)}`));

function Note({ icon: Icon, title, text, children }: { icon: typeof Clock; title: L; text: L; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div data-tour="model-result" className="card flex flex-col items-center py-12 text-center">
      <Icon size={28} className="mb-3 text-aq-light" aria-hidden />
      <h2 className="mb-2 text-xl font-bold">{t(title)}</h2>
      <p className="max-w-md text-sm leading-relaxed text-mute">{t(text)}</p>
      {children}
    </div>
  );
}
function Fact({ name, children, big = false }: { name: L; children: ReactNode; big?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="min-w-0 rounded-xl border border-ink-line bg-ink/60 px-4 py-3">
      <p className="text-xs text-mute">{t(name)}</p>
      <p className={`mt-1 font-bold ${big ? "text-lg" : "text-sm"}`}>{children}</p>
    </div>
  );
}

const ENDED: Record<string, L> = {
  TARGET_REACHED: l("Reached its target first", "وصلت للهدف أول"),
  STOP_REACHED: l("Reached its stop first", "وصلت للوقف أول"),
  EXPIRED: l("Closed by the time limit", "سكّرت بانتهاء الوقت"),
};

/** Three different times that are easy to mix up, so each one is named. */
function Times({ w }: { w: Winner }) {
  const { t, lang } = useI18n();
  const rows: [L, string | null][] = [
    [l("Last price data", "آخر بيانات أسعار"), w.data_as_of],
    [l("Last study", "آخر دراسة"), w.last_study],
    [l("Next study, about", "الدراسة الجاية، تقريباً"), w.next_due_estimate],
  ];
  return (
    <dl className="mt-5 grid gap-x-6 gap-y-2 border-t border-ink-line pt-4 text-xs sm:grid-cols-3">
      {rows.map(([k, v]) => (
        <div key={k.en} className="flex justify-between gap-3 sm:block">
          <dt className="text-mute">{t(k)}</dt>
          <dd className="font-semibold sm:mt-0.5">{v ? fmtWhen(v, lang) : "–"}</dd>
        </div>
      ))}
    </dl>
  );
}

function Stats({ m }: { m: Metrics }) {
  const { t } = useI18n();
  const num = (v: number | null, d = 2) => (v == null ? "–" : v.toFixed(d));
  const share = (k: string) => Math.round((m.first_barrier?.[k] ?? 0) * 100);
  return (
    <>
      <div data-tour="model-stats" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Fact name={l("Trades in the test", "صفقات الاختبار")}><bdi dir="ltr" className="num">{m.n}</bdi></Fact>
        <Fact name={l("Average result per trade", "متوسط نتيجة الصفقة")}><bdi dir="ltr" className="num">{num(m.expectancy_r)} R</bdi></Fact>
        <Fact name={l("Profit factor", "معامل الربح")}><bdi dir="ltr" className="num">{num(m.profit_factor)}</bdi></Fact>
        <Fact name={l("Winning trades", "الصفقات الرابحة")}><bdi dir="ltr" className="num">{m.win_rate == null ? "–" : `${Math.round(m.win_rate * 100)}%`}</bdi></Fact>
        <Fact name={l("Largest drop", "أكبر تراجع")}><bdi dir="ltr" className="num">{num(m.max_drawdown_pct, 1)}%</bdi></Fact>
        <Fact name={l("Average time open", "متوسط مدة الصفقة")}>{m.avg_minutes == null ? "–" : t(span(Math.max(1, m.avg_minutes)))}</Fact>
      </div>
      <p className="mt-3 text-sm text-[#c4d4ea]">
        {t(l(
          `What came first: the target ${share("TP_FIRST")}%, the stop ${share("SL_FIRST")}%, the time limit ${share("TIME_FIRST")}%.`,
          `شو وصل أول: الهدف ${share("TP_FIRST")}%، الوقف ${share("SL_FIRST")}%، انتهاء الوقت ${share("TIME_FIRST")}%.`,
        ))}
      </p>
      <p className="mt-2 text-xs leading-relaxed text-mute">
        {t(l(
          "Measured on a period the settings were not chosen from, after costs. R is the amount risked on a trade: 0.10 R means a tenth of it. The drop is worked out at 1% risk per trade. A past result is not a promise.",
          "محسوبة على فترة ما انختارت منها الإعدادات، بعد التكاليف. الـ R هو المبلغ اللي بتخاطر فيه بالصفقة: 0.10 R يعني عُشره. والتراجع محسوب على مخاطرة 1% بالصفقة. النتيجة السابقة مو وعد.",
        ))}
      </p>
    </>
  );
}

function Plan({ s }: { s: Signal }) {
  const { t, lang } = useI18n();
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Side side={s.side === "BUY" ? 1 : -1} />
        <span className="text-sm text-mute">{t(l("Signal from", "إشارة من"))} {fmtWhen(s.signal_time, lang)}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Fact big name={l("Reference entry price", "سعر دخول مرجعي")}><bdi dir="ltr" className="num">{fmtPx(s.entry_ref)}</bdi></Fact>
        <Fact big name={l("Stop", "وقف الخسارة")}><bdi dir="ltr" className="num">{fmtPx(s.stop_loss)}</bdi></Fact>
        <Fact big name={l("Target", "الهدف")}><bdi dir="ltr" className="num">{fmtPx(s.take_profit)}</bdi></Fact>
        <Fact name={l("The plan ends at", "الخطة بتنتهي")}>{fmtWhen(s.expiry_at, lang)}</Fact>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-mute">
        {t(l(
          "The price when the signal appeared, not an order. The price now may be different, and we don't open trades for you.",
          "هاد السعر وقت طلعت الإشارة، مو أمر تنفيذ. السعر هلق ممكن يكون مختلف، ونحن ما منفتح صفقات عنك.",
        ))}
      </p>
    </>
  );
}

function Result({ mode, symbol, indicator }: { mode: Mode; symbol: string; indicator: string }) {
  const { t, lang } = useI18n();
  const q = `mode=${mode}&symbol=${symbol}&indicator=${indicator}`;
  const w = useApi<Winner>(`/api/v1/winners?${q}`, 60_000);
  const s = useApi<Latest>(`/api/v1/signals/latest?${q}`, 30_000);
  if (!w.data) return w.failed ? <Note icon={TriangleAlert} title={l("Not available right now", "مو متاح هلق")} text={LOAD_FAILED} /> : <Loading />;
  const d = w.data;
  if (!d.winner)
    return d.status === "STUDYING" ? (
      <Note icon={FlaskConical} title={l("The study is running", "الدراسة شغّالة")} text={l("The first study of this choice isn't finished yet. Its result will show here.", "أول دراسة لهالاختيار لسا ما خلصت. النتيجة بتنزل هون.")} />
    ) : (
      <Note icon={SearchX} title={l("No qualified opportunity right now", "لا توجد فرصة مؤهلة حالياً")} text={l("No timeframe of this indicator passed all our checks. We'd rather show nothing than a weak result.", "ولا فريم لهالمؤشر نجح بكل فحوصاتنا. منفضّل ما نعرض شي على إنه نعرض نتيجة ضعيفة.")}>
        <div className="w-full max-w-xl text-start"><Times w={d} /></div>
      </Note>
    );
  const m = d.winner;
  const signal = s.data?.signal ?? null;
  const before = s.data?.previous ?? null;
  const stale = d.status === "STALE" || signal?.status === "STALE";
  return (
    <div className="space-y-5">
      {stale && (
        <p role="status" className="flex items-start gap-3 rounded-[14px] border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
          {t(l("Prices are late, so there are no new signals until they come back.", "الأسعار متأخرة، وما في إشارات جديدة لحتى ترجع."))}
        </p>
      )}
      <article className="card">
        <header data-tour="model-result" className="mb-5 flex flex-wrap items-center gap-3">
          <MarketIcon id={symbol} size={36} />
          <div className="min-w-0 flex-1 max-sm:min-w-[60%]">
            <h2 className="text-xl font-bold">{t(marketName(symbol))} · {t(indName(indicator))}</h2>
            <p className="text-sm text-mute">{t(l(`Best timeframe: ${tfName(m.timeframe).en}`, `أفضل فريم: ${tfName(m.timeframe).ar}`))}</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-aq/40 bg-aq/10 px-3 py-1 text-xs font-bold text-aq-light"><ShieldCheck size={14} aria-hidden /> {t(l("Passed every check", "نجح بكل الفحوصات"))}</span>
        </header>
        {signal ? (
          <Plan s={signal} />
        ) : s.failed ? (
          <p className="text-sm text-mute">{t(LOAD_FAILED)}</p>
        ) : (
          <div className="rounded-xl border border-ink-line bg-ink/60 p-4 text-sm">
            <p className="font-semibold">{t(l("No open signal right now", "ما في إشارة مفتوحة هلق"))}</p>
            <p className="mt-1 text-mute">{t(l(`We check again after every closed ${tfName(m.timeframe).en} candle.`, `منفحص من جديد بعد إغلاق كل شمعة ${tfName(m.timeframe).ar}.`))}</p>
            {before?.outcome && (
              <p className="mt-3 border-t border-ink-line pt-3 text-mute">
                {t(l("The last one:", "الإشارة الأخيرة:"))} {before.side === "BUY" ? t(l("buy", "شراء")) : t(l("sell", "بيع"))}{t(l(",", "،"))} {fmtWhen(before.signal_time, lang)}. {t(ENDED[before.status])} (<bdi dir="ltr" className="num">{before.outcome.net_r > 0 ? "+" : ""}{before.outcome.net_r.toFixed(2)} R</bdi>)
              </p>
            )}
          </div>
        )}
        <div className="mt-5"><Chart version={m.winner_version} signal={signal} /></div>
        <Times w={d} />
      </article>
      <article className="card">
        <h3 className="mb-4 text-lg font-bold">{t(l("How it did in the test", "كيف كانت نتيجته بالاختبار"))}</h3>
        <Stats m={m.validation} />
        <p className="mt-4 border-t border-ink-line pt-4 text-sm leading-relaxed text-[#c4d4ea]">
          {t(l(
            `The numbers are studied again every ${m.interval_bars} closed candles, from the last ${m.lookback_days} days. A trade that reaches neither level closes after ${span(m.horizon_minutes).en}.`,
            `الأرقام بتنعاد دراستها كل ${m.interval_bars} شمعة مغلقة، من آخر ${m.lookback_days} يوم. والصفقة اللي ما بتوصل لا للهدف ولا للوقف بتسكّر بعد ${span(m.horizon_minutes).ar}.`,
          ))}
        </p>
        {m.entry_params && m.exit_policy && (
          <p dir="ltr" className="num mt-3 break-words text-xs text-mute rtl:text-right">
            {[...Object.entries(m.entry_params), ...Object.entries(m.exit_policy).filter(([k]) => k !== "version" && k !== "horizon_minutes")].map(([k, v]) => `${k.replace(/_/g, " ")} ${v}`).join(" · ")}
          </p>
        )}
      </article>
    </div>
  );
}

function Chart({ version, signal }: { version: string; signal: Signal | null }) {
  const { data, failed } = useApi<Series>(`/api/v1/series?winner_version=${version}&limit=120`, 60_000);
  const { t } = useI18n();
  return (
    <Candles
      rows={data?.candles.slice(-48) ?? null}
      failed={failed}
      name={data?.timeframe ?? ""}
      label={data ? `${t(tfName(data.timeframe))} · UTC` : "UTC"}
      levels={signal ? { entry: signal.entry_ref, stop: signal.stop_loss, target: signal.take_profit } : null}
    />
  );
}

export default function ResearchPage() {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>("scalp");
  const [symbol, setSymbol] = useState("XAUUSD");
  const [indicator, setIndicator] = useState("RSI");
  const syms = useApi<{ symbols: { id: string }[] }>(`/api/v1/symbols?mode=${mode}`);
  const inds = useApi<{ indicators: { id: string }[] }>(`/api/v1/indicators?mode=${mode}&symbol=${symbol}`);
  // a choice that isn't offered (any more) moves to the first one that is
  useEffect(() => {
    const ids = syms.data?.symbols.map((x) => x.id);
    if (ids?.length && !ids.includes(symbol)) setSymbol(ids[0]);
  }, [syms.data, symbol]);
  useEffect(() => {
    const ids = inds.data?.indicators.map((x) => x.id);
    if (ids?.length && !ids.includes(indicator)) setIndicator(ids[0]);
  }, [inds.data, indicator]);
  const cls = "min-h-[48px] w-full rounded-xl border border-ink-line bg-ink-2 px-3 text-sm outline-none focus:border-aq";
  return (
    <>
      <PageHero
        kicker={l("Tested models", "النماذج المدروسة")}
        title={l("One result, after thousands of tests", "نتيجة وحدة، بعد آلاف الاختبارات")}
        lead={l(
          "Pick how you trade, a market and an indicator. Our engine has already compared the timeframes and the settings on past prices, and shows only the one that passed every check, or tells you there isn't one.",
          "اختار أسلوبك والسوق والمؤشر. محرّكنا قارن مسبقاً بين الفريمات والإعدادات على أسعار سابقة، وبيعرضلك بس اللي نجح بكل الفحوصات، أو بيقلك إنه ما في.",
        )}
      />
      <section className="wrap">
        <div role="radiogroup" aria-label={t(l("Section", "القسم"))} className="grid gap-3 sm:grid-cols-2">
          {MODES.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={mode === x.id} onClick={() => setMode(x.id)} className={`rounded-[14px] border p-4 text-start transition-colors ${mode === x.id ? "border-aq bg-aq/15" : "border-ink-line bg-ink-2 hover:border-aq/50"}`}>
              <b className="block text-lg">{t(x.name)}</b>
              <span className="text-sm text-mute">{t(x.note)}</span>
            </button>
          ))}
        </div>
        <div data-tour="model-pick" className="mb-6 mt-3 grid gap-3 sm:grid-cols-2">
          <Select aria-label={t(l("Market", "السوق"))} withIcon className={cls} value={symbol} onChange={setSymbol} options={(syms.data?.symbols ?? [{ id: symbol }]).map((x) => ({ value: x.id, label: t(marketName(x.id)), icon: <MarketIcon id={x.id} /> }))} />
          <Select
            aria-label={t(l("Indicator", "المؤشر"))} className={cls} value={indicator} onChange={setIndicator}
            options={(inds.data?.indicators ?? [{ id: indicator }]).map((x) => {
              const icon = NAMES[x.id]?.icon;
              return { value: x.id, label: t(indName(x.id)), icon: icon ? <IndicatorIcon id={icon} size={28} className="shrink-0" /> : undefined };
            })}
          />
        </div>
        <Result key={`${mode}-${symbol}-${indicator}`} mode={mode} symbol={symbol} indicator={indicator} />
      </section>
      <section className="wrap mt-16">
        <SectionHead title={l("How a result gets here", "كيف بتوصل النتيجة لهون")} />
        <ol data-tour="model-how" className="grid gap-4 md:grid-cols-3">
          {([
            [l("Chosen on the past", "منختار من الماضي"), l("Every timeframe tries many entry, stop and target settings, and only knows the prices before each choice.", "كل فريم بيجرّب إعدادات كتيرة للدخول والوقف والهدف، وما بيعرف غير الأسعار اللي قبل كل اختيار.")],
            [l("Checked on later prices", "منفحص على أسعار بعدها"), l("The timeframes are compared on a later period, with the costs counted.", "الفريمات بتتقارن على فترة لاحقة، والتكاليف محسوبة.")],
            [l("One last look", "نظرة أخيرة"), l("The best one faces a period nobody has used yet. If it fails there, nothing is shown.", "الأفضل بينفحص على فترة ما استعملها حدا لسا. وإذا ما نجح فيها، ما منعرض شي.")],
          ] as [L, L][]).map(([a, b], i) => (
            <li key={a.en} className="card p-5"><span className="num text-sm font-bold text-aq-light">{i + 1}</span><h3 className="mt-1 font-bold">{t(a)}</h3><p className="mt-2 text-sm leading-relaxed text-mute">{t(b)}</p></li>
          ))}
        </ol>
        <Risk />
      </section>
    </>
  );
}
