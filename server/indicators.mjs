// Indicator study: which setting of each well-known indicator actually worked, market by market.
//
// Once a day the server downloads price history (Yahoo Finance, no key needed), runs every indicator with every
// setting in SETTINGS as a simple strategy, and stores the results. The rule is the same for all of them:
// buy on the indicator's buy signal, sell on its sell signal, and hold until the opposite signal comes, which closes
// the trade and opens the other way (stop and reverse). Entries and exits happen at the next bar's open, so a signal
// never trades on a price that was not yet known, and every trade pays the market's typical spread (COST).
//
// What the pages get (GET /api/indicators/:symbol): for each timeframe, indicator and setting, how its trades did
// over the last week, month, 3 months, 6 months and year. The best setting is picked in the browser, so a visitor
// switching period or timeframe never waits for the server.

import { db } from "./db.mjs";
import { barsOf, completeSince, sourceOf, toM15 } from "./history.mjs";
import { ema, rsi, signals, sma } from "./indicator-math.mjs";
import { regimes, regimeNow, REGIMES } from "./regime.mjs";
import { saveScalpStudy, SCALP_TFS, scalpStudied, studyScalp } from "./scalp.mjs";

db.exec(`
CREATE TABLE IF NOT EXISTS indicator_study (
  symbol TEXT NOT NULL,
  tf TEXT NOT NULL,
  summary TEXT NOT NULL,
  trades TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (symbol, tf)
) WITHOUT ROWID;
`);

/**
 * Markets in the study. `y`: the Yahoo Finance symbol. Yahoo has no spot gold, silver or oil, so those use the
 * front-month futures, which follow spot closely. `cost`: a typical round-trip spread, as a fraction of the price, never
 * below what Orbex charged over the last year (checked December 2026).
 */
export const INSTRUMENTS = [
  { id: "XAUUSD", y: "GC=F", cost: 0.0003 },
  { id: "XAGUSD", y: "SI=F", cost: 0.0012 },
  { id: "EURUSD", y: "EURUSD=X", cost: 0.0001 },
  { id: "GBPUSD", y: "GBPUSD=X", cost: 0.00015 },
  { id: "USDJPY", y: "JPY=X", cost: 0.00015 },
  { id: "USOIL", y: "CL=F", cost: 0.0006 },
  { id: "US500", y: "^GSPC", cost: 0.0002 },
  { id: "NAS100", y: "^NDX", cost: 0.0002 },
  { id: "US30", y: "^DJI", cost: 0.0002 },
  { id: "BTCUSD", y: "BTC-USD", cost: 0.001 },
  { id: "ETHUSD", y: "ETH-USD", cost: 0.0012 },
];
export const TFS = ["H1", "H4", "D1"];
/** Shown in the Indicator Lab only: too fast for the hourly signals. Yahoo keeps 60 days of them, so week and month. */
export const FAST_TFS = ["M5", "M30"];
const STUDY_TFS = [...FAST_TFS, ...TFS];
const DAY = 864e5;
/** Test periods, counted back from the last closed bar. A trade belongs to the period it was opened in. */
const WINDOWS = { "1W": 7 * DAY, "1M": 30 * DAY, "3M": 91 * DAY, "6M": 182 * DAY, "1Y": 365 * DAY };
const KEEP_TRADES = 60;

/** Every setting that is tested, per indicator. The page labels them (src/content/indicators.ts). */
const cross = (a, b) => a.flatMap((x) => b.map((y) => [...[x].flat(), ...[y].flat()]));
export const SETTINGS = {
  sma: [[5], [10], [20], [50], [100], [200]],
  ema: [[5], [10], [20], [50], [100], [200]],
  cross: [[5, 20], [9, 21], [10, 50], [20, 50], [50, 100], [50, 200]],
  macd: [[12, 26, 9], [8, 17, 9], [5, 35, 5], [19, 39, 9], [6, 13, 5]],
  rsi: cross([7, 14, 21], [[30, 70], [25, 75], [20, 80]]),
  bb: cross([10, 20, 50], [1.5, 2, 2.5]),
  stoch: cross([[14, 3, 3], [5, 3, 3], [21, 7, 7]], [[20, 80], [30, 70]]),
  fib: cross([20, 50, 100], [0.382, 0.5, 0.618]),
};

