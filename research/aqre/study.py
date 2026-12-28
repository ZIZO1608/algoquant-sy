"""One study: every timeframe of a (mode, symbol, indicator), every entry and exit, on one frozen snapshot of prices.

What is tested is the whole way of working, not one lucky setting: "every K closed candles, take the entry + exit that did
best over the last W days, and trade it until the next study". The history is cut in three by date:

  development   chooses W and K for each timeframe, from trades that came after each choice
  validation    compares the timeframes and gives the score and the gates
  final test    looked at once per study, only for the winner: it can refuse the winner, never pick another one

Every timeframe sees the same calendar days. A trade belongs to the part it was opened in, and is dropped when its time
limit reaches into the next one.
"""

import math
import time
from dataclasses import dataclass
from functools import reduce

import numba
import numpy as np

from . import evaluation as ev
from .bars import DAY, HOUR, Bars, Path, Quality, broker_day, build, can_build
from .config import code_hash, study_version
from .exits import Distances, Exit, expiry, grid
from .indicators import REGISTRY, Indicator, events
from .kernels import outcome_table, pick, trades

BLOCK = 128  # exits worked out at a time: keeps the memory flat however big the grid is


class OutOfTime(Exception):
    pass


@dataclass
class Market:
    """The path and one timeframe on it, with the first price after each candle and where each time limit falls."""

    path: Path
    bars: Bars
    spec: dict
    execution: dict
    horizons: list

    def __post_init__(self):
        p, n = self.path, len(self.path)
        self.row_k = np.searchsorted(p.t, self.bars.close_t, "left").astype(np.int64)
        at = p.t[np.minimum(self.row_k, n - 1)]
        late = (self.row_k >= n) | (at - self.bars.close_t > self.execution["max_entry_delay_h"] * HOUR)
        self.entry_k = np.where(late, -1, self.row_k)
        self.exp_t = {h: np.where(self.row_k < n, expiry(at, h), np.iinfo(np.int64).max) for h in self.horizons}
        self.exp_k = {h: np.searchsorted(p.t, e, "left").astype(np.int64) for h, e in self.exp_t.items()}
        self.day = broker_day(p.t)
        self.slip = self.execution["slippage_of_spread"]
        self.dist = Distances(p, self.bars, self.entry_k, self.row_k, self.exp_k, self.slip)
        self.money = (self.spec["tick"], self.execution["min_stop_spreads"], self.slip, self.spec["commission"], self.spec["swap_per_day"])

    def run(self, x: Exit, bars, sides, busy=-1, cost_x=1.0):
        """Trades of one exit on these signals (side 0 = buy, 1 = sell), one at a time."""
        p = self.path
        s, t = zip(*(self.dist.of(x, d) for d in (0, 1)))
        side = np.where(np.asarray(sides) == 0, 1, -1).astype(np.int64)
        return trades(p.t, p.o, p.h, p.l, p.spread, np.asarray(bars, np.int64), side, self.entry_k, self.exp_t[x.horizon_min], self.exp_k[x.horizon_min],
                      np.stack(s), np.stack(t), busy, *self.money, cost_x, self.day)


