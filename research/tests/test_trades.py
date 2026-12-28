"""Handbook 8.2 (fixtures), AC-13 to AC-17: how one trade ends and what it earns."""

import math

import numpy as np
import pytest

from aqre import kernels as k
from aqre.bars import Bars, Path
from aqre.exits import Exit
from aqre.study import Market

FREE = {"tick": 0.01, "commission": 0.0, "swap_per_day": 0.0}


def quotes(bid, spread=0.0, dt=60_000):
    p = np.asarray(bid, float)
    return Path(np.arange(len(p)) * dt, p, p, p, p, np.full(len(p), float(spread)), 0, "fixture")


def end(side, sl, tp, bid, expiry=10**12, spread=0.0):
    q = quotes(bid, spread)
    reason, row, px, both = k.walk(q.t, q.o, q.h, q.l, q.spread, side, 0, sl, tp, expiry)
    return k.REASONS[reason], row, px, both


@pytest.mark.parametrize("side,sl,tp,bid,reason,gross", [
    (1, 93, 111, [100, 97, 111], "TP_FIRST", 11),
    (1, 93, 111, [100, 93, 111], "SL_FIRST", -7),
    (-1, 107, 89, [100, 102, 89], "TP_FIRST", 11),
    (-1, 107, 89, [100, 107, 89], "SL_FIRST", -7),
    (1, 93, 111, [100, 90], "SL_FIRST", -10),  # a gap past the stop fills at the worse price
    (-1, 107, 89, [100, 112], "SL_FIRST", -12),
])
def test_first_barrier(side, sl, tp, bid, reason, gross):
    got, _, px, _ = end(side, sl, tp, bid)
    assert got == reason
    assert side * (px - 100) == gross


def test_time_limit_closes_at_the_first_price_at_or_after_it():
    assert end(1, 93, 111, [100, 101, 104, 111], expiry=120_000)[:3] == ("TIME_FIRST", 2, 104)
    # equal times: the time limit comes first, as fixed in the configuration of the engine
    assert end(1, 93, 111, [100, 101, 111], expiry=120_000)[0] == "TIME_FIRST"


def test_no_end_in_the_data_is_neither_win_nor_loss():
    assert end(1, 93, 111, [100, 101])[0] == "CENSORED"


def test_unclear_candle_counts_as_the_stop_and_is_marked():
    p = Path(np.array([0]), *(np.array([v], float) for v in (100, 111, 93, 100, 0)), 60_000)
    for side, sl, tp in ((1, 93, 111), (-1, 111, 93)):
        reason, _, px, both = k.walk(p.t, p.o, p.h, p.l, p.spread, side, 0, sl, tp, 10**12)
        assert (k.REASONS[reason], px, both) == ("SL_FIRST", sl, True)


def test_spread_is_paid_once():
    # BUY at Ask 100.02, out at Bid 100.50, commission 0.01 per unit
    entry = k.fill_price(np.array([100.0]), np.array([0.02]), 1, 0, 0.0)
    assert entry == pytest.approx(100.02)
    gross, net = k.net_r(entry, 100.50, k.TIME, 1, 1.0, 0.02, 0.0, 0.01 / entry, 0.0, 0)
    assert (gross, net) == (pytest.approx(0.48), pytest.approx(0.47))
    # SELL at Bid 100.00, out at Ask 99.50
    assert end(-1, 105, 99.5, [100, 99.48], spread=0.02)[:3] == ("TP_FIRST", 1, 99.5)
    assert k.net_r(k.fill_price(np.array([100.0]), np.array([0.02]), -1, 0, 0.0), 99.5, k.TP, -1, 1.0, 0.02, 0.0, 0.0, 0.0, 0)[0] == pytest.approx(0.5)


def test_costs_come_off_once():
    assert k.net_r(100.0, 111.0, k.TP, 1, 1.0, 0.0, 0.0, 0.004, 0.0, 0) == (pytest.approx(11), pytest.approx(10.6))
    # held over two nights
    assert k.net_r(100.0, 111.0, k.TP, 1, 1.0, 0.0, 0.0, 0.0, 0.001, 2)[1] == pytest.approx(10.8)


