import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "aq-scalp-"));
const { db } = await import("./db.mjs");
const { SETTINGS, signals } = await import("./indicators.mjs");
const { flips, optimize, trade } = await import("./optimizer.mjs");
const { toM15 } = await import("./history.mjs");
const { costFits, passes, saveScalpStudy, scalpStudyOf, studyScalp } = await import("./scalp.mjs");
const { boardView, createOpportunity, opportunitiesView, outcome, scalpCheck, summaryView, tradeOpen } = await import("./signals.mjs");
const { usNewsNear } = await import("./uscalendar.mjs");

const MIN = 60_000;
const FIVE = 5 * MIN;
/** n flat 5-minute candles at 100 that each move 1, ending at `end`. */
const flat = (n, end = Math.floor(Date.now() / FIVE) * FIVE) => ({
  t: Array.from({ length: n }, (_, i) => end - (n - i) * FIVE),
  o: Array(n).fill(100), h: Array(n).fill(100.5), l: Array(n).fill(99.5), c: Array(n).fill(100),
});
const pre = (b) => ({ n: b.t.length, atr: Array(b.t.length).fill(1), vol: [], step: FIVE });
const at = (n, i, s) => Object.assign(Array(n).fill(0), { [i]: s });

test("a scalp ends at its stop, its target or after an hour, and pays the spread", () => {
  const go = (change) => {
    const b = flat(40);
    change(b);
    return trade(at(40, 10, 1), 1, b, pre(b), "scalp", [], 0.001)[0];
  };
  // in at candle 11; the hour is candles 11 to 22
  const [e, out, , p0, p1, r] = go((b) => (b.c[22] = 100.4));
  assert.deepEqual([e, out, p0, p1, Math.round(r * 1000) / 1000], [11, 22, 100, 100.4, 0.3]);
  assert.deepEqual(go((b) => (b.h[15] = 104)).slice(1, 5), [15, 1, 100, 103]);
  assert.deepEqual(go((b) => (b.l[15] = 98)).slice(1, 5), [15, 1, 100, 98.5]);
  assert.deepEqual(go((b) => ((b.h[15] = 104), (b.l[15] = 98))).slice(1, 5), [15, 1, 100, 98.5], "both in one candle counts as the stop");
  assert.deepEqual(go((b) => (b.h[23] = 104)).slice(1, 5), [22, 1, 100, 100], "the target after the hour is not part of it");
});

test("a signal on the last candle before the market shuts opens nothing, and only a change of side is a signal", () => {
  const b = flat(40);
  for (let i = 11; i < 40; i++) b.t[i] += 48 * 3600_000;
  assert.equal(trade(at(40, 10, 1), 1, b, pre(b), "scalp", [], 0).length, 0);
  assert.deepEqual(flips([0, 1, 1, 0, -1, 1]), [0, 1, 0, 0, -1, 1]);
});

test("a setting passes only when it made money twice, by more than luck, on enough trades", () => {
  const list = (n, f) => Array.from({ length: n }, (_, i) => [0, i, 1, 1, 1, f(i)]);
  const good = (i) => (i % 3 ? 0.2 : -0.1);
  assert.equal(passes(list(30, good), list(12, good)), true);
  assert.equal(passes(list(29, good), list(12, good)), false);
  assert.equal(passes(list(30, good), list(11, good)), false);
  assert.equal(passes(list(30, good), list(12, (i) => -good(i))), false);
  assert.equal(passes(list(30, (i) => (i % 2 ? 0.2 : -0.19)), list(12, good)), false, "a gain this small is luck");
  assert.deepEqual([costFits(0.001, 100, 100.31), costFits(0.001, 100, 99.69), costFits(0.0011, 100, 100.31)], [true, true, false]);
});

