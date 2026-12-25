// The indicators themselves: pure functions, no database and no network, so the daily study (server/indicators.mjs) and
// the optimizer's worker thread (server/optimize-worker.mjs) run exactly the same formulas.

// ---------- indicator math (NaN until there is enough data) ----------

export function sma(x, n) {
  const out = new Array(x.length).fill(NaN);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < x.length; i++) {
    if (Number.isNaN(x[i])) {
      sum = 0;
      count = 0;
      continue;
    }
    sum += x[i];
    count++;
    if (count > n) sum -= x[i - n];
    if (count >= n) out[i] = sum / n;
  }
  return out;
}

/** EMA seeded with the average of its first n valid values. */
export function ema(x, n) {
  const out = new Array(x.length).fill(NaN);
  const k = 2 / (n + 1);
  let prev = NaN;
  let seed = 0;
  let count = 0;
  for (let i = 0; i < x.length; i++) {
    if (Number.isNaN(x[i])) continue;
    if (Number.isNaN(prev)) {
      seed += x[i];
      count++;
      if (count === n) prev = seed / n;
      else continue;
    } else prev = x[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

/** RSI with Wilder's smoothing. */
export function rsi(c, n) {
  const out = new Array(c.length).fill(NaN);
  let gain = 0;
  let loss = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1];
    const g = d > 0 ? d : 0;
    const l = d < 0 ? -d : 0;
    if (i <= n) {
      gain += g / n;
      loss += l / n;
      if (i < n) continue;
    } else {
      gain = (gain * (n - 1) + g) / n;
      loss = (loss * (n - 1) + l) / n;
    }
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

function stdev(x, n, mean) {
  const out = new Array(x.length).fill(NaN);
  for (let i = n - 1; i < x.length; i++) {
    if (Number.isNaN(mean[i])) continue;
    let s = 0;
    for (let j = i - n + 1; j <= i; j++) s += (x[j] - mean[i]) ** 2;
    out[i] = Math.sqrt(s / n);
  }
  return out;
}

const crossUp = (a, b, i) => a[i - 1] <= b[i - 1] && a[i] > b[i];
const crossDown = (a, b, i) => a[i - 1] >= b[i - 1] && a[i] < b[i];

/**
 * Signals for one setting: +1 buy, -1 sell, 0 nothing, decided on the close of bar i.
 * @returns {Int8Array}
 */
export function signals(ind, p, b) {
  const { h, l, c } = b;
  const n = c.length;
  const s = new Int8Array(n);
  const each = (fn) => {
    for (let i = 1; i < n; i++) s[i] = fn(i);
  };
  switch (ind) {
    case "sma":
    case "ema": {
      const ma = (ind === "sma" ? sma : ema)(c, p[0]);
      each((i) => (crossUp(c, ma, i) ? 1 : crossDown(c, ma, i) ? -1 : 0));
      break;
    }
    case "cross": {
      const f = ema(c, p[0]);
      const sl = ema(c, p[1]);
      each((i) => (crossUp(f, sl, i) ? 1 : crossDown(f, sl, i) ? -1 : 0));
      break;
    }
    case "macd": {
      const f = ema(c, p[0]);
      const sl = ema(c, p[1]);
      const m = f.map((v, i) => v - sl[i]);
      const sig = ema(m, p[2]);
      each((i) => (crossUp(m, sig, i) ? 1 : crossDown(m, sig, i) ? -1 : 0));
      break;
    }
    case "rsi": {
      const r = rsi(c, p[0]);
      const [, lo, hi] = p;
      // back out of oversold: buy; back out of overbought: sell
      each((i) => (r[i - 1] < lo && r[i] >= lo ? 1 : r[i - 1] > hi && r[i] <= hi ? -1 : 0));
      break;
    }
    case "bb": {
      const mid = sma(c, p[0]);
      const sd = stdev(c, p[0], mid);
      const up = mid.map((v, i) => v + p[1] * sd[i]);
      const dn = mid.map((v, i) => v - p[1] * sd[i]);
      // a close back inside the bands after one outside them
      each((i) => (c[i - 1] < dn[i - 1] && c[i] > dn[i] ? 1 : c[i - 1] > up[i - 1] && c[i] < up[i] ? -1 : 0));
      break;
    }
    case "stoch": {
      const [kn, dn, sm, lo, hi] = p;
      const raw = new Array(n).fill(NaN);
      for (let i = kn - 1; i < n; i++) {
        let hh = -Infinity;
        let ll = Infinity;
        for (let j = i - kn + 1; j <= i; j++) {
          if (h[j] > hh) hh = h[j];
          if (l[j] < ll) ll = l[j];
        }
        raw[i] = hh === ll ? 50 : ((c[i] - ll) / (hh - ll)) * 100;
      }
      const k = sma(raw, sm);
      const d = sma(k, dn);
      each((i) => (crossUp(k, d, i) && k[i] < lo ? 1 : crossDown(k, d, i) && k[i] > hi ? -1 : 0));
      break;
    }
    case "fib": {
      // the swing of the last N bars (before this one): after a move up, buy a bounce off the retracement level;
      // after a move down, sell a rejection at it
      const [len, f] = p;
      for (let i = len; i < n; i++) {
        let hi = -Infinity;
        let lo = Infinity;
        let iHi = 0;
        let iLo = 0;
        for (let j = i - len; j < i; j++) {
          if (h[j] > hi) (hi = h[j]), (iHi = j);
          if (l[j] < lo) (lo = l[j]), (iLo = j);
        }
        const range = hi - lo;
        if (range <= 0) continue;
        if (iLo < iHi) {
          const lvl = hi - f * range;
          if (l[i] <= lvl && c[i] > lvl) s[i] = 1;
        } else {
          const lvl = lo + f * range;
          if (h[i] >= lvl && c[i] < lvl) s[i] = -1;
        }
      }
      break;
    }
  }
  return s;
}
