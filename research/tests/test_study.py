"""Whole studies: no edge gives no winner, a real edge is found, the future never leaks in, and gates and score hold."""

import copy
import json

import numpy as np
import pytest

from aqre import evaluation as ev
from aqre.bars import DAY, HOUR, clean
from aqre.config import GATES, clean_policy, load, undecided
from aqre.exits import Exit, grid
from aqre.indicators import REGISTRY
from aqre.study import Market, Search, parts_of, rank, study
from aqre.synthetic import candles


@pytest.fixture(scope="session")
def edge():
    return clean(candles(HOUR, 400, seed=4, pull=0.02), 0.00002, HOUR, "test")


@pytest.fixture(scope="session")
def noise():
    return clean(candles(HOUR, 400, seed=4), 0.0003, HOUR, "test")


def go(data, cfg, policy):
    return study(*data, "XAUUSD", "long", "RSI", cfg, cfg["policy"] | policy)


def bare(res):
    return json.dumps([{k: v for k, v in r.items() if k != "seconds"} for r in res["timeframes"]])


def test_real_edge_is_found_and_repeats_exactly(edge, cfg, decided):
    a = go(edge, cfg, decided)
    assert a["status"] == "CANDIDATE", a["reasons"]
    assert a["winner"] in ("H1", "H2")
    b = go(edge, cfg, decided)
    assert bare(a) == bare(b) and a["snapshot"] == b["snapshot"]
    w1 = next(r for r in a["timeframes"] if r["timeframe"] == "W1")
    assert w1["status"] == "SKIPPED"


def test_no_edge_no_winner(noise, cfg, decided):
    r = go(noise, cfg, decided)
    assert r["status"] == "NO_ELIGIBLE" and r["winner"] is None and r["reasons"]


def test_open_owner_decisions_block_even_the_best(edge, cfg):
    r = go(edge, cfg, {})
    assert r["status"] == "NO_ELIGIBLE"
    assert "OWNER_DECISION:min_events" in r["reasons"] and "OWNER_DECISION:costs_approved" in r["reasons"]


def test_a_study_date_only_knows_the_past(edge, cfg):
    """Cut everything after one study date: the choice made on that date must be the same."""
    p, _ = edge
    ind = REGISTRY["RSI"]
    from aqre.bars import build
    def picks(path, at=None):
        b = build(path, "H1")
        x = grid(cfg, "XAUUSD", "long", "H1")
        s = Search(Market(path, b, cfg["symbols"]["XAUUSD"], cfg["execution"], sorted({e.horizon_min for e in x})), ind, x, cfg, float("inf"))
        d = np.array([4000, 5000]) if at is None else np.array([at])
        return s.best(d, [30, 60])
    full = picks(p)
    for j, at in enumerate((4000, 5000)):
        cut = p.until(int(p.t[at]) + HOUR)
        np.testing.assert_array_equal(picks(cut, at)[:, 0], full[:, j])
    assert (full >= 0).any()


def test_fast_choice_equals_a_plain_search(edge, cfg):
    """The parallel search against trading every combination one by one."""
    from aqre.bars import build
    p, _ = edge
    b = build(p, "H2")
    x = grid(cfg, "XAUUSD", "long", "H2")
    s = Search(Market(p, b, cfg["symbols"]["XAUUSD"], cfg["execution"], sorted({e.horizon_min for e in x})), REGISTRY["RSI"], x, cfg, float("inf"))
    date, days = 2500, 60
    got = int(s.best(np.array([date]), [days])[0, 0])
    lo = int(b.close_t[date]) - days * DAY
    def value(combo):
        e, one = s.split(combo)
        first = int(np.searchsorted(b.close_t, lo, "left"))
        bs, ss = s.signals(e, first - 1, date)
        tr = s.m.run(one, bs, ss)
        if not len(tr):
            return -np.inf
        i = tr[:, ev.K_IN].astype(int)
        known = s.m.exp_k[one.horizon_min][tr[:, ev.BAR].astype(int)] < s.m.row_k[date]
        r = tr[known & (p.t[i] >= lo), ev.NET]
        return r.mean() / max(r.std(), 1e-3) * np.sqrt(len(r)) if len(r) >= cfg["validation"]["min_fit_trades"] else -np.inf
    total = len(s.params) * len(x)
    some = np.random.default_rng(0).choice(total, 400, replace=False)
    assert got >= 0
    assert value(got) >= max(value(int(c)) for c in some) - 1e-3


def test_exit_grids_match_the_handbook():
    c = load()
    c["grid_profile"] = "handbook"
    one = [e for e in grid(c, "XAUUSD", "scalp", "M5") if e.model == "atr" and e.horizon_min == 60]
    # 99 periods x 46 stops x 76 targets
    assert len(one) == 99 * 46 * 76 == 346_104


def row(net, k_in=0, k_out=1, reason=1, mae=0.0, unclear=0):
    r = np.zeros(14)
    r[[ev.K_IN, ev.K_OUT, ev.REASON, ev.NET, ev.GROSS, ev.MAE, ev.UNCLEAR]] = k_in, k_out, reason, net, net, mae, unclear
    return r