test("random prices: the study finds (almost) nothing, and the Lab can run the same rule", async () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
  const b = flat(6000);
  let p = 100;
  for (let i = 0; i < 6000; i++) {
    b.o[i] = p;
    p *= 1 + rnd() * 0.001;
    b.c[i] = p;
    b.h[i] = Math.max(b.o[i], p) * (1 + Math.abs(rnd()) * 0.0004);
    b.l[i] = Math.min(b.o[i], p) * (1 - Math.abs(rnd()) * 0.0004);
  }
  const s = await studyScalp(b, SETTINGS, 0.0003);
  assert.equal(s.tested, Object.values(SETTINGS).flat().length);
  assert.ok(s.good.length <= 1, `${s.good.length} passed on noise`);
  const r = optimize(b, { ind: "sma", tf: "M5", exit: "scalp", cost: 0.0003 });
  assert.ok(r.best.both.test.n > 12);
  assert.ok(r.best.both.test.net < 0);
});

/** A rise on the very last candle: the price crosses above its 5-candle average. */
const rising = () => {
  const b = flat(600);
  for (let i = 0; i < 599; i++) b.c[i] = 100 - ((i % 2) * 0.05 + (i > 590 ? (i - 590) * 0.05 : 0));
  b.c[599] = 100.4;
  return b;
};
const inst = { id: "EURUSD", cost: 0.0001 };
const study = (good) => ({ px: "yahoo", tested: 56, good });
const g = (regime) => ({ ind: "sma", k: 0, p: [5], y: [60, 35, 4, 1.4], old: [45, 26, 3, 1.4], unseen: [15, 9, 1, 1.5], reg: { [regime]: [20, 12, 2] } });

test("nothing passed: the market waits, says why, and no trade is made up", () => {
  saveScalpStudy("EURUSD", "M5", study([]));
  saveScalpStudy("EURUSD", "M15", study([]));
  const { out, found } = scalpCheck(inst, "yahoo", rising());
  assert.equal(found.length, 0);
  assert.deepEqual([out.open, out.view.M5.studied, out.view.M5.good], [true, true, 0]);
  const row = summaryView().scalp.find((r) => r.id === "EURUSD");
  assert.equal(row.opps.length, 0);
});

test("a passed setting that has just turned opens a scalp; news, a wide spread, an old candle or a closed market stop it", () => {
  const b = rising();
  assert.equal(flips(signals("sma", [5], b)).at(-1), 1);
  const regime = scalpCheck(inst, "yahoo", b).out.view.M5.regime.id;
  saveScalpStudy("EURUSD", "M5", study([g(regime)]));
  assert.equal(scalpStudyOf("EURUSD", "M5").good.length, 1);
  const why = (x, opt, i = inst) => scalpCheck(i, "yahoo", x, opt).out.view.M5.held[0]?.why;
  const { found } = scalpCheck(inst, "yahoo", b);
  assert.equal(found.length, 1);
  const o = found[0];
  assert.deepEqual([o.tf, o.side, o.entry, o.checks.scalp, o.checks.costs], ["M5", 1, 100.4, true, true]);
  assert.equal(Math.round((o.target - o.entry) / (o.entry - o.stop)), 2);
  assert.equal(why(b, { news: true }), "news");
  assert.equal(why(b, {}, { ...inst, cost: 0.02 }), "costs");
  assert.equal(scalpCheck(inst, "yahoo", b, { at: Date.now() + 10 * MIN }).found.length, 0);
  assert.equal(scalpCheck(inst, "yahoo", b, { at: Date.now() + 24 * 60 * MIN }).found.length, 0);
  saveScalpStudy("EURUSD", "M5", study([g(regime === "up" ? "down" : "up")]));
  assert.equal(why(b), "regime");
});

