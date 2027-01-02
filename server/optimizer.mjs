// The search behind "Find the best numbers": tries every sensible setting of one indicator on one market and returns
// the numbers that worked, for buying and selling together and for each side alone. Pure functions (no database, no
// network): server/optimize-worker.mjs runs them in their own thread, server/optimize.mjs feeds it and answers the page.
//
// How it stays honest. Trying hundreds of settings always finds one that looks great by luck, so:
// - the history is cut in two: the first 70% picks the numbers, the last 30% is never looked at until they are picked,
//   and the page shows how they did there;
// - a setting is scored together with its neighbours (RSI 14 with 11 and 17), so a lone lucky number doesn't win;
// - a setting needs enough trades to be considered, every trade pays the market's spread, and a candle that touches both
//   the stop and the target counts as the stop.
import { signals } from "./indicator-math.mjs";
import { adx, regimes } from "./regime.mjs";

const DAY = 864e5;
const TRAIN = 0.7;
/** A scalp: stop and target in ATR(14), and out after an hour whatever happened. */
export const SCALP_MS = 3600_000;
export const SCALP_LEVELS = [1.5, 3];

const MA = [5, 8, 10, 13, 16, 20, 25, 30, 34, 40, 50, 60, 75, 89, 100, 120, 144, 170, 200];
/**
 * What is tried, per indicator: one list per number, and `ok` for combinations that make no sense.
 * The order is that of SETTINGS in server/indicators.mjs, so signals() takes them as they are.
 */
export const GRID = {
  sma: { dims: [MA] },
  ema: { dims: [MA] },
  cross: { dims: [[3, 5, 8, 10, 13, 16, 20, 25, 30, 40, 50], [15, 20, 26, 30, 40, 50, 75, 100, 150, 200]], ok: ([f, s]) => f <= s * 0.7 },
  macd: { dims: [[5, 6, 8, 10, 12, 15, 19], [13, 17, 21, 26, 30, 35, 39, 50], [5, 7, 9, 12]], ok: ([f, s]) => f <= s * 0.7 },
  rsi: { dims: [[5, 7, 9, 11, 14, 17, 21, 25, 28], [15, 20, 25, 30, 35, 40], [60, 65, 70, 75, 80, 85]] },
  bb: { dims: [[10, 14, 20, 26, 34, 50], [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3]] },
  stoch: { dims: [[5, 8, 14, 21], [3, 5], [3, 5], [10, 15, 20, 25, 30], [70, 75, 80, 85, 90]] },
  fib: { dims: [[20, 30, 50, 75, 100, 150], [0.236, 0.382, 0.5, 0.618, 0.786]] },
};
/** The limits for numbers a visitor types: [min, max, whole number?] for each place. */
export const LIMITS = {
  sma: [[2, 400, 1]],
  ema: [[2, 400, 1]],
  cross: [[2, 200, 1], [3, 400, 1]],
  macd: [[2, 100, 1], [3, 200, 1], [2, 50, 1]],
  rsi: [[2, 100, 1], [1, 49, 0], [51, 99, 0]],
  bb: [[3, 200, 1], [0.5, 5, 0]],
  stoch: [[3, 100, 1], [1, 20, 1], [1, 20, 1], [1, 49, 0], [51, 99, 0]],
  fib: [[5, 200, 1], [0.05, 0.95, 0]],
};
export const EXITS = {
  signal: { dims: [] },
  days: { dims: [[1, 2, 3, 5, 10, 20]], limits: [[0.25, 90]] },
  // stop and target in ATR(14): the market's own usual candle size, so the same numbers fit gold and the euro
  sltp: { dims: [[1, 1.5, 2, 3], [1, 1.5, 2, 3, 4, 6]], limits: [[0.25, 10], [0.25, 20]] },
  // one fixed rule, the one the scalping opportunities follow (server/scalp.mjs)
  scalp: { dims: [] },
};
export const VOLS = ["any", "calm", "normal", "high"];
export const SOURCES = ["close", "average"];
const MIN_TRAIN = { M5: 30, M15: 30, H1: 40, H4: 25, D1: 20 };
const MIN_TEST = 10;

