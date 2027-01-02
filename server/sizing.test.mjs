import { test } from "node:test";
import assert from "node:assert/strict";
import { costOf, isStop, isTarget, lossPerLot, lotsFor, marginOf, moveOf, riskBudget, SPECS, stopFor } from "../src/lib/sizing.ts";

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);
const on = (symbol, side, entry, more = {}) => ({ spec: SPECS[symbol], side, entry, ...more });

test("risk budget is capital × risk% and refuses nonsense", () => {
  assert.equal(riskBudget(10000, 1), 100);
  for (const [c, r] of [[0, 1], [-5, 1], [1000, 0], [1000, 101], [NaN, 1], [1000, Infinity]]) assert.equal(riskBudget(c, r), null);
});

test("the client's own example: $1000, 2%, gold, a $5 stop is 0.04 lot before costs", () => {
  const t = on("XAUUSD", 1, 2400);
  near(lossPerLot(t, 2395), 500, "one lot loses $500");
  assert.equal(lotsFor(t, 2395, riskBudget(1000, 2)), 0.04);
  near(moveOf(t, 2410) * 0.04, 40, "twice as far is twice the money: 1 to 2");
  // $0.50 of spread and $7 a lot no longer fit in 0.04
  const paid = { ...t, spread: 0.5, commission: 7 };
  near(costOf(paid), 57, "cost of one lot");
  assert.equal(lotsFor(paid, 2395, 20), 0.03);
});

test("EUR/USD: $100 risk with a 50-pip stop is 0.2 lots, bought or sold", () => {
  near(lossPerLot(on("EURUSD", 1, 1.1), 1.095), 500, "a lot loses $10 a pip");
  assert.equal(lotsFor(on("EURUSD", 1, 1.1), 1.095, 100), 0.2);
  assert.equal(lotsFor(on("EURUSD", -1, 1.1), 1.105, 100), 0.2);
  near(marginOf(on("EURUSD", 1, 1.1), 0.2, 100), 220, "margin at 1:100");
});

test("USD/JPY: the move is in yen, converted at the closing price like MetaTrader", () => {
  const t = on("USDJPY", 1, 150);
  near(lossPerLot(t, 149.5), (100000 * 0.5) / 149.5, "loss of a lot in USD");
  near(marginOf(t, 0.3, 100), 300, "margin is on the dollars bought, whatever the price");
});

test("an account in euros: the same trade, in euros", () => {
  const t = on("XAUUSD", 1, 2400, { rate: 1.25 });
  near(lossPerLot(t, 2395), 400, "$500 is 400 euros");
  near(marginOf(t, 1, 100), (2400 * 100) / 100 / 1.25, "margin");
});

test("an index lot is ten times the index, as on Orbex", () => {
  near(lossPerLot(on("US30", -1, 40000), 40100), 1000, "100 points");
});

test("too small an account for the smallest lot gives 0", () => {
  assert.equal(lotsFor(on("XAUUSD", 1, 2400), 2300, 5), 0);
});

test("the size never risks more than the budget, and the next step up would", () => {
  for (const [symbol, side, entry, stop] of [["XAUUSD", 1, 2400, 2387.3], ["USDJPY", -1, 150, 151.37], ["NAS100", 1, 20000, 19870], ["GBPUSD", 1, 1.25, 1.2431]])
    for (const budget of [7, 20, 33.3, 250]) {
      const t = on(symbol, side, entry, { spread: entry / 1e4, commission: 6 });
      const lots = lotsFor(t, stop, budget), one = lossPerLot(t, stop);
      assert.ok(lots * one <= budget + 1e-6 && (lots + 0.01) * one > budget, `${symbol} ${budget}: ${lots}`);
    }
});

test("the other way round: the stop that loses exactly the budget", () => {
  for (const [symbol, side, entry] of [["XAUUSD", 1, 2400], ["XAUUSD", -1, 2400], ["USDJPY", 1, 150], ["USDJPY", -1, 150], ["EURUSD", 1, 1.1]]) {
    const t = on(symbol, side, entry, { spread: entry / 1e4, commission: 6, rate: 1.1 });
    const stop = stopFor(t, 0.05, 60);
    assert.ok(isStop(side, entry, stop), `${symbol} ${side}: ${stop}`);
    near(lossPerLot(t, stop) * 0.05, 60, `${symbol} ${side}`);
  }
  assert.equal(stopFor(on("XAUUSD", 1, 2400, { commission: 100 }), 1, 50), null, "costs alone are over the budget");
  assert.equal(stopFor(on("XAUUSD", 1, 2400), 0.01, 5000), null, "the price would have to go below zero");
});

test("a stop or target on the wrong side is refused", () => {
  assert.ok(!isStop(1, 100, 101) && !isStop(-1, 100, 99) && !isStop(1, 100, 100) && isTarget(1, 100, 101) && !isTarget(-1, 100, 101));
  assert.equal(lotsFor(on("XAUUSD", 1, 2400), 2410, 20), null);
  assert.equal(lotsFor(on("XAUUSD", 1, 2400), 2390, 0), null);
});
