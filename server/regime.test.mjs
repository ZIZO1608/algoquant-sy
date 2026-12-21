import { test } from "node:test";
import assert from "node:assert/strict";
import { regimes, regimeNow } from "./regime.mjs";

const HOUR = 3600e3;
/** Bars from a list of closes, with a small fixed range around each close. */
function bars(closes, spread = 0.002) {
  const b = { t: [], o: [], h: [], l: [], c: [] };
  closes.forEach((c, i) => {
    const o = i ? closes[i - 1] : c;
    b.t.push(i * HOUR);
    b.o.push(o);
    b.h.push(Math.max(o, c) * (1 + spread));
    b.l.push(Math.min(o, c) * (1 - spread));
    b.c.push(c);
  });
  return b;
}
const steady = (n, step) => Array.from({ length: n }, (_, i) => 100 * (1 + step) ** i);
// a little noise that does not depend on Math.random, so the test always sees the same series
const wiggle = (n, size) => Array.from({ length: n }, (_, i) => 100 + size * Math.sin(i * 1.7) + size * 0.5 * Math.sin(i * 0.31));

test("a steady climb is 'up' and a steady fall is 'down'", () => {
  assert.equal(regimeNow(bars(steady(400, 0.004)))?.id, "up");
  assert.equal(regimeNow(bars(steady(400, -0.004)))?.id, "down");
});

test("a flat, quiet market is 'range'", () => {
  assert.equal(regimeNow(bars(wiggle(400, 0.3)))?.id, "range");
});

test("a sudden burst of movement in a flat market is 'volatile'", () => {
  const calm = wiggle(380, 0.2);
  const wild = Array.from({ length: 20 }, (_, i) => 100 + (i % 2 ? 4 : -4));
  assert.equal(regimeNow(bars([...calm, ...wild], 0.002))?.id, "volatile");
});

test("no look-ahead: a bar's regime is the same with or without the bars after it", () => {
  const closes = [...steady(200, 0.003), ...wiggle(200, 1).map((v) => v * 1.8), ...steady(200, -0.003).map((v) => v * 1.9)];
  const full = regimes(bars(closes)).id;
  for (const cut of [150, 260, 333, 480, 599]) {
    const part = regimes(bars(closes.slice(0, cut + 1))).id;
    assert.equal(part[cut], full[cut], `bar ${cut}`);
  }
});

test("too little history gives no regime instead of a guess", () => {
  assert.equal(regimeNow(bars(steady(40, 0.004))), null);
});