def test_handbook_metrics_example(cfg):
    tr = np.array([row(20.0, i, i + 1) for i in range(6)] + [row(-20.0, 6 + i, 7 + i, 2) for i in range(4)])
    m = ev.metrics(tr, np.arange(20) * DAY, 0, 20 * DAY, cfg, "week")
    assert (m["profit_factor"], m["expectancy_r"], m["win_rate"]) == (1.5, 4.0, 0.6)
    only = ev.metrics(tr[:6], np.arange(20) * DAY, 0, 20 * DAY, cfg, "week")
    assert only["profit_factor"] is None and only["reasons"]["profit_factor"]
    assert ev.metrics(ev.NO_TRADES, np.arange(3), 0, DAY, cfg, "week")["n"] == 0


def test_open_loss_counts_in_the_drawdown(cfg):
    m = ev.metrics(np.array([row(1.0, 0, 1, 1, mae=0.9)]), np.arange(3) * DAY, 0, 3 * DAY, cfg, "week")
    assert m["max_drawdown_pct"] == pytest.approx(0.9)


def candidate(tf="H1", **k):
    m = {"n": 100, "expectancy_r": 0.2, "profit_factor": 1.5, "sharpe": 1.0, "max_drawdown_pct": 10.0, "positive_periods": 0.7, "unclear_pct": 5.0}
    c = {"timeframe": tf, "status": "OK", "validation": m, "development": {"expectancy_r": 0.25}, "test": {"expectancy_r": 0.1}, "neighbours": {"positive": 0.8},
         "cost_stress": {"degradation": 0.2}, "events": 150, "folds": 10, "live": {}}
    m.update(k.pop("m", {}))
    return c | k


@pytest.mark.parametrize("gate,change", [
    ("min_events", {"events": 4}), ("min_resolved_trades", {"m": {"n": 4}}), ("min_oos_folds", {"folds": 1}), ("max_drawdown_pct", {"m": {"max_drawdown_pct": 61}}),
    ("max_ambiguous_pct", {"m": {"unclear_pct": 61}}), ("max_cost_stress_degradation", {"cost_stress": {"degradation": 0.99}}), ("min_coverage_pct", {}),
])
def test_every_gate_refuses(cfg, decided, gate, change):
    policy = cfg["policy"] | decided
    if gate == "max_cost_stress_degradation":
        policy["gates"][gate] = 0.5
    assert set(policy["gates"]) == set(GATES)
    assert ev.gate(candidate(), policy, "long", 0.99, False) == []
    assert ev.gate(candidate(**change), policy, "long", 0.5 if gate == "min_coverage_pct" else 0.99, False) == [gate.upper()]


def test_a_great_score_never_beats_a_gate_and_the_test_only_refuses(cfg, decided, edge):
    policy, q = cfg["policy"] | decided, edge[1]
    great = candidate("H1", events=1, m={"expectancy_r": 0.9, "profit_factor": 5.0})
    r = rank([great, candidate("H2")], cfg, policy, "long", q, False)
    assert r["ranking"][0] == "H1" and r["winner"] == "H2"
    # the best one fails the final test: no winner, and the second does not step in
    bad = candidate("H1", m={"expectancy_r": 0.9}, test={"expectancy_r": -0.1})
    r = rank([bad, candidate("H2")], cfg, policy, "long", q, False)
    assert r["status"] == "NO_ELIGIBLE" and r["winner"] is None


def test_score_is_fixed_and_weighted(cfg):
    a, parts = ev.score(candidate(), cfg, "long")
    assert parts["expectancy"] == 50 and parts["profit_factor"] == 50 and 0 < a < 100
    assert ev.score(candidate(), cfg, "long")[0] == a
    for mode in ("scalp", "long"):
        assert sum(cfg["modes"][mode]["weights"].values()) == 100


def test_execution_choice_needs_quotes(cfg, decided):
    policy = cfg["policy"] | decided | {"execution_long": "quotes"}
    assert ev.gate(candidate(), policy, "long", 1, False) == ["NEEDS_BID_ASK_QUOTES"]


@pytest.mark.parametrize("change", [{"nope": 1}, {"gates": {"min_events": -1}}, {"gates": {"min_events": True}}, {"gates": {"x": 1}}, {"publish_mode": "always"}, {"costs_approved": 1}, {"switch_margin": "3"}])
def test_bad_owner_decisions_are_refused(change):
    old = load()["policy"]
    before = copy.deepcopy(old)
    with pytest.raises(ValueError):
        clean_policy(old, change)
    assert old == before
    assert len(undecided(old, "scalp")) == len(GATES) + 2


def test_exit_survives_storage():
    for x in (Exit("atr", 1.4, 2.2, 60, 14), Exit("fixed", 3, 6, 15), Exit("percentile", 0.7, 0.5, 60, 500)):
        assert Exit.of(json.loads(json.dumps(x.json()))) == x
