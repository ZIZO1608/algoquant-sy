"""Indicator plugins. Each one is a formula, the ranges to try, and one fixed signal rule.

Adding an indicator = one more `Indicator` in REGISTRY plus a test; the engine itself doesn't change. A changed formula or
rule gets a new `version`. Values are NaN until there is enough data, and a signal needs two valid candles.
"""

import itertools
import math
from dataclasses import dataclass, field
from typing import Callable

import numpy as np
from numba import njit

from .bars import Bars
from .config import spread_values


# ---------- formulas ----------
@njit(cache=True)
def sma(x, n):
    out = np.full(len(x), np.nan)
    s, m = 0.0, 0
    for i in range(len(x)):
        if math.isnan(x[i]):
            s, m = 0.0, 0
            continue
        s += x[i]
        m += 1
        if m > n:
            s -= x[i - n]
        if m >= n:
            out[i] = s / n
    return out


@njit(cache=True)
def _smooth(x, n, alpha):
    """Exponential average that starts from the plain average of its first n values."""
    out = np.full(len(x), np.nan)
    prev, s, m = np.nan, 0.0, 0
    for i in range(len(x)):
        if math.isnan(x[i]):
            continue
        if m < n:
            s += x[i]
            m += 1
            if m < n:
                continue
            prev = s / n
        else:
            prev += alpha * (x[i] - prev)
        out[i] = prev
    return out


def ema(x, n):
    return _smooth(x, n, 2 / (n + 1))


def wilder(x, n):
    return _smooth(x, n, 1 / n)


def rsi(c, n):
    d = np.diff(c, prepend=np.nan)
    gain, loss = wilder(np.where(np.isnan(d), np.nan, np.maximum(d, 0)), n), wilder(np.where(np.isnan(d), np.nan, np.maximum(-d, 0)), n)
    with np.errstate(divide="ignore", invalid="ignore"):
        r = 100 - 100 / (1 + gain / loss)
    r[(loss == 0) & (gain > 0)] = 100
    r[(loss == 0) & (gain == 0)] = 50
    return r


def true_range(b: Bars):
    pc = np.append(np.nan, b.c[:-1])
    return np.fmax(b.h - b.l, np.fmax(np.abs(b.h - pc), np.abs(b.l - pc)))


def atr(b: Bars, n):
    return wilder(true_range(b), n)


@njit(cache=True)
def sd(x, n):
    """Population standard deviation (ddof 0)."""
    out = np.full(len(x), np.nan)
    for i in range(n - 1, len(x)):
        w = x[i - n + 1:i + 1]
        out[i] = np.std(w)
    return out


@njit(cache=True)
def highest(x, n):
    out = np.full(len(x), np.nan)
    for i in range(n - 1, len(x)):
        out[i] = x[i - n + 1:i + 1].max()
    return out


def lowest(x, n):
    return -highest(-x, n)


@njit(cache=True)
def mean_dev(x, n):
    out = np.full(len(x), np.nan)
    for i in range(n - 1, len(x)):
        w = x[i - n + 1:i + 1]
        out[i] = np.abs(w - w.mean()).mean()
    return out


def adx(b: Bars, n):
    up, dn = np.diff(b.h, prepend=np.nan), -np.diff(b.l, prepend=np.nan)
    plus = np.where(np.isnan(up), np.nan, np.where((up > dn) & (up > 0), up, 0.0))
    minus = np.where(np.isnan(up), np.nan, np.where((dn > up) & (dn > 0), dn, 0.0))
    tr = true_range(b)
    tr[0] = np.nan  # directional movement needs a candle before it: smooth all three from the same one
    with np.errstate(divide="ignore", invalid="ignore"):
        t = wilder(tr, n)
        pdi, mdi = 100 * wilder(plus, n) / t, 100 * wilder(minus, n) / t
        dx = 100 * np.abs(pdi - mdi) / (pdi + mdi)
    dx[(pdi + mdi) == 0] = 0
    return wilder(dx, n), pdi, mdi


@njit(cache=True)
def _supertrend(h, l, c, a, k):
    n = len(c)
    line, side = np.full(n, np.nan), np.zeros(n)
    up = dn = np.nan
    for i in range(n):
        if math.isnan(a[i]):
            continue
        mid = (h[i] + l[i]) / 2
        bu, bd = mid + k * a[i], mid - k * a[i]
        if math.isnan(up):
            up, dn, side[i] = bu, bd, 1.0 if c[i] >= mid else -1.0
        else:
            up = bu if bu < up or c[i - 1] > up else up
            dn = bd if bd > dn or c[i - 1] < dn else dn
            side[i] = (-1.0 if c[i] < dn else 1.0) if side[i - 1] == 1.0 else (1.0 if c[i] > up else -1.0)
        line[i] = dn if side[i] == 1.0 else up
    return line, side


