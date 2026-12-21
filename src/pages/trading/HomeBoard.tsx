import { AlertTriangle, ArrowLeft, ArrowRight, BookOpen, Clock3, GitCompareArrows, Info, Search, ShieldCheck, Star, Target, TrendingUp, Wallet } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { TF_LABEL, type Tf } from "../../content/indicators";
import { REGIME, WHY } from "../../content/regimes";
import { l, useI18n, type L } from "../../lib/i18n";
import { LOAD_FAILED, Loading, fmtPx, marketName, pct, tone, useApi } from "./bits";
import { CheckList, MODE_TFS, RegimeChip, SignalBadge, SizeButton, savedSize, storeSize, type Board, type BoardRow, type Signal } from "./Board";

// The trading site's first screen, laid out like the owner's AlgoQuant Academy design: a strip of markets, the
// opportunity board with a list of every market, and the chosen market in detail. Everything comes from the live
// study (/api/board), never from made-up numbers.

type Mode = "day" | "swing";
type Candle = [number, number, number, number, number];

const STRIP = ["XAUUSD", "EURUSD", "XAGUSD", "NAS100", "USOIL"];
const FILTERS: { k: "ALL" | Signal; name: L }[] = [
  { k: "ALL", name: l("All", "الكل") },
  { k: "BUY", name: l("Buy", "شراء") },
  { k: "SELL", name: l("Sell", "بيع") },
  { k: "WAIT", name: l("Wait", "انتظار") },
  { k: "DATA", name: l("No data", "بيانات ناقصة") },
];
const MODE_NOTE: Record<Mode | "compare", L> = {
  day: l("Day trading: the 1-hour chart. Trades last hours to two days, and costs weigh more.", "اليومي: شارت الساعة. الصفقة من كم ساعة ليومين، والتكاليف بتأثر أكتر."),
  swing: l("Longer trades: the 4-hour and daily charts. Trades last days to weeks; mind gaps and overnight costs.", "الممتد: شارت 4 ساعات واليومي. الصفقة من أيام لأسابيع، وانتبه للفجوات وتكلفة التبييت."),
  compare: l("Both styles side by side, each tested on its own. A different answer isn't a mistake: they look at different time spans.", "النمطين جنب بعض، وكل واحد مختبر لحاله. إذا اختلفوا مو غلط: كل واحد عم يشوف مدة مختلفة."),
};
const FAVS = "aq_favorites";

function loadFavs(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(FAVS) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** A small line of the last 24 hourly closes. */
function Spark({ v }: { v: number[] }) {
  if (v.length < 2) return <span className="block h-7" />;
  const min = Math.min(...v), max = Math.max(...v), span = max - min || 1;
  const up = v.at(-1)! >= v[0];
  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" className={`h-7 w-full ${up ? "text-emerald-400" : "text-rose-400"}`} aria-hidden>
      <polyline fill="none" stroke="currentColor" strokeWidth="1.6" vectorEffect="non-scaling-stroke" points={v.map((x, i) => `${(i / (v.length - 1)) * 100},${26 - ((x - min) / span) * 24}`).join(" ")} />
    </svg>
  );
}

