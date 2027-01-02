import { Bell, ChevronDown, Lock } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { MarketIcon } from "../../components/MarketIcon";
import { INDICATORS, type Tf } from "../../content/indicators";
import { closedNote, WHY, WHY_SHORT } from "../../content/regimes";
import { l, useI18n, type L } from "../../lib/i18n";
import { liveOf, useMarket } from "../../lib/market";
import { CHART, HOLD, STYLE_NAME, useStyle, type Style } from "../../lib/style";
import { DirectionBadge, ReachedBadge, SignalBadge } from "./Board";
import { AlertDialog, fmtPx, fmtWhen, Loading, LOAD_FAILED, marketName, Side, useApi } from "./bits";
import { OpportunityCard, type Opportunity } from "./OpportunityCard";
import { NoScalps, OtherStyle, StyleSwitch } from "./StylePicker";

// The first thing a visitor sees: one line per market with buy or sell and the price, and everything else one tap away.
// Two kinds of line, and they must never look the same: a published opportunity (entry, stop and target, it passed the
// checks) and the side most tested indicators are on (no levels, because it is not a trade).

type Lean = {
  side: 1 | -1 | 0; buys: number; sells: number;
  tfs: { tf: Tf; buys: number; sells: number }[];
  top: { ind: string; label: string; tf: Tf; side: 1 | -1; t: number; /** null while the levels are locked */ p: number | null }[];
};
export type Row = { id: string; last: number | null; dataStatus: "ready" | "stale" | "closed" | "unavailable"; why: string | null; /** the newest open opportunity, or none */ opps: Opportunity[]; /** older ones still open in the same style */ more: Opportunity[]; lean: Lean };
export type Summary = Record<Style, Row[]> & { updatedAt: string | null; /** scalping is checked every 5 minutes, the rest every hour */ scalpAt: string | null };
export const checkedAt = (d: Summary, style: Style) => (style === "scalp" ? d.scalpAt : d.updatedAt);

const FILTERS: [string, L][] = [["all", l("All", "الكل")], ["1", l("Buy", "شراء")], ["-1", l("Sell", "بيع")]];
const sidesOf = (r: Row): number[] => (r.opps.length ? r.opps.map((o) => o.side) : [r.lean.side]);