# ---------- signal rules ----------
def cross(a, b):
    """+1 where a crosses above b, -1 where it crosses below; equal on the candle before still counts as a cross."""
    a, b = np.broadcast_arrays(np.asarray(a, float), np.asarray(b, float)) if np.ndim(b) else (a, np.full(len(a), float(b)))
    s = np.zeros(len(a), np.int8)
    with np.errstate(invalid="ignore"):
        s[1:][(a[:-1] <= b[:-1]) & (a[1:] > b[1:])] = 1
        s[1:][(a[:-1] >= b[:-1]) & (a[1:] < b[1:])] = -1
    return s


def back_inside(x, lower, upper):
    """Buy when x comes back up through `lower`, sell when it comes back down through `upper`."""
    return np.where(cross(x, lower) == 1, 1, np.where(cross(x, upper) == -1, -1, 0)).astype(np.int8)


@dataclass
class Indicator:
    id: str
    name: str
    params: tuple
    starter: dict
    handbook: dict
    lines: Callable  # (bars, params, memo) -> {name: values}: what the chart draws
    signal: Callable | None  # (bars, params, lines) -> int8 per candle; None = tells no direction
    rule: str
    valid: Callable = lambda p: True
    warmup: Callable = lambda p: max(p)
    pane: str = "own"  # drawn over the candles ("price") or in its own pane
    version: int = 1
    capability: str = field(init=False)

    def __post_init__(self):
        self.capability = "directional" if self.signal else "volatility"

    def grid(self, profile: str):
        """(settings to test, how many were refused by the rules between parameters)."""
        spec = getattr(self, profile)
        every = list(itertools.product(*(spread_values(spec[k]) for k in self.params)))
        good = [p for p in every if self.valid(p)]
        return good, len(every) - len(good)

    def named(self, p):
        return dict(zip(self.params, p))


def R(lo, hi, step=1):
    return {"min": lo, "max": hi, "step": step}


def once(memo, key, make):
    if key not in memo:
        memo[key] = make()
    return memo[key]


def _source(b, name):
    return {"close": b.c, "open": b.o, "hl2": (b.h + b.l) / 2}[name]


def _ma_lines(b, p, m):
    n, kind, src = p
    return {"ma": once(m, p, lambda: (sma if kind == "SMA" else ema)(_source(b, src), n))}


def _macd(b, p, m):
    f, s, g = p
    e = lambda n: once(m, n, lambda: ema(b.c, n))
    line = once(m, (f, s), lambda: e(f) - e(s))
    return {"macd": line, "signal": ema(line, g)}


def _ratio(a, b, scale=1.0, flat=np.nan):
    with np.errstate(divide="ignore", invalid="ignore"):
        r = scale * a / b
    r[b == 0] = flat
    return r


def _cci(b, n):
    tp = (b.h + b.l + b.c) / 3
    return _ratio(tp - sma(tp, n), 0.015 * mean_dev(tp, n))


def _bb(b, p, m):
    n, k, kind = p
    mid = once(m, (n, kind), lambda: (sma if kind == "SMA" else ema)(b.c, n))
    dev = once(m, n, lambda: sd(b.c, n))
    return {"mid": mid, "upper": mid + k * dev, "lower": mid - k * dev}


def _stoch(b, p, m):
    kn, dn, slow = p[:3]
    raw = once(m, kn, lambda: _ratio(b.c - lowest(b.l, kn), highest(b.h, kn) - lowest(b.l, kn), 100, 50))
    k = once(m, (kn, slow), lambda: sma(raw, slow))
    return {"k": k, "d": once(m, (kn, slow, dn), lambda: sma(k, dn))}


def _ichi(b, p, m):
    t, k, s, d = p
    mid = lambda n: once(m, n, lambda: (highest(b.h, n) + lowest(b.l, n)) / 2)
    late = lambda x: np.append(np.full(d, np.nan), x)[:len(x)]  # the cloud over today was fixed `d` candles ago
    return {"tenkan": mid(t), "kijun": mid(k), "span_a": late((mid(t) + mid(k)) / 2), "span_b": late(mid(s))}


def _st(b, p, m):
    line, side = _supertrend(b.h, b.l, b.c, once(m, p[0], lambda: atr(b, p[0])), p[1])
    return {"supertrend": line, "side": side}