/** Real candles of one market and timeframe, with the levels of an open opportunity. */
function CandleChart({ id, tf, levels }: { id: string; tf: Tf; levels?: { entry: number; stop: number; target: number } | null }) {
  const { t } = useI18n();
  const { data, failed } = useApi<{ candles: Candle[] }>(`/api/board/candles/${id}?tf=${tf}`, 300_000);
  const [hover, setHover] = useState<number | null>(null);
  if (!data) return <div className="grid h-[220px] place-items-center">{failed ? <p className="text-sm text-mute">{t(LOAD_FAILED)}</p> : <Loading />}</div>;
  const rows = data.candles.slice(-48);
  if (rows.length < 5) return <p className="grid h-[220px] place-items-center text-sm text-mute">{t(l("No chart yet: the prices load with the next update.", "ما في شارت لسا: الأسعار بتنزل مع التحديث الجاي."))}</p>;
  const lv = levels ? [levels.entry, levels.stop, levels.target] : [];
  const lo = Math.min(...rows.map((r) => r[3]), ...lv), hi = Math.max(...rows.map((r) => r[2]), ...lv);
  const pad = (hi - lo) * 0.06 || hi * 0.001;
  const min = lo - pad, max = hi + pad;
  const W = 640, H = 220, plot = W - 64, step = plot / rows.length;
  const y = (v: number) => 12 + ((max - v) / (max - min)) * (H - 24);
  const item = hover == null ? null : rows[hover];
  const when = (ms: number) => new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  return (
    <div className="relative" dir="ltr">
      <div className="mb-1 flex min-h-[20px] flex-wrap items-center justify-between gap-2 text-[11px] text-mute">
        <span>{tf} · {t(TF_LABEL[tf])} · UTC</span>
        {item && <span className="num">{when(item[0])} · O {fmtPx(item[1])} · H {fmtPx(item[2])} · L {fmtPx(item[3])} · C {fmtPx(item[4])}</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={t(l(`${tf} candles`, `شموع ${tf}`))} onMouseLeave={() => setHover(null)}>
        {[0, 1, 2, 3, 4].map((i) => {
          const v = max - ((max - min) * i) / 4;
          return (
            <g key={i}>
              <line x1="0" x2={plot} y1={y(v)} y2={y(v)} stroke="#1b3046" strokeDasharray="3 5" />
              <text x={plot + 6} y={y(v) + 3} fill="#72889e" fontSize="10">{fmtPx(v)}</text>
            </g>
          );
        })}
        {rows.map((r, i) => {
          const up = r[4] >= r[1], c = up ? "#3ed2a3" : "#ed7987", x = i * step + step / 2;
          return (
            <g key={r[0]} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
              <rect x={i * step} y="0" width={step} height={H} fill={hover === i ? "rgba(255,255,255,0.04)" : "transparent"} />
              <line x1={x} x2={x} y1={y(r[2])} y2={y(r[3])} stroke={c} strokeWidth="1.1" />
              <rect x={x - step * 0.3} width={step * 0.6} rx="1" y={Math.min(y(r[1]), y(r[4]))} height={Math.max(1.5, Math.abs(y(r[1]) - y(r[4])))} fill={c} />
            </g>
          );
        })}
        {levels &&
          ([[levels.entry, t(l("Entry", "الدخول")), "#4bbcf0"], [levels.target, t(l("Target", "الهدف")), "#3ed2a3"], [levels.stop, t(l("Stop", "الوقف")), "#ed7987"]] as const).map(([p, name, c]) => (
            <g key={name}>
              <line x1="0" x2={plot} y1={y(p)} y2={y(p)} stroke={c} opacity=".75" strokeDasharray="5 5" />
              <rect x="2" y={y(p) - 9} width="54" height="18" rx="4" fill="#102a3c" />
              <text x="29" y={y(p) + 3.5} fill={c} fontSize="9.5" textAnchor="middle">{name}</text>
            </g>
          ))}
      </svg>
    </div>
  );
}

const AVATAR: Record<string, string> = {
  up: "bg-emerald-400/15 text-emerald-300",
  down: "bg-rose-400/15 text-rose-300",
  range: "bg-sky-400/15 text-sky-300",
  volatile: "bg-amber-400/15 text-amber-300",
  unclear: "bg-white/10 text-[#c4d4ea]",
};
const Avatar = ({ r, id, big }: { r: BoardRow; id: string; big?: boolean }) => (
  <span className={`grid shrink-0 place-items-center rounded-xl font-bold ${big ? "h-12 w-12 text-lg" : "h-9 w-9 text-sm"} ${AVATAR[r.regime?.id ?? "unclear"]}`} aria-hidden>{id.slice(0, 1)}</span>
);

/** One market in one style: why the board says what it says, the chart, and the levels or the reason there are none. */
function Detail({ r, mode, tf, compact }: { r: BoardRow; mode: Mode; tf: Tf; compact?: boolean }) {
  const { t } = useI18n();
  const g = REGIME[r.regime?.id ?? "unclear"];
  const o = r.opp;
  const checks = o?.checks ?? r.held[0]?.checks;
  const rr = o ? Math.abs(o.target - o.entry) / Math.abs(o.entry - o.stop) : null;
  return (
    <>
      <div className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${g.chip}`}>
        <span className="flex items-center gap-2 text-sm font-bold"><TrendingUp size={16} /> {t(g.name)}</span>
        <span className="text-xs opacity-90">{t(g.short)}{r.regime?.adx != null && <> · <bdi dir="ltr">ADX {Math.round(r.regime.adx)}</bdi></>}</span>
      </div>
      <div className="mt-3"><CandleChart id={r.id} tf={o?.tf ?? tf} levels={o} /></div>
      {o ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {([[l("Entry", "الدخول"), fmtPx(o.entry), "text-aq-light"], [l("Stop", "الوقف"), fmtPx(o.stop), "text-rose-300"], [l("Target", "الهدف"), fmtPx(o.target), "text-emerald-300"], [l("Reward / risk", "العائد / المخاطرة"), rr ? `${rr.toFixed(1)}R` : "–", ""]] as const).map(([k, v, c]) => (
            <div key={k.en} className="rounded-xl border border-ink-line bg-ink/60 px-3 py-2">
              <p className="text-[11px] text-mute">{t(k)}</p>
              <p dir="ltr" className={`num font-bold rtl:text-right ${c}`}>{v}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-3 flex gap-3 rounded-xl border border-ink-line bg-ink/60 p-3.5">
          <ShieldCheck size={22} className="mt-0.5 shrink-0 text-aq-light" />
          <div>
            <p className="font-bold">{t(l("Not entering is a decision too", "عدم الدخول كمان قرار"))}</p>
            <p className="mt-1 text-sm leading-relaxed text-mute">{t(WHY[r.why ?? "quiet"] ?? WHY.quiet)} {t(l("So no entry, stop or target is shown.", "لهيك ما في دخول ولا وقف ولا هدف."))}</p>
          </div>
        </div>
      )}
      {!compact && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-ink-line bg-ink/60 p-3.5 text-sm">
            <p className="mb-1.5 flex items-center gap-2 font-bold"><Target size={15} className="text-aq-light" /> {t(l("Why this state?", "ليش هالحالة؟"))}</p>
            <p className="leading-relaxed text-[#c4d4ea]">{t(g.rule)}</p>
            <p className="mt-2 text-xs leading-relaxed text-mute">{t(g.tip)}</p>
          </div>
          <div className="rounded-xl border border-ink-line bg-ink/60 p-3.5 text-sm">
            <p className="flex items-center gap-2 font-bold"><ShieldCheck size={15} className="text-aq-light" /> {t(l("The five checks", "الفحوصات الخمسة"))}</p>
            {checks ? <CheckList c={checks} /> : <p className="mt-1.5 text-xs leading-relaxed text-mute">{t(l("They run when a tested setting gives a new signal. Nothing to check on this market right now.", "بتشتغل لما إعداد مختبر يعطي إشارة جديدة. هلق ما في شي ينفحص بهالسوق."))}</p>}
          </div>
        </div>
      )}
      {compact && checks && <CheckList c={checks} />}
      {!compact && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {o && <SizeButton o={o} />}
          <Link to={`/opportunities?mode=${mode}#board`} className="btn-ghost text-sm">{t(l("Open opportunities and their record", "الفرص المفتوحة وسجلها"))}</Link>
          <Link to="/regimes" className="inline-flex items-center gap-1 px-2 text-sm font-semibold text-aq-light">{t(l("Understand market states", "افهم حالة السوق"))} <ArrowLeft size={14} className="ltr:rotate-180" /></Link>
        </div>
      )}
    </>
  );
}

