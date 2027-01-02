/** How many digits a price of this size is written with. */
export const digitsOf = (p: number) => (p < 10 ? 5 : p < 1000 ? 3 : 2);

/** The calculator with this trade's prices already in it. */
export function calculatorLink(o: { symbol: string; side: 1 | -1; entry: number; stop: number; target: number }, costPct = 0) {
  const q = new URLSearchParams({ s: o.symbol, side: o.side === 1 ? "buy" : "sell", entry: String(o.entry), stop: String(o.stop), target: String(o.target) });
  if (costPct > 0) q.set("spread", ((o.entry * costPct) / 100).toFixed(digitsOf(o.entry)));
  return `/calculator?${q}`;
}
