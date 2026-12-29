import { Calculator, Check, ChevronDown, Minus, X } from "lucide-react";
import { useState } from "react";
import { MarketIcon } from "../../components/MarketIcon";
import { Select } from "../../components/Select";
import { TF_LABEL, type Tf } from "../../content/indicators";
import { CHECKS, REGIME, WHY, WHY_SHORT, type Regime } from "../../content/regimes";
import { l, useI18n, type L } from "../../lib/i18n";
import { favFirst, useDesk } from "../../lib/my";
import { positionSize, SPECS } from "../../lib/sizing";
import { Dialog, fmtPx, Loading, LOAD_FAILED, marketName, useApi } from "./bits";
import { hasLevels, type WithLevels } from "./Access";
import type { Opportunity } from "./Opportunities";

export type Checks = { fresh?: boolean; enough?: boolean; trades?: number; outOfSample?: boolean; costs?: boolean; cost?: number; suitable?: boolean; regime?: Regime["id"] | null };
export type Signal = "BUY" | "SELL" | "WAIT" | "DATA";
export type BoardRow = {
  id: string; asOf: string | null; lastBar: number | null; last: number | null;
  dataStatus: "ready" | "stale" | "closed" | "unavailable"; chg: number | null; spark: number[]; signal: Signal; why: string | null; cost: number;
  regime: Regime | null; tfs: { tf: Tf; regime: Regime | null; good: number; buys: number; sells: number }[];
  held: { side: 1 | -1; why: string; tf: Tf; checks: Checks }[]; opp: Opportunity | null;
};
export type Board = { mode: "day" | "swing"; tfs: Tf[]; updatedAt: string | null; rows: BoardRow[] };
export type Mode = "both" | "day" | "swing";

export const MODE_NAME: Record<Mode, L> = {
  both: l("Compare both", "مقارنة النمطين"),
  day: l("Day trading", "تداول يومي"),
  swing: l("Longer trades", "صفقات ممتدة"),
};
export const MODE_TFS: Record<"day" | "swing", Tf[]> = { day: ["H1"], swing: ["H4", "D1"] };

