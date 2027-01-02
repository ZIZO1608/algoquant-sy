// node --test server/optimizer.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { optimize, trade, summarize, tryOwn, validExit, validParams, verdictOf } from "./optimizer.mjs";

const HOUR = 3600_000;
/** Bars from [open, high, low, close] rows, one an hour. */
const barsOf = (rows) => ({ t: rows.map((_, i) => i * HOUR), o: rows.map((r) => r[0]), h: rows.map((r) => r[1]), l: rows.map((r) => r[2]), c: rows.map((r) => r[3]) });
const flat = [100, 100.5, 99.5, 100];
const preOf = (n, atr = 1) => ({ n, atr: Array(n).fill(atr), vol: Array(n).fill("normal"), split: Math.floor(n * 0.7), after: new Map() });
const signalAt = (n, at, side = 1) => Object.assign(Array(n).fill(0), { [at]: side });

/** A repeatable random walk with waves in it, so every indicator finds trades. */
function market(n, seed = 7) {
  let s = seed, px = 100;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5;
  return barsOf(Array.from({ length: n }, (_, i) => {
    const o = px;
    px = Math.max(20, px + Math.sin(i / 9) * 0.35 + rnd());
    return [o, Math.max(o, px) + 0.2, Math.min(o, px) - 0.2, px];
  }));
}

test("numbers for an indicator: the limits themselves pass, one step past them doesn't", () => {
  assert.ok(validParams("rsi", [2, 1, 51]) && validParams("rsi", [100, 49, 99]));
  for (const p of [[1, 30, 70], [101, 30, 70], [14, 0, 70], [14, 50, 70], [14, 30, 50], [14, 30, 100]]) assert.equal(validParams("rsi", p), false, p.join());
});

test("numbers for an indicator: wrong count, fractions of a bar, not numbers, unknown names", () => {
  for (const p of [[], [14, 30], [14, 30, 70, 1], [14.5, 30, 70], [NaN, 30, 70], ["14", 30, 70], null, undefined]) assert.equal(validParams("rsi", p), false, String(p));
  assert.equal(validParams("bb", [20, 2.25]), true);
  assert.equal(validParams("nope", [14]), false);
  assert.equal(validParams("toString", []), false);
});

test("crossovers need the fast one to be faster", () => {
  assert.equal(validParams("cross", [20, 50]), true);
  assert.equal(validParams("cross", [50, 20]), false);
  assert.equal(validParams("cross", [50, 50]), false);
  assert.equal(validParams("macd", [26, 12, 9]), false);
});

test("exits: limits, count and names", () => {
  assert.ok(validExit("signal", []) && validExit("days", [0.25]) && validExit("days", [90]) && validExit("sltp", [0.25, 20]));
  for (const [e, x] of [["signal", [1]], ["days", []], ["days", [0.2]], ["days", [91]], ["sltp", [1]], ["sltp", [0.2, 3]], ["sltp", [1, 21]], ["nope", []], ["toString", []]]) assert.equal(validExit(e, x), false, `${e} ${x}`);
});

test("a candle that touches the stop and the target counts as the stop, buying and selling", () => {
  // in at bar 2's open (100), ATR 1: stop and target are 1 and 2 away, and bar 3 touches both
  const b = barsOf([flat, flat, flat, [100, 105, 95, 100], flat, flat]);
  const [buy] = trade(signalAt(6, 1, 1), 1, b, preOf(6), "sltp", [1, 2], 0);
  assert.deepEqual(buy.slice(0, 5), [2, 3, 1, 100, 99]);
  assert.ok(buy[5] < 0);
  const [sell] = trade(signalAt(6, 1, -1), -1, b, preOf(6), "sltp", [1, 2], 0);
  assert.deepEqual(sell.slice(0, 5), [2, 3, -1, 100, 101]);
  assert.ok(sell[5] < 0);
});

test("only the target touched is a win, less the spread", () => {
  const b = barsOf([flat, flat, flat, [100, 103, 99.5, 102], flat]);
  const [tr] = trade(signalAt(5, 1), 1, b, preOf(5), "sltp", [1, 2], 0.001);
  assert.equal(tr[4], 102);
  assert.ok(Math.abs(tr[5] - 1.9) < 1e-9);
});