const within = (list, limits) => Array.isArray(list) && list.length === limits.length && list.every((v, i) => Number.isFinite(v) && v >= limits[i][0] && v <= limits[i][1] && (!limits[i][2] || Number.isInteger(v)));
/** Are these numbers something signals() can work with? */
export const validParams = (ind, p) => Object.hasOwn(LIMITS, ind) && within(p, LIMITS[ind]) && (!["cross", "macd"].includes(ind) || p[0] < p[1]);
export const validExit = (exit, x) => Object.hasOwn(EXITS, exit) && within(x, EXITS[exit].limits ?? []);

/** Bars whose close is the average price (H+L+C)/3, for an indicator applied to "Typical Price" in MetaTrader. */
export const withSource = (b, src) => (src === "average" ? { ...b, c: b.c.map((c, i) => (b.h[i] + b.l[i] + c) / 3) } : b);

/** calm, normal or high: how much a bar moves, ranked against the 250 before it. */
export const volState = (rank) => (Number.isNaN(rank) ? null : rank < 1 / 3 ? "calm" : rank < 2 / 3 ? "normal" : "high");

/** Everything about the bars that doesn't depend on the setting being tried, worked out once. */
export function prepare(b) {
  const n = b.c.length;
  const vol = regimes(b).volRank.map(volState);
  let step = Infinity; // one candle
  for (let i = 1; i < Math.min(n, 300); i++) step = Math.min(step, b.t[i] - b.t[i - 1]);
  return { n, atr: adx(b).atr, vol, split: Math.floor(n * TRAIN), step, after: new Map() };
}
/** Only the candles where an indicator changes side: what counts as a new signal for a scalp. */
export function flips(sig) {
  let side = 0;
  return sig.map((s) => (s && s !== side ? (side = s) : 0));
}
/** For each bar, the first bar at least `days` later (n when there is none). */
function barAfter(b, pre, days) {
  if (pre.after.has(days)) return pre.after.get(days);
  const out = new Int32Array(pre.n);
  let j = 0;
  for (let i = 0; i < pre.n; i++) {
    while (j < pre.n && b.t[j] < b.t[i] + days * DAY) j++;
    out[i] = j;
  }
  pre.after.set(days, out);
  return out;
}

/**
 * Every closed trade of one side: in at the open after the signal, one at a time, out by the chosen rule.
 * `from`/`to` limit the bars whose signals count; a trade still open at `to` is left out, so nothing from the last
 * 30% leaks into the search. Each trade: [entry bar, exit bar, side, entry price, exit price, result %].
 */
export function trade(sig, side, b, pre, exit, x, cost, { vol = "any", from = 0, to = pre.n } = {}) {
  const { o, h, l } = b;
  const out = [];
  const after = exit === "days" ? barAfter(b, pre, x[0]) : null;
  let i = from;
  while (i < to - 1) {
    if (sig[i] !== side || (vol !== "any" && pre.vol[i] !== vol)) {
      i++;
      continue;
    }
    const e = i + 1;
    const p0 = o[e];
    let j = -1; // the bar it ends on
    let p1 = 0;
    let next = 0; // the first bar whose signal may open another one
    if (exit === "signal") {
      for (let k = e; k < to - 1; k++)
        if (sig[k] === -side) {
          j = k + 1;
          break;
        }
      if (j > 0) p1 = o[j];
      next = j - 1;
    } else if (exit === "days") {
      j = after[e];
      if (j >= to) j = -1;
      else p1 = o[j];
      next = j - 1;
    } else {
      const a = pre.atr[i];
      if (!(a > 0)) {
        i++;
        continue;
      }
      const scalp = exit === "scalp";
      // the market shut right after the signal: there was no next candle to get in on
      if (scalp && b.t[e] - b.t[i] > pre.step) {
        i++;
        continue;
      }
      const [far, near] = scalp ? [SCALP_LEVELS[1], SCALP_LEVELS[0]] : [x[1], x[0]];
      const stop = p0 - side * near * a;
      const target = p0 + side * far * a;
      const end = scalp ? b.t[e] + SCALP_MS : Infinity;
      for (let k = e; k < to; k++) {
        if (b.t[k] >= end) {
          // the hour is over: out at the last price in it
          p1 = b.c[k - 1];
          j = k - 1;
          break;
        }
        // opened past a level (a weekend gap): that open is the price you really get
        if (k > e && side * (o[k] - stop) <= 0) p1 = o[k];
        else if (k > e && side * (o[k] - target) >= 0) p1 = o[k];
        else if (side === 1 ? l[k] <= stop : h[k] >= stop) p1 = stop;
        else if (side === 1 ? h[k] >= target : l[k] <= target) p1 = target;
        else continue;
        j = k;
        break;
      }
      next = j;
    }
    if (j < 0) break; // still open at the end
    out.push([e, j, side, p0, p1, (side * (p1 / p0 - 1) - cost) * 100]);
    i = Math.max(next, e);
  }
  return out;
}