def _st_signal(b, p, x):
    s = np.zeros(len(b), np.int8)
    a, now = x["side"][:-1], x["side"][1:]
    s[1:] = np.where((a != 0) & (now != a), now, 0)
    return s


def _bb_signal(b, p, x):
    return np.where(cross(b.c, x["lower"]) == 1, 1, np.where(cross(b.c, x["upper"]) == -1, -1, 0)).astype(np.int8)


def _stoch_signal(b, p, x):
    s = cross(x["k"], x["d"])
    s[(s == 1) & ~(x["k"] < p[3])] = 0
    s[(s == -1) & ~(x["k"] > p[4])] = 0
    return s


def _adx_signal(b, p, x):
    s = cross(x["adx"], p[1])
    return np.where(s == 1, np.sign(x["plus_di"] - x["minus_di"]), 0).astype(np.int8)


def _adx_lines(b, p, m):
    a, u, d = once(m, p[0], lambda: adx(b, p[0]))
    return {"adx": a, "plus_di": u, "minus_di": d}


def _momentum(b, n):
    return 100 * (b.c / np.append(np.full(n, np.nan), b.c)[:len(b.c)] - 1)


REGISTRY: dict[str, Indicator] = {i.id: i for i in [
    Indicator("RSI", "RSI", ("period", "lower", "upper"),
              {"period": R(2, 100, 7), "lower": R(10, 45, 5), "upper": R(55, 90, 5)}, {"period": R(2, 100), "lower": R(10, 45), "upper": R(55, 90)},
              lambda b, p, m: {"rsi": once(m, p[0], lambda: rsi(b.c, p[0]))},
              lambda b, p, x: back_inside(x["rsi"], p[1], p[2]),
              "buy when RSI crosses back up over `lower`, sell when it crosses back down under `upper`",
              valid=lambda p: p[1] < p[2], warmup=lambda p: p[0] + 1),
    Indicator("MACD", "MACD", ("fast", "slow", "signal"),
              {"fast": R(2, 40, 4), "slow": R(5, 100, 8), "signal": R(2, 30, 7)}, {"fast": R(2, 40), "slow": R(5, 100), "signal": R(2, 30)},
              _macd, lambda b, p, x: cross(x["macd"], x["signal"]), "the MACD line crosses its signal line",
              valid=lambda p: p[0] < p[1], warmup=lambda p: p[1] + p[2]),
    Indicator("MA", "Moving average", ("period", "type", "source"),
              {"period": R(2, 200, 6), "type": ["SMA", "EMA"], "source": ["close"]}, {"period": R(2, 200), "type": ["SMA", "EMA"], "source": ["close", "open", "hl2"]},
              _ma_lines, lambda b, p, x: cross(b.c, x["ma"]), "the price closes across the average", warmup=lambda p: p[0] + 1, pane="price"),
    Indicator("ADX", "ADX / DI", ("period", "threshold"),
              {"period": R(2, 60, 4), "threshold": R(10, 50, 4)}, {"period": R(2, 60), "threshold": R(10, 50, 2)},
              _adx_lines, _adx_signal, "ADX rises over `threshold`; the larger of +DI and -DI gives the direction", warmup=lambda p: 2 * p[0] + 1),
    Indicator("CCI", "CCI", ("period", "lower", "upper"),
              {"period": R(2, 100, 7), "lower": R(-250, -50, 40), "upper": R(50, 250, 40)}, {"period": R(2, 100), "lower": R(-250, -50, 10), "upper": R(50, 250, 10)},
              lambda b, p, m: {"cci": once(m, p[0], lambda: _cci(b, p[0]))}, lambda b, p, x: back_inside(x["cci"], p[1], p[2]),
              "CCI comes back inside its limits", warmup=lambda p: p[0] + 1),
    Indicator("MOMENTUM", "Momentum", ("period", "threshold"),
              {"period": R(2, 100, 7), "threshold": R(0.1, 3.0, 0.3)}, {"period": R(2, 100), "threshold": R(0.1, 3.0, 0.1)},
              lambda b, p, m: {"momentum": once(m, p[0], lambda: _momentum(b, p[0]))},
              lambda b, p, x: np.where(cross(x["momentum"], p[1]) == 1, 1, np.where(cross(x["momentum"], -p[1]) == -1, -1, 0)).astype(np.int8),
              "the return over `period` candles goes past +threshold% (buy) or -threshold% (sell)", warmup=lambda p: p[0] + 1),
    Indicator("BOLLINGER", "Bollinger Bands", ("period", "deviation", "type"),
              {"period": R(5, 100, 5), "deviation": R(0.5, 4.0, 0.5), "type": ["SMA"]}, {"period": R(5, 100), "deviation": R(0.5, 4.0, 0.25), "type": ["SMA", "EMA"]},
              _bb, _bb_signal, "the price closes back inside the bands", warmup=lambda p: p[0] + 1, pane="price"),
    Indicator("STOCHASTIC", "Stochastic", ("k", "d", "slowing", "lower", "upper"),
              {"k": R(2, 50, 8), "d": R(2, 20, 6), "slowing": [1, 3, 6, 10], "lower": R(10, 40, 15), "upper": R(60, 90, 15)},
              {"k": R(2, 50), "d": R(2, 20), "slowing": R(1, 10), "lower": R(10, 40, 5), "upper": R(60, 90, 5)},
              _stoch, _stoch_signal, "%K crosses %D while it is under `lower` (buy) or over `upper` (sell)", warmup=lambda p: sum(p[:3])),
    Indicator("WILLIAMS", "Williams %R", ("period", "lower", "upper"),
              {"period": R(2, 100, 7), "lower": R(-95, -60, 5), "upper": R(-40, -5, 5)}, {"period": R(2, 100), "lower": R(-95, -60, 5), "upper": R(-40, -5, 5)},
              lambda b, p, m: {"williams": once(m, p[0], lambda: _ratio(highest(b.h, p[0]) - b.c, highest(b.h, p[0]) - lowest(b.l, p[0]), -100, -50))},
              lambda b, p, x: back_inside(x["williams"], p[1], p[2]), "%R comes back inside its limits", warmup=lambda p: p[0] + 1),
    Indicator("SUPERTREND", "SuperTrend", ("atr_period", "factor"),
              {"atr_period": R(2, 60, 4), "factor": R(0.5, 6.0, 0.5)}, {"atr_period": R(2, 60), "factor": R(0.5, 6.0, 0.25)},
              _st, _st_signal, "the SuperTrend line changes side", warmup=lambda p: p[0] + 1, pane="price"),
    Indicator("ICHIMOKU", "Ichimoku", ("tenkan", "kijun", "span_b", "displacement"),
              {"tenkan": R(3, 30, 6), "kijun": R(10, 80, 14), "span_b": R(20, 160, 28), "displacement": [26]},
              {"tenkan": R(3, 30), "kijun": R(10, 80), "span_b": R(20, 160), "displacement": R(1, 60)},
              _ichi, lambda b, p, x: cross(x["tenkan"], x["kijun"]), "Tenkan crosses Kijun (the cloud is drawn, not traded)",
              valid=lambda p: p[0] < p[1] < p[2], warmup=lambda p: p[1] + 1, pane="price"),
    Indicator("ZSCORE", "Z-Score", ("lookback", "lower", "upper"),
              {"lookback": R(5, 200, 13), "lower": R(-4.0, -0.5, 0.5), "upper": R(0.5, 4.0, 0.5)}, {"lookback": R(5, 200), "lower": R(-4.0, -0.5, 0.25), "upper": R(0.5, 4.0, 0.25)},
              lambda b, p, m: {"zscore": once(m, p[0], lambda: _ratio(b.c - sma(b.c, p[0]), sd(b.c, p[0])))},
              lambda b, p, x: back_inside(x["zscore"], p[1], p[2]), "the Z-Score comes back inside its limits", warmup=lambda p: p[0] + 1),
    Indicator("ATR", "ATR", ("period",), {"period": R(2, 100, 7)}, {"period": R(2, 100)},
              lambda b, p, m: {"atr": once(m, p[0], lambda: atr(b, p[0]))}, None, "volatility only: it never says buy or sell"),
]}


def events(ind: Indicator, b: Bars, params: list):
    """Signals of many settings at once: ptr[e]..ptr[e+1] are the candles of setting e; side 0 = buy, 1 = sell."""
    memo: dict = {}
    ptr, bars, sides = [0], [], []
    for p in params:
        s = ind.signal(b, p, ind.lines(b, p, memo))
        at = np.flatnonzero(s)
        bars.append(at.astype(np.int32))
        sides.append((s[at] < 0).astype(np.int8))
        ptr.append(ptr[-1] + len(at))
    z = lambda a, t: np.concatenate(a) if a else np.zeros(0, t)
    return np.array(ptr, np.int64), z(bars, np.int32), z(sides, np.int8)