// ---------- price history ----------
// Orbex first (server/history.mjs), Yahoo when Orbex doesn't have the market.

const UA = "Mozilla/5.0 (compatible; AlgoQuant/1.0)";
const HOUR = 3600_000;

/** Bars from Yahoo: { t, o, h, l, c } arrays, oldest first, only complete bars with all four prices. */
export async function yahoo(symbol, interval, range, stepMs) {
  let last;
  for (const host of ["query1", "query2"]) {
    try {
      const url = `https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}&includePrePost=false`;
      const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(25_000) });
      if (!r.ok) throw new Error(`${host} ${r.status}`);
      const res = (await r.json())?.chart?.result?.[0];
      const q = res?.indicators?.quote?.[0];
      if (!res?.timestamp || !q) throw new Error("no data");
      const out = { t: [], o: [], h: [], l: [], c: [] };
      const now = Date.now();
      res.timestamp.forEach((s, i) => {
        const t = s * 1000;
        const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i];
        if (![o, h, l, c].every((v) => Number.isFinite(v) && v > 0)) return;
        if (t + stepMs > now) return; // still forming
        if (out.t.length && t <= out.t.at(-1)) return;
        out.t.push(t);
        out.o.push(o);
        out.h.push(h);
        out.l.push(l);
        out.c.push(c);
      });
      if (out.t.length < 50) throw new Error(`only ${out.t.length} bars`);
      return out;
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

/** 1-hour bars into 4-hour bars on fixed UTC blocks (00, 04, 08 …); a block that is not over yet is left out. */
export function toH4(b) {
  const out = { t: [], o: [], h: [], l: [], c: [] };
  const block = 4 * HOUR;
  for (let i = 0; i < b.t.length; i++) {
    const t = Math.floor(b.t[i] / block) * block;
    const n = out.t.length - 1;
    if (n >= 0 && out.t[n] === t) {
      out.h[n] = Math.max(out.h[n], b.h[i]);
      out.l[n] = Math.min(out.l[n], b.l[i]);
      out.c[n] = b.c[i];
    } else {
      out.t.push(t);
      out.o.push(b.o[i]);
      out.h.push(b.h[i]);
      out.l.push(b.l[i]);
      out.c.push(b.c[i]);
    }
  }
  if (out.t.length && out.t.at(-1) + block > Date.now()) for (const k of ["t", "o", "h", "l", "c"]) out[k].pop();
  return out;
}

// ---------- the test ----------

const tick = () => new Promise((r) => setImmediate(r));
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const sig6 = (v) => Number(v.toPrecision(6));

/**
 * Follows the signals: in at the next bar's open, out (and the other way) at the open after the opposite signal.
 * Returns closed trades [t0, t1, side, p0, p1, r%] and the trade still open, marked at the last close.
 */
function backtest(sig, b, cost) {
  const { t, o, c } = b;
  const trades = [];
  let side = 0;
  let p0 = 0;
  let t0 = 0;
  for (let i = 0; i < sig.length - 1; i++) {
    const s = sig[i];
    if (!s || s === side) continue;
    const px = o[i + 1];
    if (side) trades.push([t0, t[i + 1], side, p0, px, (side * (px / p0 - 1) - cost) * 100]);
    side = s;
    p0 = px;
    t0 = t[i + 1];
  }
  const last = c.length - 1;
  const open = side ? { side, t0, p0: sig6(p0), r: r4((side * (c[last] / p0 - 1) - cost) * 100) } : null;
  return { trades, open };
}

/**
 * [trades, wins, net %, profit factor (null without losses), max drawdown %, best %, worst %]. `open`: the result so far of
 * the trade still open, %. It is not counted as a trade, but a loss it is sitting on is part of the drop.
 */