test("a scalp is followed for an hour on 5-minute candles, from the one it opened in, and has its own record", () => {
  const made = createOpportunity({ symbol: "GBPUSD", tf: "M5", side: 1, entry: 100, stop: 98.5, target: 103 });
  const o = db.prepare("SELECT * FROM opportunities WHERE id = ?").get(made.id);
  assert.equal(Date.parse(o.expires_at) - Date.parse(o.opened_at), 60 * MIN);
  assert.deepEqual([tradeOpen("GBPUSD", "M15"), tradeOpen("GBPUSD", "H1")], [true, false]);
  const t0 = Math.floor(Date.now() / FIVE) * FIVE;
  const mine = { ...o, opened_at: new Date(t0 + 40_000).toISOString(), expires_at: new Date(t0 + 60 * MIN + 40_000).toISOString() };
  const b = flat(20, t0 + 15 * FIVE); // candles 5 to 16 are its hour
  const end = (change, now = t0 + 3 * 60 * MIN) => {
    const x = structuredClone(b);
    change(x);
    return outcome(mine, x, now, FIVE);
  };
  assert.equal(end((x) => (x.l[5] = 98)).status, "stop");
  assert.deepEqual([end((x) => (x.h[8] = 104)).status, end((x) => (x.h[8] = 104)).t], ["target", t0 + 4 * FIVE]);
  assert.deepEqual([end((x) => (x.h[17] = 104)).status, end((x) => (x.h[4] = 104)).status], ["expired", "expired"]);
  const rows = (mode) => summaryView()[mode].find((r) => r.id === "GBPUSD").opps.length;
  assert.deepEqual([rows("scalp"), rows("day"), rows("swing")], [1, 0, 0]);
  db.prepare("UPDATE opportunities SET status = 'target', result_pct = 3, closed_at = ? WHERE id = ?").run(new Date().toISOString(), o.id);
  const { records } = opportunitiesView();
  assert.deepEqual([records.scalp.n, records.day.n, records.swing.n], [1, 0, 0]);
  assert.equal(boardView("scalp").tfs.join(), "M5,M15");
});

test("the lab keeps a locked trade's entry out of the signal that opened it", async () => {
  const { Hono } = await import("hono");
  const { addIndicatorRoutes } = await import("./indicators.mjs");
  const now = { side: 1, t0: 1, p0: 42.22, r: 1 };
  const put = db.prepare("INSERT INTO indicator_study (symbol, tf, summary, trades, updated_at) VALUES ('XAGUSD', ?, ?, '{}', '2027-01-02')");
  for (const tf of ["H1", "D1"]) put.run(tf, JSON.stringify({ ind: { sma: [{ p: [5], now, w: {} }, { p: [10], now: null, w: {} }] } }));
  const app = new Hono();
  addIndicatorRoutes(app, () => false, (_c, symbol, tf) => tradeOpen(symbol, tf));
  const get = async () => {
    const r = await app.request("/api/indicators/XAGUSD");
    const j = await r.json();
    return [r.headers.get("cache-control"), j.tf.H1.ind.sma[0].now.p0, j.tf.D1.ind.sma[0].now.p0, j.tf.D1.ind.sma[1].now];
  };
  assert.deepEqual(await get(), ["private, max-age=300", 42.22, 42.22, null]);
  createOpportunity({ symbol: "XAGUSD", tf: "H4", side: 1, entry: 42, stop: 41, target: 44 });
  assert.deepEqual(await get(), ["no-store", 42.22, null, null]);
});

test("15-minute candles leave out the one still forming; important US news is found half an hour around", () => {
  const end = Math.floor(Date.now() / (15 * MIN)) * 15 * MIN;
  const b = toM15(flat(61, end + FIVE));
  assert.equal(b.t.at(-1), end - 15 * MIN);
  const put = db.prepare("INSERT INTO us_events (id, t, impact, name, seen) VALUES (?, ?, ?, 'x', 0)");
  const now = Date.now();
  put.run("a", now + 20 * MIN, 2);
  assert.equal(usNewsNear(30 * MIN, now), false);
  put.run("b", now + 29 * MIN, 3);
  assert.deepEqual([usNewsNear(30 * MIN, now), usNewsNear(30 * MIN, now + 60 * MIN), usNewsNear(30 * MIN, now + 50 * MIN)], [true, false, true]);
});

test("a loss the open trade is sitting on is part of the biggest drop, but not a trade of its own", async () => {
  const { _test } = await import("./indicators.mjs");
  const won = [[0, 1, 1, 1, 1, 10]];
  assert.deepEqual([_test.stats(won)[0], _test.stats(won)[4]], [1, 0]);
  assert.deepEqual([_test.stats(won, -11)[0], _test.stats(won, -11)[4]], [1, 10]);
});
