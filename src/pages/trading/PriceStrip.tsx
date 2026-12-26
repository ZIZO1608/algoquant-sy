import { Link } from "react-router-dom";
import { l, useI18n } from "../../lib/i18n";
import { changePct, fmtPrice, MARKETS, useMarket } from "../../lib/market";
import { Change } from "./MarketHero";

const SHOWN = MARKETS.filter((m) => m.study);

/** The moving line of live prices at the top of the home page. It stops under the mouse; with motion off it scrolls by hand. */
export function PriceStrip() {
  const { t } = useI18n();
  const { tickers } = useMarket();
  // two copies, so the line can start again without a gap; only the first one is read out or reached with Tab
  const row = (copy: boolean) => (
    <ul className={`flex shrink-0 ${copy ? "motion-reduce:hidden" : ""}`} aria-hidden={copy || undefined}>
      {SHOWN.map((m) => {
        const tk = tickers[m.pair];
        return (
          <li key={m.pair} className="shrink-0">
            <Link to="/markets" tabIndex={copy ? -1 : undefined} className="flex h-[46px] items-center gap-2 px-5 text-sm hover:bg-white/5">
              <span className="font-semibold text-white">{m.label}</span>
              <span className="num text-[#c4d4ea]">{tk ? fmtPrice(tk.p, m.digits) : "–"}</span>
              <Change v={changePct(tk)} className="inline-block min-w-[3.75rem] text-xs" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
  return (
    <nav aria-label={t(l("Live prices", "الأسعار المباشرة"))} dir="ltr" className="group h-[46px] overflow-hidden motion-reduce:overflow-x-auto">
      <div className="flex w-max animate-strip group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused] motion-reduce:animate-none">
        {row(false)}
        {row(true)}
      </div>
    </nav>
  );
}