function stats(trades, open = 0) {
  let wins = 0;
  let net = 0;
  let gw = 0;
  let gl = 0;
  let peak = 0;
  let dd = 0;
  let best = -Infinity;
  let worst = Infinity;
  for (const tr of trades) {
    const r = tr[5];
    if (r > 0) (wins++, (gw += r));
    else gl -= r;
    net += r;
    if (net > peak) peak = net;
    // from the top of the account, and never more than all of it: the same as summarize() in optimizer.mjs
    dd = Math.max(dd, Math.min(100, ((peak - net) / (100 + peak)) * 100));
    if (r > best) best = r;
    if (r < worst) worst = r;
  }
  if (!trades.length) return [0, 0, 0, null, 0, 0, 0];
  dd = Math.max(dd, Math.min(100, ((peak - net - open) / (100 + peak)) * 100));
  return [trades.length, wins, r4(net), gl > 0 ? r4(gw / gl) : null, r4(dd), r4(best), r4(worst)];
}

/** Runs every setting on one timeframe of one market, pausing between indicators so other requests get through. */
async function study(b, cost) {
  const end = b.t.at(-1);
  const reg = regimes(b);
  const at = new Map(b.t.map((t, i) => [t, i]));
  const summary = { from: b.t[0], to: end, bars: b.t.length, last: sig6(b.c.at(-1)), hold: {}, ind: {}, regime: regimeNow(b, reg) };
  const yearCovered = b.t[0] <= end - WINDOWS["1Y"] + DAY;
  const kept = {};
  for (const [w, ms] of Object.entries(WINDOWS)) {
    // buy and hold over the same period, to compare with
    const i = b.t.findIndex((x) => x >= end - ms);
    summary.hold[w] = i >= 0 && b.t[0] <= end - ms + DAY ? r4((b.c.at(-1) / b.o[i] - 1) * 100) : null;
  }
  for (const [ind, list] of Object.entries(SETTINGS)) {
    await tick();
    summary.ind[ind] = [];
    kept[ind] = [];
    for (const p of list) {
      const { trades, open } = backtest(signals(ind, p, b), b, cost);
      const w = {};
      for (const [k, ms] of Object.entries(WINDOWS)) {
        // only periods the history fully covers
        if (b.t[0] > end - ms + DAY) continue;
        w[k] = stats(trades.filter((x) => x[0] >= end - ms), open && open.t0 >= end - ms ? open.r : 0);
      }
      // out of sample: the 9 months before the last 3 (the last 3 are w["3M"])
      const year = trades.filter((x) => x[0] >= end - WINDOWS["1Y"]);
      const old = yearCovered ? stats(year.filter((x) => x[0] < end - WINDOWS["3M"])) : null;
      // the last year's trades by the regime of the bar that gave the signal (the one before the entry)
      const byReg = {};
      for (const x of year) {
        const id = reg.id[(at.get(x[0]) ?? 0) - 1];
        if (!id) continue;
        const v = (byReg[id] ||= [0, 0, 0]);
        v[0]++;
        if (x[5] > 0) v[1]++;
        v[2] += x[5];
      }
      for (const v of Object.values(byReg)) v[2] = r4(v[2]);
      summary.ind[ind].push({ p, now: open, w, old, reg: byReg });
      kept[ind].push(trades.slice(-KEEP_TRADES).map((x) => [x[0], x[1], x[2], sig6(x[3]), sig6(x[4]), r4(x[5])]));
    }
  }
  return { summary, trades: kept };
}

// ---------- daily run ----------

const save = db.prepare(`
  INSERT INTO indicator_study (symbol, tf, summary, trades, updated_at) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT (symbol, tf) DO UPDATE SET summary = excluded.summary, trades = excluded.trades, updated_at = excluded.updated_at`);
const state = { running: false, startedAt: null, finishedAt: null, errors: {} };
/** parsed rows, so pages don't parse JSON on every request: `${symbol}` -> { tf -> summary }, `${symbol}:${tf}` -> trades */
const cache = new Map();

