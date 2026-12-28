"""AC-05 and handbook 2.4-2.6: cleaning prices and building timeframes."""

import numpy as np
import pytest

from aqre.bars import DAY, HOUR, build, clean, shift
from aqre.config import MIN_MS
from aqre.store import path_with_open, split_forming
from aqre.synthetic import candles
from aqre.__main__ import when


def path(rows, step=MIN_MS):
    return clean(rows, 0.0, step, "t")[0]


def test_handbook_example():
    t = when("2026-01-05T08:58:00Z")
    p = path([[t, 1, 1, 1, 1], [t + MIN_MS, 1, 1, 1, 1], [t + 2 * MIN_MS, 100, 103, 99, 102], [t + 3 * MIN_MS, 102, 104, 101, 103]])
    b = build(p, "M2")
    assert (b.o[-1], b.h[-1], b.l[-1], b.c[-1]) == (100, 104, 99, 103)
    assert b.close_t[-1] == when("2026-01-05T09:02:00Z")


def test_a_candle_that_is_not_over_does_not_exist():
    t = when("2026-01-05T08:00:00Z")
    p = path([[t + i * HOUR, 1, 1, 1, 1] for i in range(-8, 3)], HOUR)
    assert build(p, "H4").close_t.max() <= t + 3 * HOUR


def test_broker_day_ends_at_5pm_new_york_all_year():
    assert shift(when("2026-01-15T00:00:00Z")) == 2 * HOUR and shift(when("2026-07-15T00:00:00Z")) == 3 * HOUR
    assert shift(when("2026-03-08T06:59:00Z")) == 2 * HOUR and shift(when("2026-03-08T07:00:00Z")) == 3 * HOUR
    p = path(candles(HOUR, 365), HOUR)
    b = build(p, "D1")
    ends = {(int(c) // HOUR) % 24 for c in b.close_t}
    assert ends == {21, 22}
    assert not np.any(np.diff(b.close_t) <= 0)
    w = build(p, "W1")
    # a broker week runs from Monday 00:00 to Monday 00:00 on its own clock, which is Sunday evening in UTC
    assert {(int(c) // DAY + 3) % 7 for c in w.close_t} == {6}


def test_bad_rows_go_and_nothing_is_filled_in():
    r = candles(HOUR, 60)
    n = len(r)
    bad = r.copy()
    bad[5, 2] = bad[5, 3] - 1  # high under low
    bad[6, 4] = np.nan
    bad[7, 1] = bad[7, 2] + 5  # open over high
    fixed = r[10].copy()
    p, q = clean(np.concatenate([bad, [fixed]]), 0.0, HOUR, "t")
    assert (q.rejected, q.duplicates, len(p)) == (3, 1, n - 3)
    assert not np.isin(r[[5, 6, 7], 0], p.t).any()


def test_weekends_are_not_gaps_but_missing_hours_are():
    r = candles(HOUR, 90)
    _, q = clean(r, 0.0, HOUR, "t")
    assert q.gaps == [] and q.coverage > 0.98
    hole = np.delete(r, np.s_[400:430], axis=0)
    _, q2 = clean(hole, 0.0, HOUR, "t")
    assert q2.gaps and q2.coverage < q.coverage
    assert clean(r[:20], 0.0, HOUR, "t")[1].status == "INSUFFICIENT"


def test_forming_candle_gives_only_its_opening_price():
    r = np.c_[candles(HOUR, 10), np.full(len(candles(HOUR, 10)), np.nan)]
    now = int(r[-1, 0]) + HOUR // 2
    done, forming = split_forming(r, HOUR, now)
    assert len(done) == len(r) - 1
    p = path_with_open(clean(done[:, :5], 0.0003, HOUR, "t")[0], forming)
    assert p.h[-1] == p.l[-1] == p.o[-1] == r[-1, 1]


def test_too_coarse_data_is_refused():
    with pytest.raises(ValueError):
        build(path(candles(5 * MIN_MS, 3), 5 * MIN_MS), "M6")
