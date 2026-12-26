import { useEffect, useRef, useState } from "react";
import { l, useI18n, type L } from "../../lib/i18n";
import { candles, changePct, fmtCompact, fmtPrice, MARKETS, useMarket, type Market } from "../../lib/market";
import { Change, STATUS } from "./MarketHero";

/** Where each price comes from. Orbex first (`pairs` null: whatever it is sending now), then what covers the rest. */
const SOURCES: { pairs: readonly string[] | null; text: L }[] = [
  { pairs: null, text: l("From Orbex, live while the market is open, change since the previous close:", "من Orbex، مباشر طول ما السوق فاتح، والتغيّر من الإغلاق اللي قبله:") },
  { pairs: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "BNBUSDT", "PAXGUSDT"], text: l("From Binance, every second, change over 24 hours:", "من Binance، كل ثانية، والتغيّر خلال 24 ساعة:") },
  { pairs: ["XAU", "XAG"], text: l("From gold-api.com, every 15 seconds; the 24h figures appear once a full day has been recorded:", "من gold-api.com، كل 15 ثانية؛ أرقام الـ24 ساعة بتظهر بعد ما يتسجّل يوم كامل:") },
  { pairs: ["EURUSD", "GBPUSD", "USDJPY", "US500", "NAS100", "US30"], text: l("From Yahoo Finance, every 15 seconds, change since the previous close:", "من Yahoo Finance، كل 15 ثانية، والتغيّر من إغلاق امبارح:") },
  { pairs: ["USOIL"], text: l("From Yahoo Finance, a futures price about 10 minutes behind:", "من Yahoo Finance، سعر عقد آجل متأخر شي 10 دقايق:") },
];

/** Price that briefly turns green or red when it moves. */
function FlashPrice({ value, digits }: { value: number; digits: number }) {
  const prev = useRef(value);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  useEffect(() => {
    if (value === prev.current) return;
    setFlash(value > prev.current ? "up" : "down");
    prev.current = value;
    const id = setTimeout(() => setFlash(null), 600);
    return () => clearTimeout(id);
  }, [value]);
  return (
    <span className={`num transition-colors duration-300 ${flash === "up" ? "text-emerald-300" : flash === "down" ? "text-rose-300" : "text-white"}`}>
      {fmtPrice(value, digits)}
    </span>
  );
}

/** Next to a market that isn't trading now. */
export function ClosedTag() {
  const { t } = useI18n();
  return <span className="inline-block rounded-md border border-amber-400/30 bg-amber-400/10 px-1.5 text-[11px] font-semibold leading-[18px] text-amber-300">{t(l("Closed", "مسكّر"))}</span>;
}