class Search:
    """Every entry x every exit of one timeframe."""

    def __init__(self, m: Market, ind: Indicator, exits: list, cfg: dict, deadline: float):
        self.m, self.ind, self.exits, self.cfg = m, ind, exits, cfg
        self.params, self.refused = ind.grid(cfg["grid_profile"])
        self.ptr, self.ev_bar, self.ev_side = events(ind, m.bars, self.params)
        self.deadline = deadline

    def best(self, dates, windows):
        """best[w, j]: id of the winning combination at study date j with window w, or -1."""
        m, p = self.m, self.m.path
        Tk = m.row_k[dates]
        T = m.bars.close_t[dates]
        Wk = np.stack([np.where(T - w * DAY >= p.t[0], np.searchsorted(p.t, T - w * DAY, "left"), -1) for w in windows])
        chunks = max(1, min(numba.get_num_threads() * 4, len(self.params)))
        score = np.full((chunks, *Wk.shape), -np.inf)
        best = np.full((chunks, *Wk.shape), -1, dtype=np.int64)
        hs = m.horizons
        exp_t, exp_k = np.stack([m.exp_t[h] for h in hs]), np.stack([m.exp_k[h] for h in hs])
        for a in range(0, len(self.exits), BLOCK):
            if time.monotonic() > self.deadline:
                raise OutOfTime
            xs = self.exits[a:a + BLOCK]
            d = [[m.dist.of(x, s) for s in (0, 1)] for x in xs]
            ds, dp = (np.array([[one[s][i] for s in (0, 1)] for one in d]) for i in (0, 1))
            hz = np.array([hs.index(x.horizon_min) for x in xs])
            R, K = outcome_table(p.t, p.o, p.h, p.l, p.spread, m.entry_k, exp_t, exp_k, ds, dp, hz, *m.money, m.day)
            pick(self.ptr, self.ev_bar, self.ev_side, R, K, hz, m.entry_k, exp_k, Tk, Wk, self.cfg["validation"]["min_fit_trades"], a, len(self.exits), score, best, chunks)
        top = score.max(axis=0)
        ids = np.where((score == top) & (best >= 0), best, np.iinfo(np.int64).max).min(axis=0)
        return np.where(np.isfinite(top), ids, -1)

    def split(self, combo):
        return int(combo) // len(self.exits), self.exits[int(combo) % len(self.exits)]

    def signals(self, e, lo, hi):
        """Signals of entry setting e on candles lo < b <= hi."""
        a, z = self.ptr[e], self.ptr[e + 1]
        b = self.ev_bar[a:z]
        i, j = np.searchsorted(b, [lo, hi], "right")
        return b[i:j], self.ev_side[a:z][i:j]

    def walk_forward(self, picks, dates, step, first, cost_x=1.0):
        """Trade each pick from the candle after its study until the next study. Returns trades, the study each came from,
        and the signals seen."""
        out, fold, sig_b, sig_s = [], [], [], []
        busy = -1
        last = len(self.m.bars) - 1
        for j in range((len(dates) - 1) % step, len(dates), step):
            hi = dates[j + step] if j + step < len(dates) else last
            if picks[j] < 0 or self.m.bars.close_t[hi] <= first:
                continue
            e, x = self.split(picks[j])
            b, s = self.signals(e, dates[j], hi)
            if not len(b):
                continue
            sig_b.append(b), sig_s.append(s)
            tr = self.m.run(x, b, s, busy, cost_x)
            if len(tr):
                busy = int(tr[-1, ev.K_OUT])
                out.append(tr), fold.append(np.full(len(tr), j))
        cat = lambda a, z: np.concatenate(a) if a else z
        none = np.zeros(0, np.int64)
        return cat(out, ev.NO_TRADES), cat(fold, none), cat(sig_b, none).astype(np.int64), cat(sig_s, none)

    def part(self, tr, fold, a, z):
        """Trades opened in [a, z) whose time limit is also before z. Limits differ per exit, so the longest one is used."""
        t = self.m.path.t[tr[:, ev.K_IN].astype(int)]
        h = max(self.m.horizons) * 60_000
        keep = (t >= a) & (t + h < z)
        return tr[keep], fold[keep]

    def neighbours(self, combo, a, z) -> dict:
        """The settings one step away in every direction, on the same period. One good setting among bad ones is luck."""
        e, x = self.split(combo)
        index = {p: i for i, p in enumerate(self.params)}
        lists = [sorted({p[i] for p in self.params}, key=lambda v: (isinstance(v, str), v)) for i in range(len(self.ind.params))]
        near = []
        for i, vals in enumerate(lists):
            for d in (-1, 1):
                j = vals.index(self.params[e][i]) + d
                if 0 <= j < len(vals) and (q := (*self.params[e][:i], vals[j], *self.params[e][i + 1:])) in index:
                    near.append((index[q], x))
        same = [y for y in self.exits if y.model == x.model]
        for f in ("sl", "tp", "n", "horizon_min"):
            vals = sorted({getattr(y, f) for y in same})
            for d in (-1, 1):
                j = vals.index(getattr(x, f)) + d
                if 0 <= j < len(vals):
                    near.append((e, Exit(**{**x.__dict__, f: vals[j]})))
        good = judged = 0
        for ne, nx in near:
            b, s = self.signals(ne, -1, len(self.m.bars) - 1)
            tr = self.m.run(nx, b, s)
            tr, _ = self.part(tr, np.zeros(len(tr)), a, z)
            if len(tr) >= 5:
                judged += 1
                good += tr[:, ev.NET].mean() > 0
        return {"tested": len(near), "judged": judged, "positive": round(good / judged, 4) if judged else None}


def parts_of(path: Path, cfg: dict, mode: str) -> dict:
    """The dates that split the history, the same for every timeframe."""
    v = cfg["validation"]
    a, z = int(path.t[0]), path.end
    dev = int(a + (z - a) * v["split"][0])
    val = int(a + (z - a) * (v["split"][0] + v["split"][1]))
    room = (dev - a) * v["max_window_share"]
    windows = [w for w in v["windows_days"] if w * DAY <= room]
    first = a + max(windows, default=0) * DAY
    return {"start": a, "first": first, "dev_end": dev, "val_end": val, "end": z, "windows": windows, "skipped_windows": [w for w in v["windows_days"] if w not in windows]}


