"""Made-up prices for tests and benchmarks. Never studied by the worker."""

import numpy as np

from .bars import DAY, HOUR, _shifts

START = 1_735_689_600_000  # 2025-01-01 UTC


def candles(step: int, days: int, seed=1, price=2600.0, pull=0.0, start=START) -> np.ndarray:
    """Rows [t, o, h, l, c] in market hours. pull = 0: a random walk, where no rule has an edge. pull > 0: prices are drawn
    back to their mean, so rules that buy weakness really do have one."""
    t = np.arange(start, start + days * DAY, step)
    local = t + _shifts(t)
    t = t[((local // DAY + 3) % 7 < 5) & ((local // HOUR) % 24 != 0)]
    r = np.random.default_rng(seed).normal(0, 0.0003 * (step / 300_000) ** 0.5, (len(t), 4))
    x, ticks = 0.0, np.empty((len(t), 4))
    for i in range(len(t)):
        for j in range(4):
            x += r[i, j] - pull * x
            ticks[i, j] = x
    p = price * np.exp(ticks)
    o = np.append(price, p[:-1, 3])
    return np.c_[t, o, np.maximum(o, p.max(1)), np.minimum(o, p.min(1)), p[:, 3]]