def test_a_night_is_charged_when_the_broker_day_ends_not_after_24_hours():
    from aqre.__main__ import when
    from aqre.bars import HOUR
    t = when("2026-01-14T20:00:00Z") + np.arange(60) * HOUR  # 5 pm New York is 22:00 UTC in winter
    q = quotes(np.full(60, 100.0))
    q.t = t
    z = np.full(3, 100.0)
    at = np.array([t[0], t[3], t[0]])
    m = Market(q, Bars("H1", at - HOUR, at, z, z, z, z), FREE | {"swap_per_day": 0.001}, {"slippage_of_spread": 0.0, "min_stop_spreads": 0.0, "max_entry_delay_h": 80}, [240, 1440 * 2])
    net = lambda b, h: m.run(Exit("fixed", 50, 50, h), [b], [0])[0, 10] * 50
    assert net(0, 240) == pytest.approx(-0.1)  # 20:00 to 00:00: four hours, one night
    assert net(1, 240) == pytest.approx(0)  # 23:00 to 03:00: none
    assert net(0, 2880) == pytest.approx(-0.2)  # two days, two nights


def test_levels_for_both_sides():
    assert k.levels(2650.0, 1, 5 * 1.4, 5 * 2.2, 0.01, 0.0) == (pytest.approx(2643), pytest.approx(2661))
    assert k.levels(2650.0, -1, 5 * 1.4, 5 * 2.2, 0.01, 0.0) == (pytest.approx(2657), pytest.approx(2639))
    for side in (1, -1):
        sl, tp = k.levels(100.004, side, 1.0, 1.0, 0.25, 0.0)
        assert (sl / 0.25).is_integer() and (tp / 0.25).is_integer()
        assert side * (100.004 - sl) >= 1.0, "rounding never makes the risk smaller than planned"


@pytest.mark.parametrize("s,p,least", [(0, 1, 0), (math.nan, 1, 0), (1, math.nan, 0), (-1, 1, 0), (1, 1, 1.5), (200, 1, 0)])
def test_invalid_plan(s, p, least):
    assert math.isnan(k.levels(100.0, 1, s, p, 0.01, least)[0])


@pytest.mark.parametrize("side,bid,mfe,mae", [(1, [100, 97, 105, 111, 99], 11, 3), (1, [100, 93, 108, 111], 11, 7), (-1, [100, 102, 95, 89], 11, 2)])
def test_excursions(side, bid, mfe, mae):
    q = quotes(bid)
    assert k.excursion(q.h, q.l, q.spread, side, 100.0, 0, len(q)) == (mfe, mae)


def market(bid, closes, horizon=60, spread=0.0, spec=FREE):
    q = quotes(bid, spread)
    closes = np.array(closes)
    z = np.full(len(closes), 100.0)
    return Market(q, Bars("M1", closes - 60_000, closes, z, z, z, z), spec, {"slippage_of_spread": 0.0, "min_stop_spreads": 0.0, "max_entry_delay_h": 80}, [horizon])


def test_entry_is_the_first_price_after_the_signal_and_one_trade_at_a_time():
    m = market([100, 101, 102, 103, 104, 105, 106, 107], [60_000, 120_000, 240_000], horizon=2)
    tr = m.run(Exit("fixed", 50, 50, 2), [0, 1, 2], [0, 0, 0])
    # the second signal comes while the first trade is open; the third when it has just ended
    assert [(int(r[2]), int(r[3]), r[5], r[8]) for r in tr] == [(1, 3, 101, 103), (4, 6, 104, 106)]
    assert m.run(Exit("fixed", 50, 50, 2), [2], [1])[0][9] == pytest.approx(-2 / 50)


def test_search_and_detail_agree():
    """The fast table and the detailed run are two paths to one answer."""
    rng = np.random.default_rng(3)
    m = market(100 + np.cumsum(rng.normal(0, 0.3, 4000)), np.arange(1, 3000) * 60_000, horizon=45, spread=0.05, spec={"tick": 0.01, "commission": 1e-5, "swap_per_day": 1e-4})
    x = Exit("fixed", 1.5, 2.0, 45)
    p, d = m.path, np.array([[[1.5] * len(m.bars)] * 2])
    R, K = k.outcome_table(p.t, p.o, p.h, p.l, p.spread, m.entry_k, m.exp_t[45][None], m.exp_k[45][None], d, d * 2 / 1.5, np.array([0]), *m.money, m.day)
    for side in (0, 1):
        for b in range(0, 2900, 97):
            tr = m.run(x, [b], [side])
            assert tr[0, 10] == pytest.approx(R[0, side, b], rel=1e-5) and tr[0, 3] == K[0, side, b]


def test_handbook_expectancy_example():
    """4.6: 48% x 11 - 39% x 7 + 13% x 0.6 - 0.4 = 2.228, over 7 = 0.3182857 R."""
    r = [(11 - 0.4) / 7] * 48 + [(-7 - 0.4) / 7] * 39 + [(0.6 - 0.4) / 7] * 13
    assert np.mean(r) == pytest.approx(0.3182857, abs=1e-6)
