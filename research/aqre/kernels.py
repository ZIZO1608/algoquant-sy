"""The arithmetic that runs millions of times, compiled by Numba.

One rule decides how a trade ends, `walk`, and everything uses it: the search, the final check and the live signals.
Prices in the path are Bid. A buy opens at Ask and closes at Bid; a sell opens at Bid and closes at Ask. That is the only
place the spread is paid.
"""

import math

import numpy as np
from numba import njit, prange

CENSORED, TP, SL, TIME = 0, 1, 2, 3
REASONS = {CENSORED: "CENSORED", TP: "TP_FIRST", SL: "SL_FIRST", TIME: "TIME_FIRST"}


@njit(cache=True)
def walk(t, o, h, l, sp, side, k0, sl, tp, expiry):
    """First barrier from path row k0 on. Returns (reason, row, price before slippage, stop and target in one candle).
    At a row's open the time limit comes first, then a gap past the stop, which fills at that worse price. A gap past the
    target still fills at the target. When one candle touches both, the order is unknown: it counts as the stop."""
    for k in range(k0, len(t)):
        ask = 0.0 if side == 1 else sp[k]
        op = o[k] + ask
        if t[k] >= expiry:
            return TIME, k, op, False
        hi, lo = h[k] + ask, l[k] + ask
        if side == 1:
            if op <= sl:
                return SL, k, op, False
            if op >= tp:
                return TP, k, tp, False
            if lo <= sl:
                return SL, k, sl, hi >= tp
            if hi >= tp:
                return TP, k, tp, False
        else:
            if op >= sl:
                return SL, k, op, False
            if op <= tp:
                return TP, k, tp, False
            if hi >= sl:
                return SL, k, sl, lo <= tp
            if lo <= tp:
                return TP, k, tp, False
    return CENSORED, len(t) - 1, math.nan, False


@njit(cache=True)
def fill_price(o, sp, side, k, slip):
    """Entry at the open of row k, slippage included."""
    return o[k] + sp[k] * (1.0 + slip) if side == 1 else o[k] - sp[k] * slip


@njit(cache=True)
def levels(entry, side, s, p, tick, min_stop):
    """Stop and target on valid ticks, or NaN when the plan is not valid. The risk is never rounded down."""
    if not (s > 0 and p > 0) or not math.isfinite(s) or not math.isfinite(p) or s < min_stop:
        return math.nan, math.nan
    eps = 1e-7
    if side == 1:
        sl = math.floor((entry - s) / tick + eps) * tick
        tp = math.floor((entry + p) / tick + eps) * tick
        ok = sl > 0 and sl < entry < tp
    else:
        sl = math.ceil((entry + s) / tick - eps) * tick
        tp = math.ceil((entry - p) / tick - eps) * tick
        ok = tp > 0 and tp < entry < sl
    return (sl, tp) if ok else (math.nan, math.nan)


@njit(cache=True)
def net_r(entry, exit_px, reason, side, risk, sp_exit, slip, commission, swap_per_day, days):
    """(gross, net) of one trade in units of its risk. Slippage only where the order is a market order."""
    out = exit_px if reason == TP else exit_px - side * sp_exit * slip
    gross = side * (out - entry)
    cost = entry * (commission + swap_per_day * days)
    return gross / risk, (gross - cost) / risk