test("a gap past the stop gets the open, not the stop", () => {
  const b = barsOf([flat, flat, flat, [96, 97, 95, 96], flat]);
  assert.equal(trade(signalAt(5, 1), 1, b, preOf(5), "sltp", [1, 2], 0)[0][4], 96);
});

test("no trade crosses the 70% split, whatever the exit", () => {
  const b = market(1000);
  const pre = preOf(1000);
  const sig = b.c.map((_, i) => (i % 14 === 3 ? 1 : i % 14 === 10 ? -1 : 0));
  for (const [exit, x] of [["signal", []], ["days", [1]], ["sltp", [2, 3]]])
    for (const side of [1, -1]) {
      const before = trade(sig, side, b, pre, exit, x, 0, { to: pre.split });
      const after = trade(sig, side, b, pre, exit, x, 0, { from: pre.split });
      assert.ok(before.length && after.length, `${exit} has trades on both sides`);
      assert.ok(before.every((tr) => tr[0] < pre.split && tr[1] < pre.split), `${exit}: a trade leaked past the split`);
      assert.ok(after.every((tr) => tr[0] > pre.split), `${exit}: a trade came from before the split`);
    }
});

test("the search never looks at the last 30%: other prices there pick the same numbers", () => {
  const b = market(1400);
  const split = Math.floor(1400 * 0.7);
  const other = structuredClone(b);
  for (const k of ["o", "h", "l", "c"]) for (let i = split; i < 1400; i++) other[k][i] = b[k][i] * (1 + (i - split) / 500);
  for (const exit of ["signal", "sltp"]) {
    const job = { ind: "sma", tf: "D1", exit, cost: 0.0002 };
    const one = optimize(b, job);
    const two = optimize(other, job);
    assert.ok(one.best.both, "found something");
    for (const side of ["both", "buy", "sell"]) assert.deepEqual([two.best[side]?.p, two.best[side]?.x, two.best[side]?.train], [one.best[side]?.p, one.best[side]?.x, one.best[side]?.train], `${exit} ${side}`);
    assert.notDeepEqual(two.best.both.test, one.best.both.test);
  }
});

test("typed numbers give the same report as the search does for them", () => {
  const b = market(1200);
  const job = { ind: "sma", tf: "D1", exit: "signal", cost: 0.0002 };
  const { best } = optimize(b, job);
  const own = tryOwn(b, { ...job, p: best.both.p, x: best.both.x });
  assert.deepEqual(own.best.both, best.both);
});

test("verdict on the unseen part: few, failed, weak, held", () => {
  const of = (rs) => rs.map((r, i) => [i, i + 1, 1, 100, 100, r]);
  assert.equal(verdictOf([]), "few");
  assert.equal(verdictOf(of(Array(9).fill(5))), "few");
  assert.equal(verdictOf(of(Array(10).fill(-1))), "failed");
  assert.equal(verdictOf(of([1, -1, 1, -1, 1, -1, 1, -1, 1, -1])), "failed"); // zero is not a gain
  assert.equal(verdictOf(of([2, -1.9, 2, -1.9, 2, -1.9, 2, -1.9, 2, -1.9])), "weak");
  assert.equal(verdictOf(of([20, -1, -1, -1, -1, -1, -1, -1, -1, -1])), "weak"); // one lucky trade
  assert.equal(verdictOf(of([2, 1, 2, -1, 2, 1, 2, -1, 2, 1])), "held");
});

test("the biggest drop is measured from the account's top, and is never more than all of it", () => {
  const of = (...rs) => summarize(rs.map((r, i) => [i, i, 1, 0, 0, r])).dd;
  assert.equal(of(-10), 10);
  assert.equal(of(100, -50), 25); // 200% down to 150%
  assert.equal(of(16.8, -109.3), 93.58); // the client saw 109.3% here
  assert.equal(of(-80, -70), 100);
  assert.equal(of(5, 3), 0);
});