async function runOne(inst) {
  const px = sourceOf(inst.id);
  const [h1, d1] = await Promise.all([barsOf(inst, "H1", { px }), barsOf(inst, "D1", { px })]);
  // a fast chart that can't be fetched keeps its last results and doesn't stop the others
  const fast = [];
  for (const tf of FAST_TFS)
    await barsOf(inst, tf, { px }).then((b) => fast.push([tf, b])).catch((e) => console.error(`[indicators] ${inst.id} ${tf}:`, String(e?.message || e).slice(0, 200)));
  const at = new Date().toISOString();
  for (const [tf, bars] of [...fast, ["H1", h1], ["H4", toH4(h1)], ["D1", d1]]) {
    const { summary, trades } = await study(bars, inst.cost);
    summary.px = px;
    save.run(inst.id, tf, JSON.stringify(summary), JSON.stringify(trades), at);
  }
  // scalping is tested by its own rules, on the same 5-minute prices
  const m5 = fast.find(([tf]) => tf === "M5")?.[1];
  if (m5)
    for (const tf of SCALP_TFS)
      saveScalpStudy(inst.id, tf, { px, ...(await studyScalp(tf === "M5" ? m5 : toM15(m5), SETTINGS, inst.cost)) });
  cache.delete(inst.id);
  for (const tf of STUDY_TFS) cache.delete(`${inst.id}:${tf}`);
}

/** Runs the whole study. A market whose data can't be fetched keeps its previous results. */
export async function runStudy() {
  if (state.running) return false;
  state.running = true;
  state.startedAt = new Date().toISOString();
  const t0 = Date.now();
  try {
    for (const inst of INSTRUMENTS) {
      try {
        await runOne(inst);
        delete state.errors[inst.id];
      } catch (e) {
        state.errors[inst.id] = String(e?.message || e).slice(0, 200);
        console.error(`[indicators] ${inst.id}:`, state.errors[inst.id]);
      }
    }
  } finally {
    state.running = false;
    state.finishedAt = new Date().toISOString();
  }
  console.log(`[indicators] study done in ${((Date.now() - t0) / 1000).toFixed(1)} s, ${Object.keys(state.errors).length} markets failed`);
  return true;
}

const lastUpdate = () => db.prepare("SELECT max(updated_at) AS at FROM indicator_study").get()?.at || null;

/**
 * Runs the study now if it never ran or is over a day old, then every day after 22:00 UTC (US markets closed).
 * INDICATOR_STUDY=off turns it off (e.g. a staging copy).
 */
export function startIndicatorStudy() {
  if (process.env.INDICATOR_STUDY === "off") return;
  let redone = false;
  let wasOrbex = "";
  const due = () => {
    const last = lastUpdate();
    if (!last) return true;
    // results saved before regimes were added: redo them now, the hourly checks need them
    // (once per start, so a market that can't be fetched doesn't make it run again and again)
    if (!redone && db.prepare(`SELECT 1 FROM indicator_study WHERE summary NOT LIKE '%"regime":%' LIMIT 1`).get()) return (redone = true);
    // the same once for results from before the 5 and 30 minute charts
    if (!redone && !db.prepare("SELECT 1 FROM indicator_study WHERE tf = 'M5' LIMIT 1").get()) return (redone = true);
    // and for the scalping style
    if (!redone && !scalpStudied()) return (redone = true);
    // Orbex's history arrived (or was repaired) after a market was last tested: test it again.
    // Once per change, not on every check.
    const orbex = INSTRUMENTS.filter((i) => sourceOf(i.id) === "orbex").map((i) => i.id);
    if (orbex.join() !== wasOrbex) {
      wasOrbex = orbex.join();
      if (orbex.some((id) => summaryOf(id)?.tf?.H1?.px !== "orbex" || summaryOf(id).updatedAt < completeSince(id))) return true;
    }
    const lastMs = new Date(last).getTime();
    if (Date.now() - lastMs > DAY + HOUR) return true;
    const today22 = new Date();
    today22.setUTCHours(22, 0, 0, 0);
    return Date.now() >= today22.getTime() && lastMs < today22.getTime();
  };
  const check = () => due() && runStudy().catch((e) => console.error("[indicators]", e));
  setTimeout(check, 20_000).unref();
  setInterval(check, 15 * 60_000).unref();
}