@njit(parallel=True, cache=True)
def outcome_table(t, o, h, l, sp, entry_k, exp_t, exp_k, dist_s, dist_p, hz, tick, min_stop, slip, commission, swap):
    """Result of a trade opened after every candle, in both directions, for a block of exits.
    dist_s, dist_p: [exit, side, candle]. hz: which horizon each exit uses. Trades whose time limit lies past the data stay NaN,
    so a quick win is never counted while a slow loss is still open."""
    X, _, B = dist_s.shape
    R = np.full((X, 2, B), np.nan, dtype=np.float32)
    K = np.zeros((X, 2, B), dtype=np.int32)
    n = len(t)
    for x in prange(X):
        for b in range(B):
            k0 = entry_k[b]
            if k0 < 0 or exp_k[hz[x], b] >= n:
                continue
            for d in range(2):
                side = 1 if d == 0 else -1
                entry = fill_price(o, sp, side, k0, slip)
                sl, tp = levels(entry, side, dist_s[x, d, b], dist_p[x, d, b], tick, min_stop * sp[k0])
                if math.isnan(sl):
                    continue
                reason, k, px, _ = walk(t, o, h, l, sp, side, k0, sl, tp, exp_t[hz[x], b])
                _, r = net_r(entry, px, reason, side, abs(entry - sl), sp[k], slip, commission, swap, (t[k] - t[k0]) // 86400000)
                R[x, d, b] = r
                K[x, d, b] = k
    return R, K


@njit(parallel=True, cache=True)
def pick(ptr, ev_bar, ev_dir, R, K, hz, entry_k, exp_k, Tk, Wk, min_n, first_x, n_exits, score, best, chunks):
    """For every study date and window: which entry + exit did best on what was known then.
    A trade counts for a date only when even its time limit had passed by then (purge). One position at a time.
    score/best: [chunk, window, date], kept between calls so exits can come in blocks. Ties go to the lower id."""
    E, X = len(ptr) - 1, R.shape[0]
    nW, nT = Wk.shape
    longest = 0
    for e in range(E):
        longest = max(longest, ptr[e + 1] - ptr[e])
    for c in prange(chunks):
        a, z = E * c // chunks, E * (c + 1) // chunks
        ek = np.empty(longest, np.int64)
        xk = np.empty(longest, np.int64)
        s1 = np.empty(longest + 1)
        s2 = np.empty(longest + 1)
        lo = np.zeros(nW, np.int64)
        for e in range(a, z):
            if ptr[e + 1] - ptr[e] < min_n:
                continue
            for x in range(X):
                m, busy, h = 0, -1, hz[x]
                s1[0] = s2[0] = 0.0
                for i in range(ptr[e], ptr[e + 1]):
                    b, d = ev_bar[i], ev_dir[i]
                    r = R[x, d, b]
                    if math.isnan(r) or entry_k[b] < busy:
                        continue
                    busy = K[x, d, b]
                    ek[m], xk[m] = entry_k[b], exp_k[h, b]
                    s1[m + 1], s2[m + 1] = s1[m] + r, s2[m] + float(r) * r
                    m += 1
                if m < min_n:
                    continue
                combo = e * n_exits + first_x + x
                hi = 0
                lo[:] = 0
                for j in range(nT):
                    while hi < m and xk[hi] < Tk[j]:
                        hi += 1
                    for w in range(nW):
                        if Wk[w, j] < 0:
                            continue
                        while lo[w] < hi and ek[lo[w]] < Wk[w, j]:
                            lo[w] += 1
                        n = hi - lo[w]
                        if n < min_n:
                            continue
                        mean = (s1[hi] - s1[lo[w]]) / n
                        if mean <= 0:
                            continue
                        var = max((s2[hi] - s2[lo[w]]) / n - mean * mean, 1e-6)
                        v = mean / math.sqrt(var / n)
                        if v > score[c, w, j] or (v == score[c, w, j] and combo < best[c, w, j]):
                            score[c, w, j] = v
                            best[c, w, j] = combo


@njit(cache=True)
def trades(t, o, h, l, sp, bars, sides, entry_k, exp_t, exp_k, ds, dp, busy, tick, min_stop, slip, commission, swap, cost_x):
    """The same trades with every detail, one at a time in order. Rows: candle, side, entry row, exit row, reason, entry,
    stop, target, exit, gross R, net R, MFE R, MAE R (until the exit), unclear candle. `cost_x` multiplies every cost."""
    out = np.empty((len(bars), 14))
    m = 0
    n = len(t)
    csp = sp * cost_x
    for i in range(len(bars)):
        b, side, k0 = bars[i], sides[i], entry_k[bars[i]]
        if k0 < 0 or k0 < busy or exp_k[b] >= n:
            continue
        entry = fill_price(o, csp, side, k0, slip)
        sl, tp = levels(entry, side, ds[0 if side == 1 else 1, b], dp[0 if side == 1 else 1, b], tick, min_stop * sp[k0])
        if math.isnan(sl):
            continue
        reason, k, px, both = walk(t, o, h, l, csp, side, k0, sl, tp, exp_t[b])
        risk = abs(entry - sl)
        gross, net = net_r(entry, px, reason, side, risk, csp[k], slip, commission * cost_x, swap * cost_x, (t[k] - t[k0]) // 86400000)
        mfe, mae = excursion(h, l, csp, side, entry, k0, k)
        if reason == SL:
            mae = max(mae, side * (entry - px))
        elif reason == TP:
            mfe = max(mfe, side * (px - entry))
        row = out[m]
        row[0], row[1], row[2], row[3], row[4], row[5], row[6] = b, side, k0, k, reason, entry, sl
        row[7], row[8], row[9], row[10], row[11], row[12], row[13] = tp, px, gross, net, mfe / risk, mae / risk, both
        m += 1
        busy = k
    return out[:m]


@njit(cache=True)
def excursion(h, l, sp, side, entry, k0, k1):
    """Largest move for and against the trade over rows k0 .. k1 - 1."""
    mfe = mae = 0.0
    for k in range(k0, k1):
        ask = 0.0 if side == 1 else sp[k]
        up, down = h[k] + ask - entry, entry - l[k] - ask
        mfe = max(mfe, up if side == 1 else down)
        mae = max(mae, down if side == 1 else up)
    return mfe, mae


@njit(parallel=True, cache=True)
def full_excursions(o, h, l, sp, entry_k, exp_k, slip):
    """MFE and MAE over the whole horizon for a trade opened after every candle: [side, candle]. NaN when not over yet."""
    B, n = len(entry_k), len(o)
    mfe, mae = np.full((2, B), np.nan), np.full((2, B), np.nan)
    for b in prange(B):
        if entry_k[b] < 0 or exp_k[b] >= n:
            continue
        for d in range(2):
            side = 1 if d == 0 else -1
            mfe[d, b], mae[d, b] = excursion(h, l, sp, side, fill_price(o, sp, side, entry_k[b], slip), entry_k[b], exp_k[b])
    return mfe, mae


@njit(cache=True)
def past_quantiles(v, exp_k, now_k, lookback, qs):
    """For every candle: quantiles of the last `lookback` values whose horizon had ended before that candle closed.
    The window stays sorted as it moves: one value in, one out."""
    B = len(v)
    out = np.full((len(qs), B), np.nan)
    w = np.empty(lookback + 1)
    m = j = 0
    for b in range(B):
        while j < b and exp_k[j] < now_k[b]:
            if not math.isnan(v[j]):
                i = np.searchsorted(w[:m], v[j])
                for z in range(m, i, -1):
                    w[z] = w[z - 1]
                w[i] = v[j]
                m += 1
            if j >= lookback and not math.isnan(v[j - lookback]):
                i = np.searchsorted(w[:m], v[j - lookback])
                for z in range(i, m - 1):
                    w[z] = w[z + 1]
                m -= 1
            j += 1
        if j < lookback or m < lookback // 2 or m == 0:
            continue
        for q in range(len(qs)):
            pos = qs[q] * (m - 1)
            i = int(pos)
            out[q, b] = w[i] + (pos - i) * (w[min(i + 1, m - 1)] - w[i])
    return out
