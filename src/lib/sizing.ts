// The risk calculator's arithmetic. No imports, so the tests run it with plain Node (server/sizing.test.mjs).
//
// Profit and loss follow MetaTrader 5 (OrderCalcProfit): (close - open) x contract x lots, in the currency the price is
// quoted in, then turned into the account's currency. A pair that starts with USD (USD/JPY) is quoted in the other
// currency, so its result is divided by the closing price to get dollars.

export type Spec = { contract: number; unit: string; /** the price counts another currency per dollar (USD/JPY) */ usdBase?: boolean };

/**
 * One lot of each market. These are Orbex's published contract sizes (forex, metals, oil and the three indices, checked
 * January 2027); the two coins are the common size. Brokers differ, so the page lets the visitor change it.
 */
export const SPECS: Record<string, Spec> = {
  XAUUSD: { contract: 100, unit: "oz" },
  XAGUSD: { contract: 5000, unit: "oz" },
  EURUSD: { contract: 100000, unit: "EUR" },
  GBPUSD: { contract: 100000, unit: "GBP" },
  USDJPY: { contract: 100000, unit: "USD", usdBase: true },
  AUDUSD: { contract: 100000, unit: "AUD" },
  NZDUSD: { contract: 100000, unit: "NZD" },
  USDCHF: { contract: 100000, unit: "USD", usdBase: true },
  USDCAD: { contract: 100000, unit: "USD", usdBase: true },
  USOIL: { contract: 1000, unit: "bbl" },
  US500: { contract: 10, unit: "index" },
  NAS100: { contract: 10, unit: "index" },
  US30: { contract: 10, unit: "index" },
  BTCUSD: { contract: 1, unit: "BTC" },
  ETHUSD: { contract: 1, unit: "ETH" },
};
export const MIN_LOT = 0.01;

const good = (...v: number[]) => v.every((x) => Number.isFinite(x) && x > 0);

/** Money at risk: capital × risk% ÷ 100, or null when the inputs make no sense. */
export function riskBudget(capital: number, riskPct: number): number | null {
  return good(capital, riskPct) && riskPct <= 100 ? (capital * riskPct) / 100 : null;
}

export type Trade = {
  spec: Spec;
  side: 1 | -1;
  entry: number;
  /** US dollars for one unit of the account's currency: 1 for a dollar account */
  rate?: number;
  /** in price units, e.g. 0.3 on gold. Counted on top of the move */
  spread?: number;
  /** what the broker takes for one whole lot, opening and closing together, in the account's currency */
  commission?: number;
};

const toUsd = (spec: Spec, v: number, at: number) => (spec.usdBase ? v / at : v);
/** What one lot makes (or loses, negative) from the entry to `exit`, in the account's currency, before costs. */
export const moveOf = ({ spec, side, entry, rate = 1 }: Trade, exit: number) => toUsd(spec, side * (exit - entry) * spec.contract, exit) / rate;
/** What one lot costs in spread and commission, in the account's currency. */
export const costOf = ({ spec, entry, rate = 1, spread = 0, commission = 0 }: Trade) => toUsd(spec, spread * spec.contract, entry) / rate + commission;
/** The money the broker holds for a position, in the account's currency. */
export const marginOf = ({ spec, entry, rate = 1 }: Trade, lots: number, leverage: number) => (lots * spec.contract * (spec.usdBase ? 1 : entry)) / rate / leverage;

/** Is this price on the losing side of the entry? */
export const isStop = (side: 1 | -1, entry: number, stop: number) => good(entry, stop) && side * (entry - stop) > 0;
export const isTarget = (side: 1 | -1, entry: number, target: number) => good(entry, target) && side * (target - entry) > 0;

/** What one lot loses if the stop is hit, costs included, or null when the stop isn't a stop. */
export const lossPerLot = (t: Trade, stop: number) => (isStop(t.side, t.entry, stop) ? -moveOf(t, stop) + costOf(t) : null);

/** The biggest size whose loss at the stop stays within the budget, rounded down to the lot step. 0: even the smallest is too much. */
export function lotsFor(t: Trade, stop: number, budget: number, step = MIN_LOT): number | null {
  const loss = lossPerLot(t, stop);
  if (loss === null || !good(budget, step)) return null;
  // the small extra undoes floating point: 0.3 / 0.01 is 29.999999999999996
  return Number((Math.floor(budget / loss / step + 1e-9) * step).toFixed(4));
}

/** With the size already chosen: the stop where the loss is exactly the budget. Null when costs alone eat it, or no price is far enough. */
export function stopFor(t: Trade, lots: number, budget: number): number | null {
  const { spec, side, entry, rate = 1 } = t;
  if (!good(entry, lots, budget)) return null;
  const left = budget - costOf(t) * lots;
  if (left <= 0) return null;
  const k = (left * rate) / (lots * spec.contract);
  const stop = spec.usdBase ? entry / (1 + side * k) : entry - side * k;
  return Number.isFinite(stop) && stop > 0 ? stop : null;
}