export function RegimeChip({ r, small }: { r: Regime | null | undefined; small?: boolean }) {
  const { t } = useI18n();
  if (!r) return <span className="text-xs text-mute">–</span>;
  const g = REGIME[r.id];
  return <span title={t(g.short)} className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 font-semibold ${small ? "py-0.5 text-[11px]" : "py-1 text-xs"} ${g.chip}`}>{t(g.name)}</span>;
}

const SIGNAL: Record<Signal, { name: L; c: string }> = {
  BUY: { name: l("Buy", "شراء"), c: "border-emerald-400/50 bg-emerald-400/15 text-emerald-300" },
  SELL: { name: l("Sell", "بيع"), c: "border-rose-400/50 bg-rose-400/15 text-rose-300" },
  WAIT: { name: l("Wait", "انتظار"), c: "border-white/15 bg-white/5 text-[#c4d4ea]" },
  DATA: { name: l("Not enough data", "بيانات غير كافية"), c: "border-amber-400/40 bg-amber-400/10 text-amber-300" },
};
export function SignalBadge({ s }: { s: Signal }) {
  const { t } = useI18n();
  return <span className={`inline-flex items-center whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-bold ${SIGNAL[s].c}`}>{t(SIGNAL[s].name)}</span>;
}

/** Buy or sell. Filled: a full trade. Outline: only where most tested indicators point (0 = they are split). */
export function DirectionBadge({ side, solid }: { side: 1 | -1 | 0; solid?: boolean }) {
  const { t } = useI18n();
  const c = !side ? "border-white/15 text-[#c4d4ea]" : side === 1 ? (solid ? "border-emerald-400 bg-emerald-400 text-ink" : "border-emerald-400/60 text-emerald-300") : solid ? "border-rose-400 bg-rose-400 text-ink" : "border-rose-400/60 text-rose-300";
  const name = !side ? l("Indicators split", "المؤشرات منقسمة") : solid ? (side === 1 ? l("Buy", "شراء") : l("Sell", "بيع")) : side === 1 ? l("Indicators: buy", "المؤشرات: شراء") : l("Indicators: sell", "المؤشرات: بيع");
  return <span className={`inline-flex items-center whitespace-nowrap rounded-lg border px-2.5 py-1 font-bold ${solid ? "text-sm" : "text-xs"} ${c}`}>{t(name)}</span>;
}
/** Where the tested settings of a row point, by the same rule as the server's leanSide(). */
export function leanOf(r: BoardRow): 1 | -1 | 0 {
  const buys = r.tfs.reduce((n, x) => n + x.buys, 0);
  const sells = r.tfs.reduce((n, x) => n + x.sells, 0);
  return buys + sells && Math.max(buys, sells) / (buys + sells) >= 0.6 ? (buys > sells ? 1 : -1) : 0;
}
/** The side a row shows, whether it is a full trade or only the indicators. */
export const sideOf = (r: BoardRow): 1 | -1 | 0 => r.opp?.side ?? (r.signal === "DATA" ? 0 : leanOf(r));
export const RowBadge = ({ r }: { r: BoardRow }) => (r.opp ? <DirectionBadge side={r.opp.side} solid /> : r.signal === "DATA" ? <SignalBadge s="DATA" /> : <DirectionBadge side={leanOf(r)} />);

/** The five checks an opportunity passed. Older opportunities, from before the checks, show nothing. */
export function CheckList({ c }: { c: Checks }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (c.fresh === undefined) return null;
  const passed = CHECKS.filter((k) => c[k.k]).length;
  return (
    <div className="mt-4 border-t border-ink-line pt-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-[44px] w-full items-center justify-between gap-2 text-start text-sm font-semibold">
        <span className="flex items-center gap-2">
          <span className="flex gap-0.5" aria-hidden>{CHECKS.map((k) => <span key={k.k} className={`h-2 w-2 rounded-full ${c[k.k] ? "bg-emerald-400" : "bg-rose-400"}`} />)}</span>
          {t(l(`Passed ${passed} of 5 checks`, `اجتازت ${passed} من 5 فحوصات`))}
        </span>
        <ChevronDown size={16} className={`shrink-0 text-mute transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul className="animate-fade-in space-y-2.5 pb-1 pt-1 text-sm">
          {CHECKS.map((k) => (
            <li key={k.k} className="flex gap-2">
              {c[k.k] ? <Check size={16} className="mt-0.5 shrink-0 text-emerald-300" aria-label={t(l("passed", "ناجح"))} /> : <X size={16} className="mt-0.5 shrink-0 text-rose-300" aria-label={t(l("failed", "ما نجح"))} />}
              <span>
                <b className="font-semibold">{t(k.name)}</b>
                {k.k === "suitable" && c.regime && <> · <RegimeChip r={{ id: c.regime } as Regime} small /></>}
                <span className="block text-xs leading-relaxed text-mute">
                  {t(k.text)}
                  {k.k === "enough" && c.trades ? ` ${t(l(`(at least ${c.trades})`, `(${c.trades} على الأقل)`))}` : ""}
                  {k.k === "costs" && c.cost ? <> <bdi dir="ltr">({c.cost}%)</bdi></> : null}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const SAVED = "aq_size";
export type SizeSettings = { capital: number; risk: number; leverage: number };
/** The calculator's last values, shared by the home board and every size dialog. */
export function savedSize(): SizeSettings {
  try {
    const v = JSON.parse(localStorage.getItem(SAVED) || "null");
    if (v && [v.capital, v.risk, v.leverage].every((x) => typeof x === "number" && Number.isFinite(x))) return v;
  } catch {
    /* storage blocked or broken */
  }
  return { capital: 1000, risk: 1, leverage: 100 };
}
export function storeSize(v: SizeSettings) {
  try {
    localStorage.setItem(SAVED, JSON.stringify(v));
  } catch {
    /* not saved, still works */
  }
}
const usd = (v: number) => `$${v.toLocaleString("en-US", { maximumFractionDigits: v < 100 ? 2 : 0, minimumFractionDigits: v < 100 ? 2 : 0 })}`;

/** How big a trade would be, so hitting the stop loses only the share of the account the visitor chose. */
export function SizeDialog({ o, cost, onClose }: { o: WithLevels; cost?: number; onClose: () => void }) {
  const { t } = useI18n();
  const [v, setV] = useState(savedSize);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => {
    const next = { ...v, [k]: Number(e.target.value) };
    setV(next);
    storeSize(next);
  };
  const s = positionSize(o.symbol, o.entry, o.stop, v.capital, v.risk, v.leverage, cost ?? o.checks?.cost ?? 0);
  const spec = SPECS[o.symbol];
  const row = (k: L, val: string, c = "") => (
    <div className="flex justify-between gap-4 border-b border-ink-line py-2.5 text-sm"><dt className="text-mute">{t(k)}</dt><dd dir="ltr" className={`num font-semibold ${c}`}>{val}</dd></div>
  );
  const input = "mt-1 w-full rounded-xl border border-ink-line bg-ink px-3 py-2.5 text-base outline-none focus:border-aq";
  return (
    <Dialog title={`${t(l("Trade size", "حجم الصفقة"))} · ${t(marketName(o.symbol))}`} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">{t(l("Account (USD)", "رأس المال (دولار)"))}<input type="number" inputMode="decimal" min={1} dir="ltr" value={v.capital} onChange={set("capital")} className={input} /></label>
        <label className="text-sm">{t(l("Risk per trade %", "المخاطرة بالصفقة %"))}<input type="number" inputMode="decimal" min={0.1} max={5} step={0.1} dir="ltr" value={v.risk} onChange={set("risk")} className={input} /></label>
        <label className="col-span-2 text-sm">{t(l("Leverage", "الرافعة"))}
          <Select value={String(v.leverage)} onChange={(value) => set("leverage")({ target: { value } })} className={input} options={[10, 30, 50, 100, 200, 500].map((x) => ({ value: String(x), label: `1:${x}` }))} />
        </label>
      </div>
      {v.risk > 2 && <p className="mt-2 text-xs text-amber-300">{t(l("More than 2% a trade is a lot: a few losses in a row hurt badly.", "أكتر من 2% بالصفقة كتير: كم خسارة ورا بعض بيوجعوا كتير."))}</p>}
      {!s ? (
        <p className="mt-4 text-sm text-rose-300">{t(l("Enter an account size above 0 and a risk between 0.1% and 100%.", "حط رأس مال أكبر من 0 ومخاطرة بين 0.1% و100%."))}</p>
      ) : (
        <>
          <dl className="mt-4">
            {row(l("You accept to lose", "مستعد تخسر"), usd(s.budget))}
            {row(l("Stop distance", "مسافة الوقف"), `${fmtPx(Math.abs(o.entry - o.stop))} (${((Math.abs(o.entry - o.stop) / o.entry) * 100).toFixed(2)}%)`)}
            {row(l("Size", "الحجم"), s.lots > 0 ? `${s.lots.toFixed(2)} lot` : "—", s.lots > 0 ? "text-aq-light text-base" : "")}
            {s.lots > 0 && row(l("Real risk at this size", "المخاطرة الفعلية بهالحجم"), usd(s.risk))}
            {s.lots > 0 && row(l("Trade value", "قيمة الصفقة"), usd(s.notional))}
            {s.lots > 0 && s.margin != null && row(l("Margin needed", "الهامش المحجوز"), usd(s.margin), s.margin > v.capital ? "text-rose-300" : "")}
            {s.lots > 0 && s.spread > 0 && row(l("Typical spread cost", "تكلفة السبريد المعتادة"), usd(s.spread))}
          </dl>
          {s.lots === 0 && <p className="mt-3 text-sm leading-relaxed text-amber-300">{t(l(`Even the smallest size (0.01 lot) would risk ${usd(s.minRisk)}, more than you chose. Skip this one, or use a bigger account.`, `حتى أصغر حجم (0.01 لوت) بيخاطر بـ ${usd(s.minRisk)}، أكتر من اللي اخترته. فوّتها، أو استعمل حساب أكبر.`))}</p>}
          {s.margin != null && s.margin > v.capital && <p className="mt-3 text-sm text-rose-300">{t(l("The margin is more than the account: the broker would refuse it.", "الهامش أكبر من الحساب: الوسيط رح يرفضها."))}</p>}
        </>
      )}
      <p className="mt-4 text-xs leading-relaxed text-mute">
        {t(l(
          `Assumes a standard contract (1 lot = ${spec?.contract.toLocaleString("en-US")} ${spec?.unit}) and a USD account. Contract sizes differ between brokers, indices most of all: check your broker's contract specification. Margin isn't the most you can lose, and a stop can fill at a worse price in a fast market.`,
          `محسوبة على عقد قياسي (1 لوت = ${spec?.contract.toLocaleString("en-US")} ${spec?.unit}) وحساب بالدولار. حجم العقد بيختلف بين الوسطاء، وخاصة بالمؤشرات: شيك مواصفات العقد عند الوسيط تبعك. الهامش مو أقصى خسارة، والوقف ممكن يتنفذ بسعر أسوأ لما السوق سريع.`,
        ))}
      </p>
    </Dialog>
  );
}

export function SizeButton({ o }: { o: Opportunity }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const lv = hasLevels(o) ? o : null;
  if (!SPECS[o.symbol] || !lv) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={t(l("Trade size", "حجم الصفقة"))} title={t(l("Trade size", "حجم الصفقة"))} className="btn-ghost px-3"><Calculator size={16} /></button>
      {open && <SizeDialog o={lv} onClose={() => setOpen(false)} />}
    </>
  );
}

/** One market's decision in one style: the badge, and why in a few words. */
function Cell({ r }: { r: BoardRow }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <RowBadge r={r} />
        <RegimeChip r={r.regime} small />
      </div>
      {r.opp ? (
        <a href={`#o${r.opp.id}`} className="text-xs font-semibold text-aq-light">{t(TF_LABEL[r.opp.tf])} · {t(l("see the levels", "شوف المستويات"))}</a>
      ) : (
        r.why && <span title={t(WHY[r.why] ?? WHY.quiet)} className="text-xs leading-snug text-mute">{t(WHY_SHORT[r.why] ?? WHY_SHORT.quiet)}</span>
      )}
    </div>
  );
}

/** Every market, and what each trading style says about it right now. */
export function MarketBoard({ mode }: { mode: Mode }) {
  const { t } = useI18n();
  const day = useApi<Board>("/api/board?mode=day", 120_000);
  const swing = useApi<Board>("/api/board?mode=swing", 120_000);
  const [open, setOpen] = useState<string | null>(null);
  const { favorites } = useDesk();
  const boards = (mode === "both" ? [day, swing] : mode === "day" ? [day] : [swing]).map((b) => b.data);
  const failed = (mode !== "swing" && day.failed) || (mode !== "day" && swing.failed);
  if (boards.some((b) => !b)) return failed ? <p className="text-sm text-mute">{t(LOAD_FAILED)}</p> : <Loading />;
  const list = boards as Board[];
  const starred = (id: string) => favorites.includes(`market:${id}`) || list.some((b) => b.rows.some((r) => r.id === id && r.opp && favorites.includes(`opportunity:${r.opp.id}`)));
  const ids = favFirst(list[0].rows.map((r) => r.id), starred);
  return (
    <div className="overflow-hidden rounded-[14px] border border-ink-line bg-ink-2">
      <div className={`hidden gap-3 border-b border-ink-line px-4 py-2.5 text-xs font-semibold text-mute sm:grid ${list.length === 2 ? "grid-cols-[1.1fr_1fr_1fr_auto]" : "grid-cols-[1.1fr_2fr_auto]"}`}>
        <span>{t(l("Market", "السوق"))}</span>
        {list.map((b) => <span key={b.mode}>{t(MODE_NAME[b.mode])} <bdi dir="ltr" className="font-normal">({b.tfs.join(" · ")})</bdi></span>)}
        <span className="w-8" />
      </div>
      <ul className="divide-y divide-ink-line">
        {ids.map((id, at) => {
          const rows = list.map((b) => b.rows.find((r) => r.id === id)!);
          const expanded = open === id;
          return (
            <li key={id} data-tour={at === 0 ? "board-row" : undefined}>
              <div className={`grid items-center gap-3 px-4 py-3 ${list.length === 2 ? "grid-cols-2 sm:grid-cols-[1.1fr_1fr_1fr_auto]" : "grid-cols-[1fr_auto] sm:grid-cols-[1.1fr_2fr_auto]"}`}>
                <div className={`min-w-0 ${list.length === 2 ? "col-span-2 sm:col-span-1" : ""}`}>
                  <p className="flex items-center gap-2 font-semibold"><MarketIcon id={id} /> {t(marketName(id))}</p>
                  {rows[0].last != null && <p dir="ltr" className="num text-xs text-mute rtl:text-right">{fmtPx(rows[0].last)}</p>}
                </div>
                {rows.map((r, i) => (
                  <div key={i}>
                    {list.length === 2 && <p className="mb-1 text-[11px] text-mute sm:hidden">{t(MODE_NAME[list[i].mode])}</p>}
                    <Cell r={r} />
                  </div>
                ))}
                <button type="button" aria-expanded={expanded} aria-label={t(l("Why?", "ليش؟"))} onClick={() => setOpen(expanded ? null : id)} className={`grid h-9 w-9 place-items-center justify-self-end rounded-lg text-mute hover:bg-white/5 hover:text-white ${list.length === 2 ? "col-start-2 row-start-1 sm:col-start-auto sm:row-start-auto" : ""}`}>
                  <ChevronDown size={16} className={`transition-transform ${expanded ? "rotate-180" : ""}`} />
                </button>
              </div>
              {expanded && (
                <div className="animate-fade-in grid gap-3 px-4 pb-4 sm:grid-cols-2">
                  {rows.map((r, i) => (
                    <div key={i} className="rounded-xl border border-ink-line bg-ink/60 p-3 text-sm">
                      <p className="mb-2 text-xs font-semibold text-mute">{t(MODE_NAME[list[i].mode])}</p>
                      <p className="leading-relaxed text-[#c4d4ea]">{r.opp ? t(l("An opportunity is open: see its card above for the levels and the checks.", "في فرصة مفتوحة: شوف بطاقتها فوق للمستويات والفحوصات.")) : t(WHY[r.why ?? "quiet"] ?? WHY.quiet)}</p>
                      <ul className="mt-3 space-y-1.5 text-xs text-mute">
                        {r.tfs.map((x) => (
                          <li key={x.tf} className="flex flex-wrap items-center gap-2">
                            <bdi dir="ltr" className="w-7 font-semibold text-white">{x.tf}</bdi>
                            <RegimeChip r={x.regime} small />
                            {x.good > 0 ? (
                              <span>{t(l(`${x.good} tested settings: ${x.buys} buy, ${x.sells} sell`, `${x.good} إعدادات مختبرة: ${x.buys} شراء، ${x.sells} بيع`))}</span>
                            ) : (
                              <span className="inline-flex items-center gap-1"><Minus size={12} /> {t(l("no setting passed", "ولا إعداد نجح"))}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