/** For the admin: when it last ran and how each market did. */
export function studyStatus() {
  const rows = db.prepare("SELECT symbol, min(updated_at) AS at FROM indicator_study GROUP BY symbol").all();
  const at = Object.fromEntries(rows.map((r) => [r.symbol, r.at]));
  return {
    on: process.env.INDICATOR_STUDY !== "off",
    running: state.running,
    startedAt: state.startedAt,
    finishedAt: state.finishedAt,
    lastUpdate: lastUpdate(),
    markets: INSTRUMENTS.map((i) => ({ id: i.id, updatedAt: at[i.id] || null, error: state.errors[i.id] || null, source: sourceOf(i.id) })),
  };
}

export function summaryOf(symbol) {
  if (cache.has(symbol)) return cache.get(symbol);
  const rows = db.prepare("SELECT tf, summary, updated_at FROM indicator_study WHERE symbol = ?").all(symbol);
  if (!rows.length) return null;
  const out = { symbol, updatedAt: rows.map((r) => r.updated_at).sort().at(-1), tf: {} };
  for (const r of rows) out.tf[r.tf] = JSON.parse(r.summary);
  cache.set(symbol, out);
  return out;
}

function tradesOf(symbol, tf) {
  const key = `${symbol}:${tf}`;
  if (cache.has(key)) return cache.get(key);
  const row = db.prepare("SELECT trades FROM indicator_study WHERE symbol = ? AND tf = ?").get(symbol, tf);
  const v = row ? JSON.parse(row.trades) : null;
  if (v) cache.set(key, v);
  return v;
}

/**
 * GET /api/indicators/:symbol             results of every setting, all timeframes
 * GET /api/indicators/:symbol/trades?tf=&ind=&k=   the last trades of one setting (k = its place in SETTINGS[ind])
 * `hidden(c, symbol, tf)`: this visitor's levels are locked and a trade is open there, so the price of its signal stays out.
 * @param {import("hono").Hono} app
 * @param {(c: any) => boolean} tooMany
 */
export function addIndicatorRoutes(app, tooMany, hidden = () => false) {
  const known = (s) => INSTRUMENTS.some((i) => i.id === s);
  app.get("/api/indicators/:symbol", (c) => {
    if (tooMany(c)) return c.json({ error: "slow down" }, 429);
    const symbol = c.req.param("symbol").toUpperCase();
    if (!known(symbol)) return c.json({ error: "unknown market" }, 404);
    const data = summaryOf(symbol);
    if (!data) return c.json({ error: "not ready", running: state.running }, 503);
    const shut = Object.keys(data.tf).filter((tf) => hidden(c, symbol, tf));
    c.header("Cache-Control", shut.length ? "no-store" : "private, max-age=300");
    if (!shut.length) return c.json(data);
    const bare = (t) => ({ ...t, ind: Object.fromEntries(Object.entries(t.ind).map(([k, list]) => [k, list.map((s) => (s.now ? { ...s, now: { ...s.now, p0: null } } : s))])) });
    return c.json({ ...data, tf: Object.fromEntries(Object.entries(data.tf).map(([tf, t]) => [tf, shut.includes(tf) ? bare(t) : t])) });
  });
  app.get("/api/indicators/:symbol/trades", (c) => {
    if (tooMany(c)) return c.json({ error: "slow down" }, 429);
    const symbol = c.req.param("symbol").toUpperCase();
    const tf = c.req.query("tf");
    const ind = c.req.query("ind");
    const k = Number(c.req.query("k"));
    if (!known(symbol) || !STUDY_TFS.includes(tf) || !SETTINGS[ind] || !Number.isInteger(k) || !SETTINGS[ind][k]) return c.json({ error: "bad request" }, 400);
    const list = tradesOf(symbol, tf)?.[ind]?.[k];
    if (!list) return c.json({ error: "not ready" }, 503);
    c.header("Cache-Control", "public, max-age=300");
    return c.json({ trades: list });
  });
}

export const _test = { signals, backtest, stats, study, toH4, sma, ema, rsi };
export { REGIMES, rsi, signals, sma };
