// Position size from the money you're willing to lose. No imports, so the tests run it with plain Node
// (server/sizing.test.mjs).
//
// The contract sizes are the common standard ones. Brokers differ, indices most of all, so the page says to check
// the broker's own contract specification before trading.

export type Spec = { contract: number; unit: string; quoteJpy?: boolean };

/** One lot of each market: how many units, and whether the price is in yen (USD/JPY). */
export const SPECS: Record<string, Spec> = {
  XAUUSD: { contract: 100, unit: "oz" },
  XAGUSD: { contract: 5000, unit: "oz" },
  EURUSD: { contract: 100000, unit: "EUR" },
  GBPUSD: { contract: 100000, unit: "GBP" },
  USDJPY: { contract: 100000, unit: "USD", quoteJpy: true },
  USOIL: { contract: 1000, unit: "bbl" },
  US500: { contract: 1, unit: "index" },
  NAS100: { contract: 1, unit: "index" },
  US30: { contract: 1, unit: "index" },
  BTCUSD: { contract: 1, unit: "BTC" },
  ETHUSD: { contract: 1, unit: "ETH" },
};
export const MIN_LOT = 0.01;

/** Money at risk: capital × risk% ÷ 100, or null when the inputs make no sense. */
export function riskBudget(capital: number, riskPct: number): number | null {
  if (!Number.isFinite(capital) || !Number.isFinite(riskPct) || capital <= 0 || riskPct <= 0 || riskPct > 100) return null;
  return (capital * riskPct) / 100;
}

export type Size = {
  budget: number;
  /** what one lot loses, in USD, if the stop is hit */
  lossPerLot: number;
  /** rounded down to the lot step; 0 when even the smallest lot would risk more than the budget */
  lots: number;
  /** what the rounded size really risks */
  risk: number;
  /** the smallest lot's risk, to show when lots is 0 */
  minRisk: number;
  /** trade value in USD, and the margin it needs at this leverage */
  notional: number;
  margin: number | null;
  /** the typical spread on this size, in USD */
  spread: number;
};

/**
 * @param costPct the market's typical round-trip spread, in % of the price (from the server)
 * @param leverage e.g. 100 for 1:100, or 0 to skip the margin
 */
export function positionSize(symbol: string, entry: number, stop: number, capital: number, riskPct: number, leverage = 0, costPct = 0): Size | null {
  const spec = SPECS[symbol];
  const budget = riskBudget(capital, riskPct);
  if (!spec || budget === null || !(entry > 0) || !(stop > 0) || entry === stop) return null;
  // in USD: a yen-priced pair's move is in yen, so divide by the price
  const toUsd = (v: number) => (spec.quoteJpy ? v / entry : v);
  const lossPerLot = toUsd(spec.contract * Math.abs(entry - stop));
  const lots = Math.floor((budget / lossPerLot) / MIN_LOT + 1e-9) * MIN_LOT;
  const rounded = Math.round(lots * 100) / 100;
  const notional = rounded * (spec.quoteJpy ? spec.contract : spec.contract * entry);
  return {
    budget,
    lossPerLot,
    lots: rounded,
    risk: rounded * lossPerLot,
    minRisk: MIN_LOT * lossPerLot,
    notional,
    margin: leverage > 0 ? notional / leverage : null,
    spread: (notional * costPct) / 100,
  };
}