const r2 = (v) => Math.round(v * 100) / 100;
/** n trades, wins, net %, profit factor (null without losses), max drawdown %, average trade %. */
export function summarize(trades) {
  let wins = 0, net = 0, gw = 0, gl = 0, peak = 0, dd = 0;
  for (const tr of [...trades].sort((a, b) => a[1] - b[1])) {
    const r = tr[5];
    if (r > 0) (wins++, (gw += r));
    else gl -= r;
    net += r;
    peak = Math.max(peak, net);
    // measured from the top of the account (100% + the gains so far), and an account can't lose more than all of it
    dd = Math.max(dd, Math.min(100, ((peak - net) / (100 + peak)) * 100));
  }
  const n = trades.length;
  return { n, wins, net: r2(net), pf: gl > 0 ? r2(gw / gl) : null, dd: r2(dd), avg: n ? Math.round((net / n) * 1e3) / 1e3 : 0 };
}
/** How far the average trade is from zero, in standard errors: rewards steady results over a few big wins. */
export function score(rs, min) {
  const n = rs.length;
  if (n < min) return NaN;
  let sum = 0;
  for (const r of rs) sum += r;
  const mean = sum / n;
  let v = 0;
  for (const r of rs) v += (r - mean) ** 2;
  const sd = Math.sqrt(v / n);
  return sd > 0 ? (mean / sd) * Math.sqrt(n) : 0;
}

/**
 * How the unseen part went. held: it made money there, by more than luck usually gives (its average trade is over one
 * standard error above zero). weak: a gain that small is often luck. failed: it lost. few: too few trades to say.
 */
export function verdictOf(trades) {
  const t = summarize(trades);
  if (t.n < MIN_TEST) return "few";
  if (t.net <= 0) return "failed";
  return (t.pf === null || t.pf >= 1.1) && score(trades.map((tr) => tr[5]), MIN_TEST) >= 1 ? "held" : "weak";
}

/** All index combinations of a list of dimensions. */
function* indexes(dims, at = []) {
  if (at.length === dims.length) yield at;
  else for (let i = 0; i < dims[at.length].length; i++) yield* indexes(dims, [...at, i]);
}

const SIDES = { both: [1, -1], buy: [1], sell: [-1] };