export function HomeBoard() {
  const { t, lang } = useI18n();
  const day = useApi<Board>("/api/board?mode=day", 120_000);
  const swing = useApi<Board>("/api/board?mode=swing", 120_000);
  const [mode, setMode] = useState<Mode>("day");
  const [compare, setCompare] = useState(false);
  const [active, setActive] = useState("XAUUSD");
  const [tf, setTf] = useState<Tf>("H1");
  const [filter, setFilter] = useState<"ALL" | Signal>("ALL");
  const [query, setQuery] = useState("");
  const [favs, setFavs] = useState(loadFavs);
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [size, setSize] = useState(savedSize);
  const detail = useRef<HTMLElement>(null);
  // on a phone the list comes first: after a tap, bring the market's details into view
  const pickFromList = (id: string) => {
    setActive(id);
    if (window.matchMedia("(max-width: 1023px)").matches) requestAnimationFrame(() => detail.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const board = (mode === "day" ? day : swing).data;
  const failed = (mode === "day" ? day : swing).failed;

  const rows = useMemo(() => {
    if (!board) return [];
    const q = query.trim().toLowerCase();
    return board.rows.filter((r) => (filter === "ALL" || r.signal === filter) && (!onlyFavs || favs.includes(r.id)) && (!q || `${r.id} ${marketName(r.id).en} ${marketName(r.id).ar}`.toLowerCase().includes(q)));
  }, [board, filter, onlyFavs, favs, query]);

  const pickMode = (m: Mode) => {
    setMode(m);
    setCompare(false);
    setTf(MODE_TFS[m].at(-1)!);
  };
  const fav = (id: string) => {
    const next = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id];
    setFavs(next);
    try {
      localStorage.setItem(FAVS, JSON.stringify(next));
    } catch {
      /* not saved, still works */
    }
  };
  const setNum = (k: "capital" | "risk") => (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = { ...size, [k]: Number(e.target.value) };
    setSize(next);
    storeSize(next);
  };
  const budget = size.capital > 0 && size.risk > 0 && size.risk <= 100 ? (size.capital * size.risk) / 100 : null;
  const row = board?.rows.find((r) => r.id === active) ?? null;
  const field = "mt-1 w-full rounded-xl border border-ink-line bg-ink px-3 py-2.5 text-base outline-none focus:border-aq";
  const Back = lang === "ar" ? ArrowLeft : ArrowRight;

  return (
    <section className="wrap pt-8 sm:pt-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="kicker">{t(l("Opportunities", "فرص التداول"))}</p>
          <h1 className="mt-2 text-3xl font-extrabold leading-tight sm:text-5xl">{t(l("Understand the market.", "افهم الحالة."))} <span className="text-aq-light">{t(l("Then judge the trade.", "بعدين قيّم الفرصة."))}</span></h1>
          <p className="mt-3 max-w-2xl text-mute">{t(l("The price tells you what happened. The market state and the test put a signal in context.", "السعر بيخبرك شو صار. حالة السوق والاختبار بيحطّوا الإشارة بسياقها."))}</p>
        </div>
        <Link to="/academy" className="btn-ghost shrink-0 text-sm"><BookOpen size={16} /> {t(l("New to trading? Start here", "جديد بالتداول؟ ابدأ من هون"))} <Back size={15} /></Link>
      </div>

      {/* the strip of main markets */}
      <div className="mt-6 grid grid-flow-col auto-cols-[minmax(150px,1fr)] overflow-x-auto rounded-[14px] border border-ink-line bg-ink-2">
        {STRIP.map((id) => {
          const r = board?.rows.find((x) => x.id === id);
          const on = id === active;
          return (
            <button key={id} type="button" onClick={() => setActive(id)} aria-pressed={on} className={`relative border-ink-line px-4 py-3 text-start [&:not(:last-child)]:border-e ${on ? "bg-aq/10" : "hover:bg-white/5"}`}>
              <span className="flex items-baseline justify-between gap-2">
                <bdi dir="ltr" className="text-xs font-bold">{id}</bdi>
                <span className="truncate text-[11px] text-mute">{t(marketName(id))}</span>
              </span>
              <span className="mt-1 flex items-baseline justify-between gap-2">
                <span dir="ltr" className="num text-lg font-bold">{r?.last != null ? fmtPx(r.last) : "–"}</span>
                {r?.chg != null && <span dir="ltr" className={`num text-xs ${tone(r.chg)}`}>{pct(r.chg)}</span>}
              </span>
              <Spark v={r?.spark ?? []} />
              {on && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-aq-light" />}
            </button>
          );
        })}
      </div>

      {/* the board heading and the trading style */}
      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs text-mute">{t(l("Your decision space", "مساحة قرارك"))}</p>
          <h2 className="text-2xl font-extrabold">{t(l("Opportunity board", "لوحة الفرص"))}</h2>
        </div>
        <div role="group" aria-label={t(l("Trading style", "نمط التداول"))} className="flex rounded-xl border border-ink-line bg-ink-2 p-1 text-sm">
          {([["day", Clock3, l("Day trading", "تداول يومي")], ["swing", TrendingUp, l("Longer trades", "صفقات ممتدة")]] as const).map(([m, Icon, name]) => (
            <button key={m} type="button" aria-pressed={mode === m && !compare} onClick={() => pickMode(m)} className={`flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 font-semibold ${mode === m && !compare ? "bg-aq/20 text-white" : "text-mute hover:text-white"}`}><Icon size={15} /> {t(name)}</button>
          ))}
          <button type="button" aria-pressed={compare} onClick={() => setCompare(!compare)} className={`flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 font-semibold ${compare ? "bg-aq/20 text-white" : "text-mute hover:text-white"}`}><GitCompareArrows size={15} /> {t(l("Compare", "مقارنة"))}</button>
        </div>
      </div>

      {/* market, timeframe, account and risk */}
      <div className="mt-4 grid grid-cols-2 gap-3 rounded-[14px] border border-ink-line bg-ink-2 p-4 lg:grid-cols-[1.3fr_1fr_1fr_1fr_1.2fr] lg:items-end">
        <label className="col-span-2 text-sm sm:col-span-1">{t(l("Market", "الأداة المالية"))}
          <select value={active} onChange={(e) => setActive(e.target.value)} className={field}>
            {(board?.rows ?? []).map((r) => <option key={r.id} value={r.id}>{t(marketName(r.id))} · {r.id}</option>)}
          </select>
        </label>
        <label className="col-span-2 text-sm sm:col-span-1">{t(l("Timeframe", "الإطار الزمني"))}
          <select value={tf} onChange={(e) => setTf(e.target.value as Tf)} disabled={MODE_TFS[mode].length < 2} className={`${field} disabled:opacity-70`}>
            {MODE_TFS[mode].map((x) => <option key={x} value={x}>{t(TF_LABEL[x])}</option>)}
          </select>
        </label>
        <label className="text-sm">{t(l("Account", "رأس المال"))} <span className="text-xs text-mute">USD</span>
          <span className="relative block"><Wallet size={15} className="pointer-events-none absolute top-1/2 mt-0.5 -translate-y-1/2 text-mute ltr:left-3 rtl:right-3" /><input type="number" inputMode="decimal" min={1} dir="ltr" value={size.capital} onChange={setNum("capital")} className={`${field} ps-9`} /></span>
        </label>
        <label className="text-sm">{t(l("Risk", "المخاطرة"))} <span className="text-xs text-mute">%</span>
          <input type="number" inputMode="decimal" min={0.1} max={100} step={0.1} dir="ltr" value={size.risk} onChange={setNum("risk")} className={field} />
        </label>
        <div className="col-span-2 rounded-xl bg-ink/60 px-3 py-2 lg:col-span-1">
          <p className="text-xs text-mute">{t(l("You'd risk", "مبلغ المخاطرة"))}</p>
          <p dir="ltr" className="num text-2xl font-extrabold text-emerald-300 rtl:text-right">{budget == null ? "–" : `$${budget.toLocaleString("en-US", { maximumFractionDigits: 2 })}`}</p>
          <p className="text-[11px] text-mute">{budget == null ? t(l("Enter an account above 0 and a risk up to 100%.", "حط رأس مال أكبر من 0 ومخاطرة لحد 100%.")) : size.risk > 2 ? <span className="text-amber-300">{t(l("More than 2% a trade is a lot.", "أكتر من 2% بالصفقة كتير."))}</span> : t(l("Before costs. The size is on each opportunity.", "قبل التكاليف. الحجم على كل فرصة."))}</p>
        </div>
      </div>
      <p className="mt-2 flex items-start gap-2 text-xs text-mute"><Info size={14} className="mt-0.5 shrink-0" /> {t(MODE_NOTE[compare ? "compare" : mode])}</p>

      {!board ? (
        <div className="mt-4">{failed ? <p className="text-sm text-mute">{t(LOAD_FAILED)}</p> : <Loading />}</div>
      ) : compare ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {(["day", "swing"] as Mode[]).map((m) => {
            const r = (m === "day" ? day : swing).data?.rows.find((x) => x.id === active);
            return (
              <article key={m} className="rounded-[14px] border border-ink-line bg-ink-2 p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="font-bold">{t(m === "day" ? l("Day trading", "تداول يومي") : l("Longer trades", "صفقات ممتدة"))} · {t(marketName(active))}</h3>
                  {r && <SignalBadge s={r.signal} />}
                </div>
                {r ? <Detail r={r} mode={m} tf={MODE_TFS[m].at(-1)!} compact /> : <Loading />}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(300px,0.85fr)_1.6fr]">
          {/* every market */}
          <section className="rounded-[14px] border border-ink-line bg-ink-2 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold">{t(l("All markets", "كل الأسواق"))}</h3>
                <p className="text-xs text-mute">{t(l(`${board.rows.length} markets · real prices, updated hourly`, `${board.rows.length} أسواق · أسعار حقيقية، بتتحدّث كل ساعة`))}</p>
              </div>
              <button type="button" aria-pressed={onlyFavs} aria-label={t(l("Show favourites only", "المفضلة بس"))} onClick={() => setOnlyFavs(!onlyFavs)} className={`grid h-10 w-10 place-items-center rounded-xl border border-ink-line ${onlyFavs ? "bg-amber-400/15 text-amber-300" : "text-mute hover:text-white"}`}><Star size={16} /></button>
            </div>
            <label className="relative mt-3 block">
              <Search size={16} className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-mute ltr:left-3 rtl:right-3" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t(l("Search by name or symbol", "دوّر باسم الأداة أو الرمز"))} aria-label={t(l("Search markets", "دوّر على سوق"))} className={`${field} mt-0 ps-9`} />
            </label>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <button key={f.k} type="button" aria-pressed={filter === f.k} onClick={() => setFilter(f.k)} className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-semibold ${filter === f.k ? "border-aq/60 bg-aq/15 text-white" : "border-ink-line text-mute hover:text-white"}`}>{t(f.name)}</button>
              ))}
            </div>
            <ul className="mt-3 divide-y divide-ink-line">
              {rows.length === 0 && <li className="py-6 text-center text-sm text-mute">{t(l("Nothing matches.", "ما في شي مطابق."))}</li>}
              {rows.map((r) => (
                <li key={r.id} className={`flex items-center gap-2 py-2 ${r.id === active ? "rounded-xl bg-aq/10" : ""}`}>
                  <button type="button" onClick={() => fav(r.id)} aria-pressed={favs.includes(r.id)} aria-label={t(l(`Favourite ${r.id}`, `مفضلة ${t(marketName(r.id))}`))} className={`grid h-9 w-8 shrink-0 place-items-center ${favs.includes(r.id) ? "text-amber-300" : "text-mute hover:text-white"}`}><Star size={14} fill={favs.includes(r.id) ? "currentColor" : "none"} /></button>
                  <button type="button" onClick={() => pickFromList(r.id)} className="flex min-w-0 flex-1 items-center gap-2.5 text-start">
                    <Avatar r={r} id={r.id} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{t(marketName(r.id))}</span>
                      <span className="block truncate text-xs text-mute"><bdi dir="ltr">{r.id}</bdi> · {t(REGIME[r.regime?.id ?? "unclear"].name)}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1 pe-1">
                      <SignalBadge s={r.signal} />
                      {r.last != null && <span dir="ltr" className="num text-[11px] text-mute">{fmtPx(r.last)}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {/* the chosen market */}
          <section ref={detail} className="min-w-0 scroll-mt-20 rounded-[14px] border border-ink-line bg-ink-2 p-4">
            {row ? (
              <>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar r={row} id={row.id} big />
                    <div className="min-w-0">
                      <h3 className="truncate text-xl font-bold">{t(marketName(row.id))} <bdi dir="ltr" className="text-sm font-normal text-mute">{row.id}</bdi></h3>
                      <p className="text-xs text-mute">{t(mode === "day" ? l("Day trading", "تداول يومي") : l("Longer trades", "صفقات ممتدة"))} · {t(TF_LABEL[row.opp?.tf ?? tf])}{row.last != null && <> · <bdi dir="ltr" className="num">{fmtPx(row.last)}</bdi></>}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1"><SignalBadge s={row.signal} /><RegimeChip r={row.regime} small /></div>
                </div>
                <Detail r={row} mode={mode} tf={tf} />
              </>
            ) : (
              <Loading />
            )}
            <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-mute"><AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-300" /> {t(l("Real prices and a real test, but not advice: a past result doesn't promise the next one. Leveraged trading can lose more than you expect.", "أسعار حقيقية واختبار حقيقي، بس مو نصيحة: نتيجة الماضي ما بتضمن الجاي. التداول بالرافعة ممكن يخسّر أكتر من المتوقع."))}</p>
          </section>
        </div>
      )}
    </section>
  );
}