def study_timeframe(path: Path, tf: str, symbol: str, mode: str, ind: Indicator, cfg: dict, parts: dict, deadline: float, compared: int = 1) -> dict:
    v = cfg["validation"]
    skip = lambda why: {"timeframe": tf, "status": "SKIPPED", "reason": why}
    if tf in cfg["disabled_timeframes"]:
        return skip("DISABLED: no approved horizon")
    if not can_build(path.step, tf):
        return skip(f"DATA_TOO_COARSE: needs candles finer than {path.step // 60_000} minutes")
    exits = grid(cfg, symbol, mode, tf)
    if not exits:
        return skip("NO_HORIZON: every time limit is shorter than one candle")
    bars = build(path, tf)
    if len(bars) < 300 or not parts["windows"]:
        return skip(f"INSUFFICIENT_HISTORY: {len(bars)} candles")
    began = time.monotonic()
    m = Market(path, bars, cfg["symbols"][symbol], cfg["execution"], sorted({x.horizon_min for x in exits}))
    s = Search(m, ind, exits, cfg, deadline)
    Ks = v["intervals_bars"].get(tf, v["intervals_bars"]["default"])
    g = reduce(math.gcd, Ks)
    lo = int(np.searchsorted(bars.close_t, parts["start"] + min(parts["windows"]) * DAY))
    dates = np.arange((len(bars) - 1) % g, len(bars), g)
    dates = dates[dates >= lo]
    best = s.best(dates, parts["windows"])
    n_valid = len(s.params) * len(exits)
    out = {"timeframe": tf, "status": "OK", "candles": len(bars),
           "counts": {"planned": (n_valid + s.refused * len(exits)), "refused": s.refused * len(exits), "valid": n_valid, "tested": n_valid, "study_dates": len(dates)}}

    policies = []
    for w, days in enumerate(parts["windows"]):
        for K in Ks:
            tr, fold, _, _ = s.walk_forward(best[w], dates, K // g, parts["first"])
            d, _ = s.part(tr, fold, parts["first"], parts["dev_end"])
            r = d[:, ev.NET]
            t = r.mean() / max(r.std(), 1e-3) * math.sqrt(len(r)) if len(r) >= v["min_dev_trades"] else -math.inf
            policies.append({"window_days": days, "interval_bars": K, "n": len(r), "expectancy_r": round(float(r.mean()), 4) if len(r) else None, "t": round(float(t), 4) if math.isfinite(t) else None})
    out["policies"] = policies
    good = [q for q in policies if q["t"] is not None and q["t"] > 0]
    if not good:
        return out | {"status": "NO_POLICY", "reason": "no window and schedule made money in the development part", "seconds": round(time.monotonic() - began, 2)}
    chosen = max(good, key=lambda q: (q["t"], -q["window_days"], q["interval_bars"]))
    w, K = parts["windows"].index(chosen["window_days"]), chosen["interval_bars"]

    by = "week" if mode == "scalp" else "month"
    tr, fold, sb, ss = s.walk_forward(best[w], dates, K // g, parts["first"])
    stress, sfold, _, _ = s.walk_forward(best[w], dates, K // g, parts["first"], v["cost_stress"])
    cut = {"development": (parts["first"], parts["dev_end"]), "validation": (parts["dev_end"], parts["val_end"]), "test": (parts["val_end"], parts["end"])}
    for name, (a, z) in cut.items():
        x, f = s.part(tr, fold, a, z)
        out[name] = ev.metrics(x, path.t, a, z, cfg, by)
        out[name]["interval"] = ev.interval(x, path.t, cfg, compared if name == "validation" else 1)
        if name == "validation":
            out["folds"] = len(np.unique(f))
    a, z = cut["validation"]
    e0 = out["validation"].get("expectancy_r")
    y, _ = s.part(stress, sfold, a, z)
    e1 = float(y[:, ev.NET].mean()) if len(y) else None
    out["cost_stress"] = {"times": v["cost_stress"], "expectancy_r": round(e1, 4) if e1 is not None else None,
                          "degradation": round(max(0.0, 1 - e1 / e0), 4) if e0 and e0 > 0 and e1 is not None else 1.0}

    # the signals on their own
    h = m.horizons[len(m.horizons) // 2]
    n = len(path)
    ok = (m.entry_k >= 0) & (m.exp_k[h] < n) & (bars.close_t >= a) & (m.exp_t[h] < z)
    mine = ok[sb]
    out["events"] = int(((bars.close_t[sb] >= a) & (bars.close_t[sb] < z)).sum())
    out["predictive"] = {"horizon_minutes": h} | ev.predictive(path.o, path.spread, m.entry_k[sb][mine], m.exp_k[h][sb][mine], np.where(ss[mine] == 0, 1, -1), m.entry_k[ok], m.exp_k[h][ok])

    out["window_days"], out["interval_bars"] = chosen["window_days"], K
    now = best[w][-1]
    out["live"] = None
    out["neighbours"] = {"tested": 0, "judged": 0, "positive": None}
    if now >= 0:
        e, x = s.split(now)
        out["live"] = {"entry": ind.named(s.params[e]), "exit": x.json()}
        out["neighbours"] = s.neighbours(now, a, z)
    out["picks"] = {"changes": int((np.diff(best[w][::-1][::K // g][::-1]) != 0).sum()), "none": int((best[w][::-1][::K // g] < 0).sum())}
    out["seconds"] = round(time.monotonic() - began, 2)
    return out


def rank(results: list, cfg: dict, policy: dict, mode: str, quality: Quality, quotes: bool) -> dict:
    """Score and gates, then the final test for the best one that passed. The test never chooses between candidates."""
    rows = [r for r in results if r["status"] == "OK"]
    for r in rows:
        r["failed"] = gate_reasons(r, policy, mode, quality, quotes)
        r["score"], r["score_parts"] = ev.score(r, cfg, mode) if r["validation"]["n"] else (0.0, {})
    order = sorted(rows, key=lambda r: (-r["score"], -(r["validation"].get("positive_periods") or 0), r["timeframe"]))
    passed = [r for r in order if not r["failed"]]
    out = {"status": "NO_ELIGIBLE", "ranking": [r["timeframe"] for r in order], "winner": None, "reasons": []}
    if not passed:
        out["reasons"] = sorted({x for r in order for x in r["failed"]}) or ["NO_CANDIDATE"]
        return out
    top = passed[0]
    if not (top["test"].get("expectancy_r") or 0) > 0:
        top["failed"] = ["FINAL_TEST_NOT_POSITIVE"]
        out["reasons"] = [f"{top['timeframe']}:FINAL_TEST_NOT_POSITIVE"]
        return out
    return out | {"status": "CANDIDATE", "winner": top["timeframe"]}


def gate_reasons(r, policy, mode, quality, quotes):
    out = ev.gate(r, policy, mode, quality.coverage, quotes)
    return out + ([f"DATA_{quality.status}"] if quality.status != "OK" else [])


def study(path: Path, quality: Quality, symbol: str, mode: str, indicator: str, cfg: dict, policy: dict | None = None, progress=lambda done, total: None) -> dict:
    ind = REGISTRY[indicator]
    policy = policy or cfg["policy"]
    head = {"mode": mode, "symbol": symbol, "indicator": indicator, "indicator_version": ind.version, "provider": path.provider, "snapshot": path.hash(),
            "cutoff": path.end, "code": code_hash(), "config": study_version(cfg), "grid_profile": cfg["grid_profile"], "quality": quality.json(),
            "execution": "quotes" if path.step == 0 else "bars"}
    if ind.signal is None:
        return head | {"status": "NOT_DIRECTIONAL", "timeframes": []}
    if quality.status != "OK":
        return head | {"status": quality.status, "timeframes": []}
    parts = parts_of(path, cfg, mode)
    deadline = time.monotonic() + cfg["max_minutes_per_study"] * 60
    tfs = cfg["modes"][mode]["timeframes"]
    compared = sum(tf not in cfg["disabled_timeframes"] and can_build(path.step, tf) for tf in tfs)
    results = []
    for i, tf in enumerate(tfs):
        try:
            results.append(study_timeframe(path, tf, symbol, mode, ind, cfg, parts, deadline, compared))
        except OutOfTime:
            results.append({"timeframe": tf, "status": "INCOMPLETE", "reason": "out of time"})
        progress(i + 1, len(tfs))
    head |= {"parts": parts, "timeframes": results}
    if any(r["status"] == "INCOMPLETE" for r in results):
        return head | {"status": "INCOMPLETE", "ranking": [], "winner": None, "reasons": ["the study ran out of time: no candidate from part of a search"]}
    return head | rank(results, cfg, policy, mode, quality, path.step == 0)
