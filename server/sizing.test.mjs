import { test } from "node:test";
import assert from "node:assert/strict";
import { positionSize, riskBudget } from "../src/lib/sizing.ts";

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);

test("risk budget is capital × risk% and refuses nonsense", () => {
  assert.equal(riskBudget(10000, 1), 100);
  for (const [c, r] of [[0, 1], [-5, 1], [1000, 0], [1000, 101], [NaN, 1], [1000, Infinity]]) assert.equal(riskBudget(c, r), null);
});

test("EUR/USD: $100 risk with a 50-pip stop is 0.2 lots", () => {
  const s = positionSize("EURUSD", 1.1, 1.095, 10000, 1);
  near(s.lossPerLot, 500, "a lot loses $10 a pip");
  assert.equal(s.lots, 0.2);
  near(s.risk, 100, "risk");
  near(s.notional, 22000, "notional");
});

test("USD/JPY: the move is in yen, converted at the price", () => {
  const s = positionSize("USDJPY", 150, 149.5, 10000, 1, 100);
  near(s.lossPerLot, (100000 * 0.5) / 150, "loss per lot in USD");
  assert.equal(s.lots, 0.3);
  near(s.notional, 30000, "notional is the dollars bought");
  near(s.margin, 300, "margin at 1:100");
});

test("gold: 100 oz a lot, rounded down, never over the budget", () => {
  const s = positionSize("XAUUSD", 2400, 2385, 5000, 2);
  near(s.lossPerLot, 1500, "loss per lot");
  assert.equal(s.lots, 0.06);
  assert.ok(s.risk <= s.budget);
});

test("too small an account for the smallest lot gives 0 lots and says what the smallest risks", () => {
  const s = positionSize("XAUUSD", 2400, 2300, 500, 1);
  assert.equal(s.lots, 0);
  near(s.minRisk, 100, "0.01 lot risks $100");
});

test("a sell works the same (stop above the entry)", () => {
  assert.equal(positionSize("EURUSD", 1.1, 1.105, 10000, 1).lots, 0.2);
});

test("spread cost on the size", () => {
  near(positionSize("EURUSD", 1.1, 1.095, 10000, 1, 0, 0.01).spread, 2.2, "0.01% of 22,000");
});

test("unknown market, equal entry and stop, or bad inputs give null", () => {
  assert.equal(positionSize("XXX", 1, 0.9, 1000, 1), null);
  assert.equal(positionSize("EURUSD", 1.1, 1.1, 1000, 1), null);
  assert.equal(positionSize("EURUSD", 1.1, 1.09, 0, 1), null);
});