/** What the tested indicators say about a market: who is on which side, and since which price. */
export function LeanNumbers({ r }: { r: Pick<Row, "lean"> }) {
  const { t, lang } = useI18n();
  const { side, buys, sells, tfs, top } = r.lean;
  const total = buys + sells;
  return (
    <>
      {total > 0 && (
        <>
          <p className="mb-2 text-sm font-semibold">{t(l("All tested indicators, right now", "كل المؤشرات المختبرة، هلق"))}</p>
          <div className="flex items-center justify-between text-sm font-bold">
            <span className="text-emerald-300">{t(l(`${buys} say buy`, `${buys} مع الشراء`))}</span>
            <span className="text-rose-300">{t(l(`${sells} say sell`, `${sells} مع البيع`))}</span>
          </div>
          <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-rose-400/60"><span className="bg-emerald-400" style={{ width: `${(buys / total) * 100}%` }} /></div>
          <ul className="mt-3 flex flex-wrap gap-2 text-xs text-mute">
            {tfs.filter((x) => x.buys + x.sells > 0).map((x) => (
              <li key={x.tf} className="rounded-lg border border-ink-line px-2.5 py-1">{t(CHART[x.tf])}: <span className="text-emerald-300">{x.buys} {t(l("buy", "شراء"))}</span> · <span className="text-rose-300">{x.sells} {t(l("sell", "بيع"))}</span></li>
            ))}
          </ul>
        </>
      )}
      {top.length > 0 && (
        <>
          <p className="mt-5 text-sm font-semibold">{t(side ? top.some((x) => x.p == null) ? l("The strongest ones", "أقواهم") : l("The strongest ones, and the price each gave its signal at", "أقواهم، والسعر اللي أعطى عنده كل واحد إشارته") : l("The strongest on each side", "أقوى المؤشرات بالجهتين"))}</p>
          <ul className="mt-2 divide-y divide-ink-line text-sm">
            {top.map((x) => (
              <li key={`${x.tf}${x.label}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <Side side={x.side} />
                <span className="min-w-0 text-[#c4d4ea]">{t(INDICATORS.find((i) => i.id === x.ind)?.name ?? l(x.ind, x.ind))} <bdi dir="ltr" className="text-xs text-mute">{x.label}</bdi> <span className="text-xs text-mute">· {t(CHART[x.tf])}</span></span>
                <span className="ms-auto text-end">{x.p != null && <bdi dir="ltr" className="num font-bold">{fmtPx(x.p)}</bdi>} <span className="block text-[11px] text-mute">{fmtWhen(new Date(x.t).toISOString(), lang)}</span></span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** The same under a row of the board, with the reason there is no trade. */
function LeanDetail({ r }: { r: Row }) {
  const { t } = useI18n();
  const [alert, setAlert] = useState(false);
  return (
    <div className="card p-5">
      <LeanNumbers r={r} />
      {!r.opps.length && (
        <>
          <p className="mt-4 rounded-xl border border-ink-line bg-ink/60 p-3.5 text-sm leading-relaxed text-[#c4d4ea]">
            <b className="text-white">{t(l("This is a direction, not a trade.", "هاد اتجاه، مو صفقة."))}</b>{" "}
            {t(l("There's no entry, stop or target yet.", "لسا ما في دخول ولا وقف ولا هدف."))} {t(r.why === "closed" ? closedNote(r.id) : WHY[r.why ?? "quiet"] ?? WHY.quiet)}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => setAlert(true)} className="btn-primary px-4 text-sm"><Bell size={16} /> {t(l("Tell me when there's a trade", "خبرني لما تطلع صفقة"))}</button>
            <Link to="/indicators" className="btn-ghost px-4 text-sm">{t(l("All indicators", "كل المؤشرات"))}</Link>
          </div>
        </>
      )}
      {alert && <AlertDialog symbol={r.id} last={r.last} kind="signal" onClose={() => setAlert(false)} />}
    </div>
  );
}

const COLS = "sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_1fr_1fr_1fr_28px]";

function MarketRow({ r, open, onToggle, tour }: { r: Row; open: boolean; onToggle: () => void; tour: boolean }) {
  const { t } = useI18n();
  const { tickers } = useMarket();
  const now = tickers[liveOf(r.id)?.pair ?? ""]?.p ?? r.last;
  const total = r.lean.buys + r.lean.sells;
  const nowCell = now != null && <span className="block text-xs text-mute">{t(l("Now", "هلق"))} <bdi dir="ltr" className="num">{fmtPx(now)}</bdi></span>;
  const level = (label: L, v: number | null, c: string) => (
    <span className="hidden sm:block">
      <span className="sr-only">{t(label)} </span>
      {v == null ? <Lock size={14} className="text-mute" aria-label={t(l("locked", "مقفول"))} /> : <bdi dir="ltr" className={`num font-bold ${c}`}>{fmtPx(v)}</bdi>}
    </span>
  );
  return (
    <li data-tour={tour ? "summary-row" : undefined}>
      <button type="button" aria-expanded={open} onClick={onToggle} className={`flex w-full items-center gap-3 px-3 py-3 text-start transition-colors hover:bg-white/5 sm:px-5 ${open ? "bg-white/5" : ""}`}>
        <span className="min-w-0 flex-1 space-y-3">
          {(r.opps.length ? r.opps : [null]).map((o, i) => (
            <span key={o?.id ?? "lean"} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 ${COLS}`}>
              <span className={`flex min-w-0 items-center gap-2.5 ${i ? "invisible" : ""}`}>
                <MarketIcon id={r.id} size={36} />
                <span className="min-w-0"><span className="block font-bold leading-snug">{t(marketName(r.id))}</span>{nowCell}</span>
              </span>
              {o ? (
                <>
                  <span className="flex flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
                    <span className="flex items-center gap-2 max-sm:flex-row-reverse">{o.reached ? <ReachedBadge hit={o.reached} /> : <><DirectionBadge side={o.side} solid /> <span className="text-xs text-mute">{t(HOLD[o.tf])}</span></>}</span>
                    <span className="text-xs text-mute sm:hidden">
                      {t(l("from", "من"))} {o.entry == null ? <Lock size={12} className="inline" aria-label={t(l("locked", "مقفول"))} /> : <bdi dir="ltr" className="num text-sm font-bold text-white">{fmtPx(o.entry)}</bdi>}
                    </span>
                  </span>
                  {level(l("Entry", "الدخول"), o.entry, "text-white")}
                  {level(l("Stop", "الوقف"), o.stop, "text-rose-300")}
                  {level(l("Target", "الهدف"), o.target, "text-emerald-300")}
                </>
              ) : (
                <>
                  <span className="flex flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
                    {total ? <DirectionBadge side={r.lean.side} /> : <SignalBadge s="WAIT" />}
                  </span>
                  <span className="hidden text-xs text-mute sm:col-span-3 sm:block">
                    {total ? t(l(`${Math.max(r.lean.buys, r.lean.sells)} of ${total} tested indicators${r.lean.side ? " agree" : " on one side"}. No full trade yet.`, `${Math.max(r.lean.buys, r.lean.sells)} من ${total} مؤشر مختبر ${r.lean.side ? "متفقين" : "بجهة وحدة"}. لسا ما في صفقة كاملة.`)) : t(WHY_SHORT[r.why ?? "nothing"] ?? WHY[r.why ?? "nothing"] ?? WHY.nothing)}
                  </span>
                </>
              )}
            </span>
          ))}
        </span>
        <ChevronDown size={18} className={`shrink-0 text-mute transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="animate-fade-in grid items-start gap-3 bg-ink/40 p-3 sm:p-5 lg:grid-cols-2">
          {r.opps.map((o) => <OpportunityCard key={o.id} o={o} embedded />)}
          <LeanDetail r={r} />
          {r.more.length > 0 && (
            <p className="text-sm leading-relaxed text-mute lg:col-span-2">
              {t(l("An older one is still being followed:", "في وحدة أقدم لسا منتابعها:"))}{" "}
              {r.more.map((o) => <Link key={o.id} to={`/opportunities#o${o.id}`} className="me-3 font-semibold text-aq-light">{o.side === 1 ? t(l("Buy", "شراء")) : t(l("Sell", "بيع"))} · {t(CHART[o.tf])}</Link>)}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

/** Every market with buy or sell and its price, in the visitor's own trading style only. Published opportunities come first. */
export function SummaryBoard({ className = "" }: { className?: string }) {
  const { t, lang } = useI18n();
  const { data, failed } = useApi<Summary>("/api/summary", 60_000);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const style = useStyle();
  const rows = data?.[style].filter((r) => filter === "all" || sidesOf(r).includes(Number(filter))) ?? [];
  return (
    <section id="summary" className={`wrap scroll-mt-24 ${className}`}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <StyleSwitch className="mb-4" />
          <h2 className="text-2xl font-extrabold sm:text-3xl">{t(l("Buy or sell, right now", "شراء ولا بيع، هلق"))} <span className="text-aq-light">· {t(STYLE_NAME[style])}</span></h2>
          <p className="mt-1 text-sm text-mute">{t(l("Tap a market for its entry, stop, target and indicators.", "اضغط على السوق لتشوف الدخول والوقف والهدف والمؤشرات."))}</p>
        </div>
        <div role="group" aria-label={t(l("Show", "عرض"))} className="flex gap-1.5">
          {FILTERS.map(([k, name]) => (
            <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={`min-h-[40px] rounded-xl border px-4 text-sm font-bold ${filter === k ? "border-aq bg-aq/15" : "border-ink-line text-mute hover:text-white"}`}>{t(name)}</button>
          ))}
        </div>
      </div>
      {data && <NoScalps rows={data[style]} className="mb-3" />}
      {data && <OtherStyle count={(s) => data[s].filter((r) => r.opps.some((o) => !o.reached)).length} onPick={() => setFilter("all")} className="mb-3" />}
      {!data ? (
        failed ? <p className="text-sm text-mute">{t(LOAD_FAILED)}</p> : <Loading />
      ) : (
        <div className="overflow-hidden rounded-[14px] border border-ink-line bg-ink-2">
          <div className="hidden border-b border-ink-line px-5 py-2.5 text-xs font-semibold text-mute sm:flex sm:gap-3">
            <div className={`grid flex-1 gap-x-3 ${COLS}`}>
              <span>{t(l("Market", "السوق"))}</span><span>{t(l("Signal", "التوصية"))}</span><span>{t(l("Entry", "الدخول"))}</span><span>{t(l("Stop", "الوقف"))}</span><span>{t(l("Target", "الهدف"))}</span>
            </div>
            <span className="w-[18px]" />
          </div>
          <ul className="divide-y divide-ink-line">
            {rows.map((r, i) => <MarketRow key={r.id} r={r} tour={i === 0} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />)}
            {!rows.length && <li className="py-6 text-center text-sm text-mute">{t(l("Nothing here right now.", "ما في شي هلق."))}</li>}
          </ul>
        </div>
      )}
      <p className="mt-3 text-xs leading-relaxed text-mute">
        <b className="text-white">{t(l("Filled colour", "اللون المليان"))}</b> {t(l("is a full trade with an entry, a stop and a target.", "صفقة كاملة فيها دخول ووقف وهدف."))}{" "}
        <b className="text-white">{t(l("Outline", "الإطار الفاضي"))}</b> {t(l("is only where most tested indicators point. General signals, not personal advice.", "بس وين أغلب المؤشرات المختبرة. إشارات عامة، مو نصيحة شخصية."))}
        {data && checkedAt(data, style) && <> {t(l("Last check:", "آخر فحص:"))} {fmtWhen(checkedAt(data, style)!, lang)}</>}
      </p>
    </section>
  );
}
