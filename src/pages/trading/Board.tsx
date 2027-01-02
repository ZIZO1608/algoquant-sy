import { Calculator, Check, ChevronDown, Minus, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { type Tf } from "../../content/indicators";
import { checksOf, REGIME, type Regime } from "../../content/regimes";
import { l, useI18n, type L } from "../../lib/i18n";
import { CHART, type Style } from "../../lib/style";
import { SPECS } from "../../lib/sizing";
import { calculatorLink } from "./calculatorLink";
import { hasLevels } from "./Access";
import type { Opportunity } from "./OpportunityCard";

export type Checks = { fresh?: boolean; enough?: boolean; trades?: number; outOfSample?: boolean; costs?: boolean; cost?: number; suitable?: boolean; regime?: Regime["id"] | null; /** a scalp: the same checks, measured its own way */ scalp?: boolean };
export type Signal = "BUY" | "SELL" | "WAIT" | "DATA";
export type BoardRow = {
  id: string; asOf: string | null; lastBar: number | null; last: number | null;
  dataStatus: "ready" | "stale" | "closed" | "unavailable"; chg: number | null; spark: number[]; signal: Signal; why: string | null; cost: number;
  regime: Regime | null; tfs: { tf: Tf; regime: Regime | null; good: number; buys: number; sells: number }[];
  held: { side: 1 | -1; why: string; tf: Tf; checks: Checks }[]; opp: Opportunity | null;
};
export type Board = { mode: Style; tfs: Tf[]; updatedAt: string | null; rows: BoardRow[] };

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
/** The price is already at the stop or the target of a trade that the next check will close. */
export function ReachedBadge({ hit }: { hit: "stop" | "target" }) {
  const { t } = useI18n();
  return <span className={`inline-flex items-center whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-bold ${hit === "stop" ? "border-rose-400/60 text-rose-300" : "border-emerald-400/60 text-emerald-300"}`}>{t(hit === "stop" ? l("Hit the stop", "ضربت الوقف") : l("Reached the target", "وصلت الهدف"))}</span>;
}
/** Where the tested settings of a row point, by the same rule as the server's leanSide(). */
export function leanOf(r: BoardRow): 1 | -1 | 0 {
  const buys = r.tfs.reduce((n, x) => n + x.buys, 0);
  const sells = r.tfs.reduce((n, x) => n + x.sells, 0);
  return buys + sells && Math.max(buys, sells) / (buys + sells) >= 0.6 ? (buys > sells ? 1 : -1) : 0;
}
/** The side a row shows, whether it is a full trade or only the indicators. */
export const sideOf = (r: BoardRow): 1 | -1 | 0 => r.opp?.side ?? (r.signal === "DATA" ? 0 : leanOf(r));
export const RowBadge = ({ r }: { r: BoardRow }) => (r.opp?.reached ? <ReachedBadge hit={r.opp.reached} /> : r.opp ? <DirectionBadge side={r.opp.side} solid /> : r.signal === "DATA" ? <SignalBadge s="DATA" /> : !r.tfs.some((x) => x.good) ? <SignalBadge s="WAIT" /> : <DirectionBadge side={leanOf(r)} />);

/** The five checks an opportunity passed. Older opportunities, from before the checks, show nothing. */
export function CheckList({ c }: { c: Checks }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (c.fresh === undefined) return null;
  const CHECKS = checksOf(c.scalp);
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

/** Opens the risk calculator with this trade's prices. Nothing once the levels are locked. */
export function SizeButton({ o, className = "" }: { o: Opportunity; className?: string }) {
  const { t } = useI18n();
  if (!SPECS[o.symbol] || !hasLevels(o)) return null;
  return <Link to={calculatorLink(o, o.checks?.cost)} className={`btn-ghost px-3 ${className}`}><Calculator size={16} /> {t(l("Calculate your risk", "احسب مخاطرتك"))}</Link>;
}

/** The state of a market on each chart of a style, and how many tested settings say what there. */
export function StateDetail({ r }: { r: BoardRow }) {
  const { t } = useI18n();
  return (
    <ul className="space-y-2 text-xs text-mute">
      {r.tfs.map((x) => (
        <li key={x.tf} className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-white">{t(CHART[x.tf])}</span>
          <RegimeChip r={x.regime} small />
          {x.good > 0 ? (
            <span>{t(l(`${x.good} tested settings: ${x.buys} buy, ${x.sells} sell`, `${x.good} إعدادات مختبرة: ${x.buys} شراء، ${x.sells} بيع`))}</span>
          ) : (
            <span className="inline-flex items-center gap-1"><Minus size={12} /> {t(l("no setting passed", "ولا إعداد نجح"))}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
