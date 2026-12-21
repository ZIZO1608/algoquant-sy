// Market regime: is a market trending up, trending down, moving sideways, unusually wild, or none of these clearly?
//
// A plain rule, not a trained model, so anyone can check it by hand. On every bar it looks only at bars up to that one:
// - ADX(14): how strong the trend is, whichever way. 25 and over is a trend, under 20 is no trend.
// - +DI / -DI and the 50-bar EMA: which way the trend goes.
// - ATR(14) as a share of the price, ranked against the last 250 bars: is the market moving a lot more than usual.
//
//   ADX >= 25, +DI > -DI and price above EMA 50   -> "up"
//   ADX >= 25, -DI > +DI and price below EMA 50   -> "down"
//   otherwise, volatility in its top 20%           -> "volatile"
//   otherwise, ADX < 20                            -> "range"
//   otherwise                                      -> "unclear" (between states, or the signs disagree)
//
// The study (server/indicators.mjs) tags every trade with the regime when it was decided, so each setting gets a record
// per regime, and the hourly signals (server/signals.mjs) only pass on a signal whose settings worked in today's regime.

export const REGIMES = ["up", "down", "range", "volatile", "unclear"];
const N = 14;
const RANK = 250;

function ema(x, n) {
  const out = new Array(x.length).fill(NaN);
  const k = 2 / (n + 1);
  let prev = NaN;
  let seed = 0;
  for (let i = 0; i < x.length; i++) {
    if (Number.isNaN(prev)) {
      seed += x[i];
      if (i === n - 1) prev = seed / n;
      else continue;
    } else prev = x[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

/** ADX, +DI and -DI with Wilder's smoothing; NaN until there is enough data. */
export function adx(b, n = N) {
  const { h, l, c } = b;
  const len = c.length;
  const out = { adx: new Array(len).fill(NaN), pdi: new Array(len).fill(NaN), mdi: new Array(len).fill(NaN), atr: new Array(len).fill(NaN) };
  let tr = 0, pdm = 0, mdm = 0, dxSum = 0, adxPrev = NaN;
  for (let i = 1; i < len; i++) {
    const up = h[i] - h[i - 1];
    const dn = l[i - 1] - l[i];
    const t = Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
    const p = up > dn && up > 0 ? up : 0;
    const m = dn > up && dn > 0 ? dn : 0;
    if (i <= n) {
      tr += t;
      pdm += p;
      mdm += m;
      if (i < n) continue;
    } else {
      tr = tr - tr / n + t;
      pdm = pdm - pdm / n + p;
      mdm = mdm - mdm / n + m;
    }
    out.atr[i] = tr / n;
    const pdi = tr > 0 ? (100 * pdm) / tr : 0;
    const mdi = tr > 0 ? (100 * mdm) / tr : 0;
    out.pdi[i] = pdi;
    out.mdi[i] = mdi;
    const dx = pdi + mdi > 0 ? (100 * Math.abs(pdi - mdi)) / (pdi + mdi) : 0;
    if (Number.isNaN(adxPrev)) {
      dxSum += dx;
      if (i === 2 * n - 1) adxPrev = dxSum / n;
      else continue;
    } else adxPrev = (adxPrev * (n - 1) + dx) / n;
    out.adx[i] = adxPrev;
  }
  return out;
}

/**
 * The regime of every bar, using only that bar and the ones before it.
 * @returns {{ id: (string|null)[], adx: number[], pdi: number[], mdi: number[], ema: number[], volRank: number[] }}
 */
export function regimes(b) {
  const len = b.c.length;
  const a = adx(b);
  const e = ema(b.c, 50);
  const vol = a.atr.map((v, i) => v / b.c[i]);
  const volRank = new Array(len).fill(NaN);
  const id = new Array(len).fill(null);
  for (let i = 0; i < len; i++) {
    if (Number.isNaN(a.adx[i]) || Number.isNaN(e[i]) || Number.isNaN(vol[i])) continue;
    // how many of the last RANK bars moved less than this one (needs a fair history first)
    const from = Math.max(0, i - RANK + 1);
    let below = 0, seen = 0;
    for (let j = from; j <= i; j++) {
      if (Number.isNaN(vol[j])) continue;
      seen++;
      if (vol[j] < vol[i]) below++;
    }
    if (seen < 50) continue;
    volRank[i] = below / seen;
    const strong = a.adx[i] >= 25;
    if (strong && a.pdi[i] > a.mdi[i] && b.c[i] > e[i]) id[i] = "up";
    else if (strong && a.mdi[i] > a.pdi[i] && b.c[i] < e[i]) id[i] = "down";
    else if (volRank[i] >= 0.8) id[i] = "volatile";
    else if (a.adx[i] < 20) id[i] = "range";
    else id[i] = "unclear";
  }
  return { id, adx: a.adx, pdi: a.pdi, mdi: a.mdi, ema: e, volRank };
}

const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);

/** Where a market stands now, with the numbers behind it and since when; null without enough history. */
export function regimeNow(b, r = regimes(b)) {
  const i = b.c.length - 1;
  const id = r.id[i];
  if (!id) return null;
  let k = i;
  while (k > 0 && r.id[k - 1] === id) k--;
  // the share of the last 250 bars (or all there are) spent in each regime
  const share = {};
  const from = Math.max(0, i - RANK + 1);
  let n = 0;
  for (let j = from; j <= i; j++) if (r.id[j]) (share[r.id[j]] = (share[r.id[j]] || 0) + 1), n++;
  for (const k2 of Object.keys(share)) share[k2] = Math.round((share[k2] / n) * 100);
  return {
    id,
    since: b.t[k],
    bars: i - k + 1,
    adx: r1(r.adx[i]),
    pdi: r1(r.pdi[i]),
    mdi: r1(r.mdi[i]),
    aboveEma: b.c[i] > r.ema[i],
    volRank: Math.round(r.volRank[i] * 100),
    share,
  };
}
