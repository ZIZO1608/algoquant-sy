import { ArrowRight, Clock3, TrendingUp } from "lucide-react";
import { GlideThumb } from "../../components/GlideThumb";
import { l, useI18n, type L } from "../../lib/i18n";
import { setStyle, STYLE_NAME, STYLES, useStyle, type Style } from "../../lib/style";

// The one choice the whole trading site follows (lib/style.ts): big cards where it is asked, a small switch on every
// page that changes with it, so nobody wonders why a list looks different.

const ICON = { day: Clock3, swing: TrendingUp } as const;
const NOTE: Record<Style, L> = {
  day: l("Quick trades that end within the day", "صفقات سريعة بتخلص بنفس اليوم"),
  swing: l("Trades that take days to weeks", "صفقات بتاخد من أيام لأسابيع"),
};

export function StylePicker({ note = NOTE, className = "" }: { note?: Record<Style, L>; className?: string }) {
  const { t } = useI18n();
  const style = useStyle();
  return (
    <div data-tour="trade-style" role="group" aria-label={t(l("What kind of trader are you?", "شو نوع تداولك؟"))} className={`grid grid-cols-2 gap-2.5 sm:gap-3 ${className}`}>
      {STYLES.map((s) => {
        const Icon = ICON[s];
        const on = s === style;
        return (
          <button key={s} type="button" aria-pressed={on} onClick={() => setStyle(s)} className={`flex flex-col gap-2 rounded-[14px] border-2 p-3 text-start transition-colors sm:flex-row sm:items-center sm:gap-4 sm:p-4 ${on ? "border-aq bg-aq/20" : "border-ink-line bg-ink-2 hover:border-aq/50"}`}>
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl sm:h-12 sm:w-12 ${on ? "bg-aq text-white" : "bg-white/5 text-mute"}`}><Icon size={20} aria-hidden /></span>
            <span className="min-w-0">
              <b className={`block text-base leading-snug sm:text-xl ${on ? "text-white" : "text-[#c4d4ea]"}`}>{t(STYLE_NAME[s])}</b>
              <span className="mt-0.5 block text-xs leading-snug text-mute sm:text-sm">{t(note[s])}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The same choice, small. `onPick` runs on a tap, for a page that also keeps something of the old style in its address. */
export function StyleSwitch({ onPick, className = "" }: { onPick?: (s: Style) => void; className?: string }) {
  const { t } = useI18n();
  const style = useStyle();
  return (
    <div role="group" aria-label={t(l("Trading style", "نمط التداول"))} className={`relative flex w-fit max-w-full rounded-xl border border-ink-line bg-ink-2 p-1 text-sm ${className}`}>
      <GlideThumb on={style} className="rounded-lg bg-aq" />
      {STYLES.map((s) => {
        const Icon = ICON[s];
        return (
          <button key={s} type="button" aria-pressed={style === s} onClick={() => { setStyle(s); onPick?.(s); }} className={`relative flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg px-3 font-bold transition-colors sm:px-4 ${style === s ? "text-white" : "text-mute hover:text-white"}`}>
            <Icon size={15} aria-hidden /> {t(STYLE_NAME[s])}
          </button>
        );
      })}
    </div>
  );
}

const TRADE: Record<Style, string> = { day: "day trade", swing: "long-term trade" };
const arMarkets = (n: number) => (n === 1 ? "سوق واحد" : n === 2 ? "سوقين" : n <= 10 ? `${n} أسواق` : `${n} سوق`);

/**
 * One line next to a list with one trade or none: the other style has some. Without it a visitor on the default style
 * thinks the whole site is empty. `count`: markets with an open trade in a style.
 */
export function OtherStyle({ count, onPick, className = "" }: { count: (s: Style) => number; onPick?: () => void; className?: string }) {
  const { t } = useI18n();
  const style = useStyle();
  const other: Style = style === "day" ? "swing" : "day";
  const [here, there] = [count(style), count(other)];
  if (here > 1 || !there) return null;
  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-aq/40 bg-aq/10 px-4 py-3 ${className}`}>
      <p className="min-w-0 text-sm leading-relaxed text-[#c4d4ea]">
        {t(here ? l(`Only one ${TRADE[style]} right now.`, `هلق في صفقة وحدة بس بـ«${STYLE_NAME[style].ar}».`) : l(`No ${TRADE[style]} right now.`, `هلق ما في صفقات بـ«${STYLE_NAME[style].ar}».`))}{" "}
        <b className="text-white">{t(l(`${STYLE_NAME[other].en} has trades on ${there} ${there === 1 ? "market" : "markets"}.`, `وفي صفقات «${STYLE_NAME[other].ar}» على ${arMarkets(there)}.`))}</b>
      </p>
      <button type="button" onClick={() => { setStyle(other); onPick?.(); }} className="btn-primary shrink-0 px-4 text-sm">{t(l("Show them", "شوفهم"))} <ArrowRight size={15} className="rtl:rotate-180" /></button>
    </div>
  );
}
