import copy

import numba
import pytest

from aqre.config import load

numba.set_num_threads(min(8, numba.get_num_threads()))

DECIDED = {"gates": {"min_events": 5, "min_resolved_trades": 5, "min_oos_folds": 2, "max_drawdown_pct": 60, "min_coverage_pct": 80, "max_ambiguous_pct": 60,
                     "max_cost_stress_degradation": 1}, "costs_approved": True, "execution_scalp": "bars", "execution_long": "bars"}


@pytest.fixture
def cfg():
    """The real configuration with a small grid and two timeframes, so a whole study takes a second."""
    c = copy.deepcopy(load())
    c["exits"]["starter"] = {"fixed": False, "atr": {"atr_period": [7, 14], "sl": [1.0, 2.0], "tp": [1.0, 2.0]}, "percentile": {"lookback": 200, "sl": [0.7], "tp": [0.5]}}
    c["modes"]["long"]["timeframes"] = ["H1", "H2", "W1"]
    c["modes"]["long"]["horizons_min"] = [720, 1440]
    c["modes"]["scalp"]["timeframes"] = ["M1", "H1"]
    c["validation"]["windows_days"] = [30, 60]
    c["validation"]["intervals_bars"] = {"default": [24, 48]}
    c["publishable_providers"] = ["test"]
    return c


@pytest.fixture
def decided():
    return copy.deepcopy(DECIDED)
