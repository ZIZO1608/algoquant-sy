"""How fast this machine searches, and what the handbook's full grids would take on it."""

import time

import numba

from .bars import HOUR, clean
from .config import MIN_MS
from .exits import grid
from .indicators import REGISTRY
from .study import parts_of, study_timeframe
from .synthetic import candles


def run(cfg):
    big = {**cfg, "grid_profile": "handbook"}
    print(f"{numba.get_num_threads()} threads, made-up prices, grid '{cfg['grid_profile']}'")
    for mode, tf, step, days in (("scalp", "M5", 5 * MIN_MS, 84), ("scalp", "M30", 5 * MIN_MS, 84), ("long", "H1", HOUR, 1096), ("long", "H4", HOUR, 1096)):
        p, _ = clean(candles(step, days), 0.0003, step, "synthetic")
        for warm in (False, True):  # the first pass may include compiling
            began = time.monotonic()
            r = study_timeframe(p, tf, "XAUUSD", mode, REGISTRY["RSI"], cfg, parts_of(p, cfg, mode), began + 600)
            took = time.monotonic() - began
        n = r["counts"]["tested"]
        full = len(REGISTRY["RSI"].grid("handbook")[0]) * len(grid(big, "XAUUSD", mode, tf))
        print(f"{mode:5} {tf:4} {n:>12,} combinations in {took:5.1f} s = {n / took:>10,.0f}/s   handbook grid: {full:,} = about {full * took / n / 3600:,.1f} hours", flush=True)