/** The last two hours of closes as a small line. */
function Spark({ pair }: { pair: string }) {
  const data = (candles.get(pair) ?? []).map((c) => c.c);
  if (data.length < 2) return <span className="block h-7 w-24" />;
  const lo = Math.min(...data);
  const hi = Math.max(...data);
  const pts = data.map((v, i) => `${((i / (data.length - 1)) * 96).toFixed(1)},${(26 - ((v - lo) / (hi - lo || 1)) * 24).toFixed(1)}`).join(" ");
  const up = data[data.length - 1] >= data[0];
  return (
    <svg viewBox="0 0 96 28" className="h-7 w-24" aria-hidden>
      <polyline points={pts} fill="none" stroke={up ? "#34d399" : "#fb7185"} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Every market we follow, live: price, 24h change, high, low, volume and a two-hour line.
 * Picking a row shows that market on the big chart below.
 */
export function LiveBoard({ selected, onPick }: { selected: string; onPick: (m: Market) => void }) {
  const { t } = useI18n();
  const { status, tickers, feed, closed } = useMarket();
  const st = STATUS[status];

  // biggest move up and down over 24h, among markets whose change is known
  const moves = MARKETS.map((m) => ({ m, ch: changePct(tickers[m.pair]) })).filter((x): x is { m: Market; ch: number } => x.ch !== null);
  // a "gainer" has to be up and a "loser" down: on a day when everything falls there is no top gainer
  const top = moves.length ? moves.reduce((a, b) => (b.ch > a.ch ? b : a)) : null;
  const bottom = moves.length ? moves.reduce((a, b) => (b.ch < a.ch ? b : a)) : null;
  const best = top && top.ch > 0 ? top : null;
  const worst = bottom && bottom.ch < 0 ? bottom : null;

  return (
    <div data-tour="markets-board" className="card overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-line px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3">
          <h2 className="text-base font-semibold">{t(l("Live board", "اللوحة المباشرة"))}</h2>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-mute" aria-live="polite">
            <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
            {t(st.text)}
          </span>
        </div>
        {(best || worst) && (
          <div className="flex flex-wrap gap-2 text-xs" dir="ltr">
            {best && (
              <button type="button" onClick={() => onPick(best.m)} className="chip min-h-[40px] hover:border-emerald-400/50">
                <span className="text-mute">{t(l("Top gainer", "الأكثر صعوداً"))}</span> <b className="text-white">{best.m.label}</b> <Change v={best.ch} />
              </button>
            )}
            {worst && (
              <button type="button" onClick={() => onPick(worst.m)} className="chip min-h-[40px] hover:border-rose-400/50">
                <span className="text-mute">{t(l("Top loser", "الأكثر هبوطاً"))}</span> <b className="text-white">{worst.m.label}</b> <Change v={worst.ch} />
              </button>
            )}
          </div>
        )}
      </div>
      <div className="overflow-x-auto" dir="ltr">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-mute">
              <th className="px-4 py-2.5 text-start font-medium sm:px-5">{t(l("Market", "السوق"))}</th>
              <th className="px-3 py-2.5 text-end font-medium">{t(l("Price", "السعر"))}</th>
              <th className="px-3 py-2.5 text-end font-medium">24h</th>
              <th className="hidden px-3 py-2.5 text-end font-medium md:table-cell">{t(l("24h high", "أعلى 24س"))}</th>
              <th className="hidden px-3 py-2.5 text-end font-medium md:table-cell">{t(l("24h low", "أدنى 24س"))}</th>
              <th className="hidden px-3 py-2.5 text-end font-medium lg:table-cell">{t(l("24h volume", "حجم 24س"))}</th>
              <th className="hidden px-4 py-2.5 text-end font-medium sm:table-cell sm:px-5">2h</th>
            </tr>
          </thead>
          <tbody>
            {MARKETS.map((m) => {
              const tk = tickers[m.pair];
              const on = m.pair === selected;
              return (
                <tr
                  key={m.pair}
                  onClick={() => onPick(m)}
                  className={`cursor-pointer border-t border-ink-line transition-colors duration-150 ${on ? "bg-aq/10" : "hover:bg-white/[0.03]"}`}
                >
                  <td className="px-4 py-3 sm:px-5">
                    <button type="button" className="min-h-[40px] text-start" aria-pressed={on} onClick={(e) => (e.stopPropagation(), onPick(m))}>
                      <span className="block font-semibold text-white">{m.label}</span>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-mute">
                        {m.name}
                        {closed.includes(m.pair) && <ClosedTag />}
                      </span>
                    </button>
                  </td>
                  <td className="px-3 py-3 text-end">{tk ? <FlashPrice value={tk.p} digits={m.digits} /> : <span className="text-mute">–</span>}</td>
                  <td className="px-3 py-3 text-end">
                    <Change v={changePct(tk)} />
                  </td>
                  <td className="num hidden px-3 py-3 text-end text-[#c4d4ea] md:table-cell">{tk?.h != null ? fmtPrice(tk.h, m.digits) : "–"}</td>
                  <td className="num hidden px-3 py-3 text-end text-[#c4d4ea] md:table-cell">{tk?.l != null ? fmtPrice(tk.l, m.digits) : "–"}</td>
                  <td className="num hidden px-3 py-3 text-end text-[#c4d4ea] lg:table-cell">{tk?.qv != null ? `$${fmtCompact(tk.qv)}` : "–"}</td>
                  <td className="hidden px-4 py-2 sm:table-cell sm:px-5">
                    <span className="flex justify-end">
                      <Spark pair={m.pair} />
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="space-y-1 border-t border-ink-line px-4 py-3 text-xs leading-relaxed text-mute sm:px-5">
        {SOURCES.map((s) => {
          const from = MARKETS.filter((m) => (s.pairs === null ? feed.includes(m.pair) : s.pairs.includes(m.pair) && !feed.includes(m.pair)));
          if (!from.length) return null;
          return (
            <p key={s.text.en}>
              {t(s.text)} <bdi dir="ltr">{from.map((m) => m.label).join(", ")}</bdi>
            </p>
          );
        })}
      </div>
    </div>
  );
}
