"""Exit models: how far the stop and the target are, using only what was known when the signal candle closed.

- fixed: distances in price units, listed per symbol
- atr: multiples of Wilder's ATR
- percentile: how far prices moved against and for a trade (MAE and MFE) in the last `lookback` finished cases. It is
  measured after every candle of the timeframe, not only after signals, so there are always enough cases, and it moves
  forward in time with the data: a case counts only when its whole horizon is over.
"""

import itertools
from dataclasses import dataclass

import numpy as np

from .bars import Bars, Path
from .config import MIN_MS, TF_MIN, spread_values
from .indicators import atr
from .kernels import full_excursions, past_quantiles

QUANTILES = (0.25, 0.5, 0.6, 0.7, 0.75, 0.9)  # worked out together, because they share one sorted window
VERSION = {"fixed": 1, "atr": 1, "percentile": 1}


@dataclass(frozen=True)
class Exit:
    model: str
    sl: float
    tp: float
    horizon_min: int
    n: int = 0  # ATR period or percentile lookback

    def json(self):
        d = {"model": self.model, "version": VERSION[self.model], "sl": self.sl, "tp": self.tp, "horizon_minutes": self.horizon_min}
        return d | ({"atr_period": self.n} if self.model == "atr" else {"lookback": self.n} if self.model == "percentile" else {})

    @staticmethod
    def of(d: dict) -> "Exit":
        return Exit(d["model"], d["sl"], d["tp"], d["horizon_minutes"], d.get("atr_period") or d.get("lookback") or 0)


def grid(cfg: dict, symbol: str, mode: str, tf: str) -> list[Exit]:
    """Every exit for this timeframe. A time limit shorter than one candle can't be measured, so it is left out."""
    g = cfg["exits"][cfg["grid_profile"]]
    out = []
    for h in cfg["modes"][mode]["horizons_min"]:
        if h < TF_MIN[tf]:
            continue
        if g.get("fixed"):
            f = cfg["symbols"][symbol][f"fixed_{mode}"]
            out += [Exit("fixed", s, p, h) for s, p in itertools.product(f, f)]
        if a := g.get("atr"):
            out += [Exit("atr", s, p, h, n) for n, s, p in itertools.product(*(spread_values(a[k]) for k in ("atr_period", "sl", "tp")))]
        if q := g.get("percentile"):
            out += [Exit("percentile", s, p, h, q["lookback"]) for s, p in itertools.product(q["sl"], q["tp"])]
    return out


class Distances:
    """Stop and target distance of any exit after every candle of one timeframe."""

    def __init__(self, path: Path, bars: Bars, entry_k, row_k, exp_k: dict, slip: float):
        self.path, self.bars, self.entry_k, self.row_k, self.exp_k, self.slip = path, bars, entry_k, row_k, exp_k, slip
        self.memo: dict = {}

    def _atr(self, n):
        if n not in self.memo:
            self.memo[n] = atr(self.bars, n)
        return self.memo[n]

    def _quantiles(self, h, lookback, q):
        """Per side: (stop distances, target distances) for one quantile."""
        key = (h, lookback, q)
        if key not in self.memo:
            if (h, "mm") not in self.memo:
                p = self.path
                self.memo[h, "mm"] = full_excursions(p.o, p.h, p.l, p.spread, self.entry_k, self.exp_k[h], self.slip)
            mfe, mae = self.memo[h, "mm"]
            qs = sorted({q, *QUANTILES})
            got = [[past_quantiles(v[d], self.exp_k[h], self.row_k, lookback, np.array(qs)) for v in (mae, mfe)] for d in (0, 1)]
            for i, one in enumerate(qs):
                self.memo[h, lookback, one] = [(got[d][0][i], got[d][1][i]) for d in (0, 1)]
        return self.memo[key]

    def of(self, x: Exit, side: int):
        """(stop, target) distance per candle; side 0 = buy, 1 = sell."""
        if x.model == "fixed":
            n = len(self.bars)
            return np.full(n, float(x.sl)), np.full(n, float(x.tp))
        if x.model == "atr":
            a = self._atr(x.n)
            return a * x.sl, a * x.tp
        return self._quantiles(x.horizon_min, x.n, x.sl)[side][0], self._quantiles(x.horizon_min, x.n, x.tp)[side][1]


def expiry(entry_t, horizon_min: int):
    """Time limits run on the calendar. One that ends while the market is shut closes at the first price after it."""
    return entry_t + horizon_min * MIN_MS
