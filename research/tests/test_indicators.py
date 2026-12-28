"""AC-01: every formula against a slow, literal version of the handbook's equations (3.6), and the signal rules (3.7)."""

import math

import numpy as np
import pytest

from aqre import indicators as I
from aqre.bars import Bars

rng = np.random.default_rng(5)
C = 100 + np.cumsum(rng.normal(0, 1, 400))
O = np.append(100, C[:-1])
H, L = np.maximum(O, C) + rng.random(400), np.minimum(O, C) - rng.random(400)
T = np.arange(400) * 60_000
B = Bars("M1", T, T + 60_000, O, H, L, C)


def lines(name, *p):
    return I.REGISTRY[name].lines(B, p, {})


def slow(fn, n, start=None):
    return np.array([fn(i) if i >= (n - 1 if start is None else start) else math.nan for i in range(400)])


def slow_wilder(x, n, first):
    out = [math.nan] * len(x)
    v = sum(x[first:first + n]) / n
    out[first + n - 1] = v
    for i in range(first + n, len(x)):
        v = (v * (n - 1) + x[i]) / n
        out[i] = v
    return np.array(out)


def same(a, b):
    np.testing.assert_allclose(a, b, rtol=1e-9, atol=1e-8)


def test_averages():
    same(I.sma(C, 9), slow(lambda i: C[i - 8:i + 1].mean(), 9))
    e, out = C[:9].mean(), [math.nan] * 8
    out.append(e)
    for x in C[9:]:
        e = 0.2 * x + 0.8 * e
        out.append(e)
    same(I.ema(C, 9), out)


def test_macd():
    x = lines("MACD", 8, 34, 11)
    same(x["macd"], I.ema(C, 8) - I.ema(C, 34))
    assert np.isnan(x["macd"][:33]).all() and np.isnan(x["signal"][:43]).all() and not np.isnan(x["signal"][43:]).any()


def test_rsi():
    d = np.diff(C, prepend=0)
    g, l = slow_wilder(np.maximum(d, 0), 14, 1), slow_wilder(np.maximum(-d, 0), 14, 1)
    same(lines("RSI", 14, 30, 70)["rsi"], 100 - 100 / (1 + g / l))
    # Wilder's own example, as published with the formula
    w = np.array([44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.00])
    assert I.rsi(w, 14)[14] == pytest.approx(70.46, abs=0.1)
    assert I.rsi(np.arange(1.0, 20), 5)[-1] == 100 and I.rsi(np.full(20, 5.0), 5)[-1] == 50


def test_atr_and_handbook_example():
    tr = [H[0] - L[0]] + [max(H[i] - L[i], abs(H[i] - C[i - 1]), abs(L[i] - C[i - 1])) for i in range(1, 400)]
    same(lines("ATR", 14)["atr"], slow_wilder(tr, 14, 0))
    same(I.wilder(np.array([4.0, 6, 5, 8]), 3), [math.nan, math.nan, 5, 6])


def test_adx():
    up, dn = np.diff(H, prepend=0), -np.diff(L, prepend=0)
    p, m = np.where((up > dn) & (up > 0), up, 0), np.where((dn > up) & (dn > 0), dn, 0)
    tr = I.true_range(B)
    t = slow_wilder(tr, 14, 1)
    pdi, mdi = 100 * slow_wilder(p, 14, 1) / t, 100 * slow_wilder(m, 14, 1) / t
    x = lines("ADX", 14, 25)
    same(x["plus_di"], pdi)
    same(x["minus_di"], mdi)
    same(x["adx"], slow_wilder(100 * abs(pdi - mdi) / (pdi + mdi), 14, 14))


