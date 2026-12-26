import { l, useI18n } from "../../lib/i18n";
import { useMarket } from "../../lib/market";

/** Each currency against the dollar. `flip`: the pair is written the other way round (dollars first). */
const IN_USD: { id: string; pair: string | null; flip?: boolean }[] = [
  { id: "EUR", pair: "EURUSD" },
  { id: "USD", pair: null },
  { id: "JPY", pair: "USDJPY", flip: true },
  { id: "GBP", pair: "GBPUSD" },
  { id: "CHF", pair: "USDCHF", flip: true },
  { id: "AUD", pair: "AUDUSD" },
  { id: "CAD", pair: "USDCAD", flip: true },
  { id: "NZD", pair: "NZDUSD" },
];

/** Two decimals with a sign; a move too small to show is 0.00, not -0.00. */
const fmt = (v: number) => (Math.abs(v) < 0.005 ? "0.00" : `${v > 0 ? "+" : ""}${v.toFixed(2)}`);

function shade(v: number) {
  const a = Math.min(Math.abs(v) / 0.8, 1) * 0.55 + 0.06;
  return v > 0.004 ? `rgba(16,185,129,${a})` : v < -0.004 ? `rgba(244,63,94,${a})` : "rgba(142,166,199,0.08)";
}

/** How much every currency moved against every other since the previous close, worked out from the seven dollar pairs. */
export function FxHeatmap() {
  const { t } = useI18n();
  const { tickers } = useMarket();
  const moved = IN_USD.map(({ id, pair, flip }) => {
    if (!pair) return { id, r: 1 };
    const tk = tickers[pair];
    if (!tk?.o) return { id, r: null };
    return { id, r: flip ? tk.o / tk.p : tk.p / tk.o };
  });
  return (
    <>
      <table dir="ltr" className="w-full table-fixed border-separate border-spacing-[2px] text-center">
        <caption className="sr-only">{t(l("Change of each currency on the left against each currency at the top, in percent", "تغيّر كل عملة عاليسار مقابل كل عملة فوق، بالمية"))}</caption>
        <thead>
          <tr>
            <td />
            {moved.map((c) => <th key={c.id} scope="col" className="py-2 text-[11px] font-semibold text-mute sm:text-xs">{c.id}</th>)}
          </tr>
        </thead>
        <tbody>
          {moved.map((a) => (
            <tr key={a.id}>
              <th scope="row" className="text-[11px] font-semibold text-white sm:text-xs">{a.id}</th>
              {moved.map((b) => {
                const v = a.id === b.id || a.r === null || b.r === null ? null : (a.r / b.r - 1) * 100;
                return (
                  <td key={b.id} className="num h-[42px] rounded text-[10px] tracking-tight text-white sm:text-xs" style={{ background: v === null ? "rgba(142,166,199,0.04)" : shade(v) }}>
                    {v === null ? (a.id === b.id ? "" : "–") : fmt(v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs leading-relaxed text-mute">
        {t(l("Percent since the previous close. Green: the currency on the left got stronger against the one at the top.", "بالمية من إغلاق امبارح. الأخضر: العملة عاليسار قويت مقابل العملة اللي فوق."))}
      </p>
    </>
  );
}
