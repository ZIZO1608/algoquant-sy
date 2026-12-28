"""Measuring a list of trades, the pass/fail gates and the 0-100 score."""

import math

import numpy as np

from .bars import DAY
from .kernels import REASONS

BAR, SIDE, K_IN, K_OUT, REASON, ENTRY, SL, TP, EXIT, GROSS, NET, MFE, MAE, UNCLEAR = range(14)
NO_TRADES = np.zeros((0, 14))


def _round(v, d=4):
    return None if v is None or not math.isfinite(v) else round(float(v), d)


def metrics(tr: np.ndarray, t: np.ndarray, start: int, end: int, cfg: dict, by: str) -> dict:
    """`by`: "week" or "month", the periods stability is counted in. A figure that can't be worked out is null with a reason."""
    v = cfg["validation"]
    n = len(tr)
    why = {}
    if not n:
        return {"n": 0, "reasons": {"all": "no finished trades"}}
    r, reason = tr[:, NET], tr[:, REASON].astype(int)
    wins, losses = r[r > 0].sum(), -r[r < 0].sum()
    pf = wins / losses if losses > 0 else None
    if pf is None:
        why["profit_factor"] = "no losing trades"
    # daily results, days without a trade included
    out_t = t[tr[:, K_OUT].astype(int)]
    days = max(1, int((end - start) // DAY))
    daily = np.bincount(np.clip((out_t - start) // DAY, 0, days - 1), weights=r, minlength=days)
    weekday = (np.arange(days) + start // DAY + 3) % 7 < 5  # 1970-01-01 was a Thursday; Monday = 0
    daily = daily[weekday | (daily != 0)]
    dev, down = daily.std(), math.sqrt(np.mean(np.minimum(daily, 0) ** 2))
    sharpe = daily.mean() / dev * math.sqrt(252) if dev > 0 else None
    sortino = daily.mean() / down * math.sqrt(252) if down > 0 else None
    for k, x in (("sharpe", sharpe), ("sortino", sortino)):
        if x is None:
            why[k] = "no spread in the daily results"
    # drawdown of an account that risks the same share on each trade, open losses included
    f = v["risk_per_trade_pct"] / 100
    eq = peak = 1.0
    dd = 0.0
    for one, mae in zip(r, tr[:, MAE]):
        dd = max(dd, 1 - eq * max(0.0, 1 - f * mae) / peak)
        eq *= max(0.0, 1 + f * one)
        peak = max(peak, eq)
        dd = max(dd, 1 - eq / peak)
    if by == "week":
        period = (out_t // DAY + 3) // 7
    else:
        period = out_t.astype("datetime64[ms]").astype("datetime64[M]").astype(np.int64)
    per = np.array([r[period == p].sum() for p in np.unique(period)])
    share = {REASONS[k]: _round((reason == k).mean()) for k in (1, 2, 3)}
    mean_of = {REASONS[k]: _round(r[reason == k].mean()) if (reason == k).any() else None for k in (1, 2, 3)}
    return {
        "n": n, "net_r": _round(r.sum()), "expectancy_r": _round(r.mean()), "gross_expectancy_r": _round(tr[:, GROSS].mean()),
        "profit_factor": _round(pf), "win_rate": _round((r > 0).mean()), "sharpe": _round(sharpe), "sortino": _round(sortino),
        "max_drawdown_pct": _round(100 * dd), "periods": len(per), "positive_periods": _round((per > 0).mean()), "period": by,
        "first_barrier": share, "mean_r_by_barrier": mean_of, "mfe_r": _round(tr[:, MFE].mean()), "mae_r": _round(tr[:, MAE].mean()),
        "unclear_pct": _round(100 * tr[:, UNCLEAR].mean()), "avg_minutes": _round((out_t - t[tr[:, K_IN].astype(int)]).mean() / 60_000, 1), "reasons": why,
    }


def interval(tr: np.ndarray, t: np.ndarray, cfg: dict, compared: int) -> list | None:
    """Confidence interval of the mean result, resampling whole days because trades of one day are related. The level is
    raised for the number of timeframes compared on the same period (Bonferroni)."""
    v = cfg["validation"]
    if len(tr) < 10:
        return None
    day = t[tr[:, K_IN].astype(int)] // DAY
    ids = np.unique(day, return_inverse=True)[1]
    total, count = np.bincount(ids, weights=tr[:, NET]), np.bincount(ids)
    pickd = np.random.default_rng(v["seed"]).integers(0, len(total), (v["bootstrap"], len(total)))
    means = total[pickd].sum(1) / count[pickd].sum(1)
    a = (1 - v["confidence"]) / max(1, compared) / 2
    return [_round(np.quantile(means, a)), _round(np.quantile(means, 1 - a))]


def predictive(o, spread, k_in, k_out, side, all_in, all_out) -> dict:
    """The signal alone, without stop or target: where was the price at the end of a fixed horizon, after the spread?
    Compared with opening the same mix of buys and sells after every candle of the same period."""
    def moves(a, b, s):
        buy, sell = (o[b] - o[a] - spread[a]) / o[a], (o[a] - o[b] - spread[b]) / o[a]
        return np.where(s == 1, buy, sell)
    if not len(k_in):
        return {"n_events": 0}
    r = moves(k_in, k_out, side)
    share = float((side == 1).mean())
    base = share * moves(all_in, all_out, 1).mean() + (1 - share) * moves(all_in, all_out, -1).mean() if len(all_in) else None
    return {"n_events": len(r), "hit_rate": _round((r > 0).mean()), "mean_return_pct": _round(100 * r.mean(), 5), "median_return_pct": _round(100 * np.median(r), 5),
            "baseline_return_pct": _round(100 * base, 5) if base is not None else None}


def scale(value, bounds) -> float:
    lo, hi = bounds
    return 100 * min(1.0, max(0.0, (value - lo) / (hi - lo)))


def score(c: dict, cfg: dict, mode: str) -> tuple[float, dict]:
    m = c["validation"]
    dev = c["development"]["expectancy_r"]
    raw = {
        "expectancy": m["expectancy_r"], "profit_factor": m["profit_factor"] if m["profit_factor"] is not None else math.inf,
        "sharpe": m["sharpe"] or 0.0, "drawdown": m["max_drawdown_pct"], "stability": m["positive_periods"],
        "params": c["neighbours"]["positive"] or 0.0, "cost": c["cost_stress"]["degradation"], "sample": m["n"],
        "walk_forward": m["expectancy_r"] / dev if dev and dev > 0 else 0.0,
    }
    parts = {k: round(scale(raw[k], cfg["scales"][k]), 2) for k in raw}
    w = cfg["modes"][mode]["weights"]
    return round(sum(parts[k] * w[k] for k in w) / 100, 2), parts


def gate(c: dict, policy: dict, mode: str, coverage: float, quotes: bool) -> list[str]:
    """Reasons this candidate may not win; [] = it passed. Open owner decisions are listed too: never a silent pass."""
    from .config import undecided
    out = [f"OWNER_DECISION:{k}" for k in undecided(policy, mode)]
    m, g = c["validation"], policy["gates"]
    checks = [
        ("min_events", c["events"], 1), ("min_resolved_trades", m["n"], 1), ("min_oos_folds", c["folds"], 1), ("max_drawdown_pct", m.get("max_drawdown_pct"), -1),
        ("min_coverage_pct", 100 * coverage, 1), ("max_ambiguous_pct", m.get("unclear_pct"), -1), ("max_cost_stress_degradation", c["cost_stress"]["degradation"], -1),
    ]
    for name, value, sign in checks:
        if g[name] is not None and (value is None or sign * value < sign * g[name]):
            out.append(name.upper())
    if not (m.get("expectancy_r") or 0) > 0:
        out.append("VALIDATION_EXPECTANCY_NOT_POSITIVE")
    if policy[f"execution_{mode}"] == "quotes" and not quotes:
        out.append("NEEDS_BID_ASK_QUOTES")
    if c["live"] is None:
        out.append("NO_CURRENT_SETTING")
    return out