/** One setting in full: how it did where it was picked, on the unseen part, by volatility, and its running total. */
function report(b, sb, pre, { ind, p, exit, x, side, cost, vol }) {
  const sig = exit === "scalp" ? flips(signals(ind, p, sb)) : signals(ind, p, sb);
  const all = (opt) => SIDES[side].flatMap((s) => trade(sig, s, b, pre, exit, x, cost, opt));
  const train = all({ vol, to: pre.split });
  const test = all({ vol, from: pre.split });
  const list = [...train, ...test].sort((a, c) => a[1] - c[1]);
  const byVol = {};
  for (const v of ["calm", "normal", "high"]) byVol[v] = summarize(list.filter((tr) => pre.vol[tr[0] - 1] === v));
  let sum = 0;
  const curve = list.map((tr) => [b.t[tr[1]], r2((sum += tr[5]))]);
  const step = Math.ceil(curve.length / 160);
  // where it stands now: the last signal of the wanted side(s)
  let last = null;
  for (let i = sig.length - 1; i >= 0 && !last; i--) if (sig[i] && SIDES[side].includes(sig[i])) last = { side: sig[i], t: b.t[i], p: b.c[i], age: sig.length - 1 - i };
  const verdict = verdictOf(test);
  // most settings lose on trades this short: the best of them can still be one that lost on the prices that picked it
  const luck = exit === "scalp" && verdict === "held" && summarize(train).net <= 0;
  return { p, x, train: summarize(train), test: summarize(test), verdict: luck ? "weak" : verdict, byVol, curve: curve.filter((_, i) => i % step === 0 || i === curve.length - 1), last };
}

function context(b, pre, tf) {
  const i = pre.n - 1;
  return {
    tf, from: b.t[0], split: b.t[pre.split], to: b.t[i], bars: pre.n, price: b.c[i],
    atr: pre.atr[i], vol: pre.vol[i], minTest: MIN_TEST,
  };
}

/** The best numbers for both sides together, for buying only and for selling only (null when nothing had enough trades). */
export function optimize(b, { ind, tf, exit = "signal", vol = "any", src = "close", cost }) {
  const pre = prepare(b);
  const sb = withSource(b, src);
  const { dims, ok } = GRID[ind];
  const xd = EXITS[exit].dims;
  // a filter keeps about a third of the signals
  const min = vol === "any" ? MIN_TRAIN[tf] : Math.ceil(MIN_TRAIN[tf] / 2);
  const cells = [];
  const byKey = new Map();
  for (const at of indexes(dims)) {
    const p = at.map((i, d) => dims[d][i]);
    if (ok && !ok(p)) continue;
    const sig = exit === "scalp" ? flips(signals(ind, p, sb)) : signals(ind, p, sb);
    for (const xi of indexes(xd)) {
      const x = xi.map((i, d) => xd[d][i]);
      const buy = trade(sig, 1, b, pre, exit, x, cost, { vol, to: pre.split }).map((tr) => tr[5]);
      const sell = trade(sig, -1, b, pre, exit, x, cost, { vol, to: pre.split }).map((tr) => tr[5]);
      const cell = { at: [...at, ...xi], p, x, s: { both: score(buy.concat(sell), min), buy: score(buy, Math.ceil(min / 2)), sell: score(sell, Math.ceil(min / 2)) } };
      cells.push(cell);
      byKey.set(cell.at.join(), cell);
    }
  }
  const best = {};
  for (const side of Object.keys(SIDES)) {
    let top = null;
    let topScore = -Infinity;
    for (const c of cells) {
      if (Number.isNaN(c.s[side])) continue;
      let sum = 0;
      let n = 0;
      for (let d = 0; d < c.at.length; d++)
        for (const step of [-1, 1]) {
          const near = byKey.get(c.at.map((v, k) => (k === d ? v + step : v)).join());
          if (!near) continue; // the edge of the grid
          sum += Number.isNaN(near.s[side]) ? 0 : near.s[side];
          n++;
        }
      const total = n ? (c.s[side] + sum / n) / 2 : c.s[side];
      if (total > topScore) (topScore = total), (top = c);
    }
    best[side] = top && report(b, sb, pre, { ind, p: top.p, exit, x: top.x, side, cost, vol });
  }
  return { ...context(b, pre, tf), tried: cells.length, best };
}

/** The same report for numbers the visitor typed. */
export function tryOwn(b, { ind, tf, p, exit = "signal", x = [], vol = "any", src = "close", cost }) {
  const pre = prepare(b);
  const sb = withSource(b, src);
  return { ...context(b, pre, tf), best: Object.fromEntries(Object.keys(SIDES).map((side) => [side, report(b, sb, pre, { ind, p, exit, x, side, cost, vol })])) };
}