def test_window_indicators():
    hi, lo = lambda i, n: H[i - n + 1:i + 1].max(), lambda i, n: L[i - n + 1:i + 1].min()
    raw = slow(lambda i: 100 * (C[i] - lo(i, 14)) / (hi(i, 14) - lo(i, 14)), 14)
    x = lines("STOCHASTIC", 14, 3, 3, 20, 80)
    same(x["k"], slow(lambda i: raw[i - 2:i + 1].mean(), 0, 15))
    same(x["d"], slow(lambda i: x["k"][i - 2:i + 1].mean(), 0, 17))
    same(lines("WILLIAMS", 14, -80, -20)["williams"], slow(lambda i: -100 * (hi(i, 14) - C[i]) / (hi(i, 14) - lo(i, 14)), 14))
    tp = (H + L + C) / 3
    same(lines("CCI", 20, -100, 100)["cci"], slow(lambda i: (tp[i] - tp[i - 19:i + 1].mean()) / (0.015 * np.abs(tp[i - 19:i + 1] - tp[i - 19:i + 1].mean()).mean()), 20))
    same(lines("MOMENTUM", 10, 1)["momentum"], slow(lambda i: 100 * (C[i] / C[i - 10] - 1), 0, 10))
    b = lines("BOLLINGER", 20, 2, "SMA")
    same(b["upper"] - b["lower"], slow(lambda i: 4 * C[i - 19:i + 1].std(), 20))
    same(lines("ZSCORE", 20, -2, 2)["zscore"], slow(lambda i: (C[i] - C[i - 19:i + 1].mean()) / C[i - 19:i + 1].std(), 20))
    c = lines("ICHIMOKU", 9, 26, 52, 26)
    same(c["tenkan"], slow(lambda i: (hi(i, 9) + lo(i, 9)) / 2, 9))
    same(c["span_b"], slow(lambda i: (hi(i - 26, 52) + lo(i - 26, 52)) / 2, 0, 77))


def test_supertrend():
    a = I.atr(B, 10)
    up = dn = side = None
    want = []
    for i in range(400):
        if math.isnan(a[i]):
            want.append(math.nan)
            continue
        mid = (H[i] + L[i]) / 2
        bu, bd = mid + 3 * a[i], mid - 3 * a[i]
        if up is None:
            up, dn, side = bu, bd, 1 if C[i] >= mid else -1
        else:
            up = bu if bu < up or C[i - 1] > up else up
            dn = bd if bd > dn or C[i - 1] < dn else dn
            side = -1 if side == 1 and C[i] < dn else 1 if side == -1 and C[i] > up else side
        want.append(dn if side == 1 else up)
    same(lines("SUPERTREND", 10, 3.0)["supertrend"], want)


def test_a_signal_happens_once():
    x = np.array([math.nan, 30, 22, 26, 28, 24, 25, 80, 77, 70])
    assert I.back_inside(x, 24, 78).tolist() == [0, 0, 0, 1, 0, 0, 1, 0, -1, 0]
    assert I.cross(np.array([math.nan, 5.0]), 3).tolist() == [0, 0], "no signal while warming up"


@pytest.mark.parametrize("name", list(I.REGISTRY))
def test_future_candles_change_nothing(name):
    """AC-04 and AC-16: cut the data anywhere and the past values and signals stay the same."""
    ind = I.REGISTRY[name]
    grid, _ = ind.grid("starter")
    for p in grid[:: max(1, len(grid) // 6)]:
        full = ind.lines(B, p, {})
        part = Bars("M1", *(x[:300] for x in (B.t, B.close_t, B.o, B.h, B.l, B.c)))
        cut = ind.lines(part, p, {})
        for k in full:
            np.testing.assert_array_equal(full[k][:300], cut[k])
        if ind.signal:
            assert (ind.signal(B, p, full)[:300] == ind.signal(part, p, cut)).all()


def test_grids_match_the_handbook():
    assert len(I.REGISTRY["RSI"].grid("handbook")[0]) == 128_304
    good, refused = I.REGISTRY["MACD"].grid("handbook")
    assert all(f < s for f, s, _ in good) and refused > 0
    assert (40, 20, 9) not in good
    assert I.REGISTRY["ATR"].capability == "volatility" and I.REGISTRY["ATR"].signal is None


def test_flat_prices_give_no_signals():
    z = np.full(300, 50.0)
    flat = Bars("M1", T[:300], T[:300] + 60_000, z, z, z, z)
    for ind in I.REGISTRY.values():
        if ind.signal and ind.id != "SUPERTREND":
            p = ind.grid("starter")[0][0]
            assert not ind.signal(flat, p, ind.lines(flat, p, {})).any(), ind.id
