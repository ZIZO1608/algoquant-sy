"""The worker and the API: schedule, approval, one winner, issued plans, stale prices, and what visitors can see."""

import json
import sqlite3

import numpy as np
import pytest
from fastapi.testclient import TestClient

from aqre.api import create
from aqre.bars import DAY, HOUR
from aqre.config import MIN_MS
from aqre.service import Refused, Service
from aqre.store import Store
from aqre.synthetic import candles

K = ("long", "XAUUSD", "RSI")
KEY = "k" * 32
ROWS = candles(HOUR, 420, seed=4, pull=0.02)


class World:
    """A clock and a price feed. The feed includes the forming candle, as the website does."""

    def __init__(self, folder, cfg, monkeypatch):
        monkeypatch.setenv("AQRE_PROVIDER", "test")
        cfg["enabled"] = {"symbols": ["XAUUSD"], "indicators": ["RSI"]}
        cfg["symbols"]["XAUUSD"]["spread"] = 0.00002
        self.cfg, self.rows, self.down = cfg, ROWS, False
        self.at(int(ROWS[5600, 0]) + 2 * MIN_MS)
        self.s = Service(Store(str(folder), cfg["policy"]), cfg, fetch=self.fetch, now=lambda: self.now)
        self.s.ensure_jobs()
        self.s.change_schedule({"auto_trial": False}, "test")

    def at(self, t):
        self.now = t

    def fetch(self, symbol, base, since):
        if self.down:
            raise ConnectionError("no feed")
        r = self.rows if base == "H1" else self.rows[:0]
        return r[(r[:, 0] >= since) & (r[:, 0] <= self.now)].tolist()

    def refresh(self):
        self.s.refresh("XAUUSD", "H1")

    def job(self):
        return self.s.s.one("SELECT * FROM jobs WHERE mode = 'long'")

    def study(self):
        self.refresh()
        return self.s.run_job(self.job())

    def winners(self):
        return {r["version"]: r["status"] for r in self.s.s.all("SELECT version, status FROM winners")}

    def published(self, decided):
        self.s.change_policy(decided, "owner")
        r = self.study()
        assert r["status"] == "CANDIDATE", r
        v = next(iter(self.winners()))
        self.s.act(v, "publish", "owner")
        return v


@pytest.fixture
def w(tmp_path, cfg, monkeypatch):
    return World(tmp_path, cfg, monkeypatch)


@pytest.fixture
def web(w):
    c = TestClient(create(w.s, KEY))
    c.headers["X-AQRE-Key"] = KEY
    return c


def ask(web, path, **more):
    return web.get(path, params=dict(zip(("mode", "symbol", "indicator"), K)) | more).json()


def test_nothing_is_published_before_the_owner_decides(w, web):
    assert ask(web, "/v1/winners")["status"] == "STUDYING"
    assert w.study()["status"] == "NO_ELIGIBLE"
    assert w.winners() == {}
    r = ask(web, "/v1/winners")
    assert (r["status"], r["winner"]) == ("NO_ELIGIBLE", None)
    assert ask(web, "/v1/signals/latest")["signal"] is None


def test_the_overview_names_one_timeframe_with_its_own_reasons(w, web):
    w.study()
    row = next(r for r in web.get("/admin/overview").json()["rows"] if r["mode"] == "long")
    mine = {t["timeframe"]: t["failed"] for t in web.get(f"/admin/runs/{row['run']['id']}").json()["timeframes"] if t["status"] == "OK"}
    c = row["run"]["closest"]
    assert c["reasons"] == mine[c["timeframe"]] and len(c["reasons"]) == min(map(len, mine.values()))


def test_every_indicator_switched_on_can_be_studied():
    from aqre.config import load
    from aqre.indicators import REGISTRY
    e = load()["enabled"]
    assert e["symbols"] == ["XAUUSD"] and len(set(e["indicators"])) == 12
    assert all(REGISTRY[i].signal for i in e["indicators"])


def test_publish_reject_rollback_and_one_winner(w, decided, web):
    v = w.published(decided)
    assert w.winners() == {v: "APPROVED"}
    first = w.s.active(K)
    with pytest.raises(sqlite3.IntegrityError):  # the database itself refuses a second winner
        w.s.s.run("INSERT INTO winners SELECT NULL, 'x', mode, symbol, indicator, run_id, provider, timeframe, entry, exit, window_days, interval_bars, score, metrics, policy_version, status, reason, approver, created_at, effective_at FROM winners")
    with pytest.raises(Refused):
        w.s.act(v, "reject", "owner")
    # a second version takes over in one step, and the first can come back
    run = w.s.s.one("SELECT * FROM runs WHERE id = ?", first["run_id"])
    body = {t["timeframe"]: json.loads(t["body"]) for t in w.s.s.all("SELECT timeframe, body FROM trials WHERE run_id = ?", run["id"])}
    second = w.s.save(K, run["id"], first["policy_version"], {"provider": "test"}, body[first["timeframe"]], "CANDIDATE")["version"]
    w.s.act(second, "publish", "owner")
    assert w.winners() == {v: "SUPERSEDED", second: "APPROVED"}
    w.s.act(v, "rollback", "owner")
    assert w.winners() == {v: "APPROVED", second: "SUPERSEDED"}
    w.s.act(v, "suspend", "owner")
    assert ask(web, "/v1/winners")["status"] == "NO_ELIGIBLE"
    done = [r["action"] for r in w.s.s.all("SELECT action FROM audit")]
    assert done.count("published") == 3 and "suspended" in done and "policy" in done
    assert (w.s.s.dir / "snapshots" / f"{run['id']}.npz").exists()


def test_old_rules_and_foreign_prices_cannot_be_published(w, decided):
    w.s.change_policy(decided, "owner")
    w.study()
    v = next(iter(w.winners()))
    w.cfg["publishable_providers"] = ["orbex"]
    with pytest.raises(Refused, match="test"):
        w.s.act(v, "publish", "owner")
    w.cfg["publishable_providers"] = ["test"]
    w.s.change_policy({"switch_margin": 4}, "owner")
    with pytest.raises(Refused, match="decisions changed"):
        w.s.act(v, "publish", "owner")
    assert w.winners() == {v: "CANDIDATE"}


def test_schedule_counts_real_candles_only(w):
    w.study()
    due = json.loads(w.job()["due"])
    k = due["H1"]
    start = int(ROWS[5600, 0])
    later = ROWS[ROWS[:, 0] > start, 0].astype(int)
    w.at(int(later[k - 2]) + MIN_MS)
    w.refresh()
    assert w.s.is_due(w.job()) is False
    w.at(int(later[k - 1]) + MIN_MS)
    w.refresh()
    assert w.s.is_due(w.job()) is True
    # two months pass without a single candle: still not due
    w.s.s.run("UPDATE jobs SET last_cutoff = ?", int(ROWS[-1, 0]) + HOUR)
    w.at(int(ROWS[-1, 0]) + 60 * DAY)
    w.refresh()
    assert w.s.is_due(w.job()) is False


def test_crash_and_retry(w, monkeypatch):
    w.refresh()
    w.s.s.run("UPDATE jobs SET state = 'running', attempts = 1")
    w.s.recover()
    assert w.job()["state"] == "queued"
    monkeypatch.setattr("aqre.service.study", lambda *a: 1 / 0)
    for state in ("queued", "queued", "failed"):
        j = w.job()
        w.s.s.run("UPDATE jobs SET attempts = attempts - 1 WHERE mode = 'long' AND attempts = 1 AND ? = 'x'", state)
        assert w.s.run_job(j) is None
    assert w.job()["state"] == "failed" and "ZeroDivisionError" in w.job()["error"]
    assert w.s.s.one("SELECT count(*) AS n FROM trials")["n"] == 0
    w.s.request(*K)
    assert w.job()["state"] == "queued"


def test_an_error_while_saving_keeps_nothing(w, decided, monkeypatch):
    w.s.change_policy(decided, "owner")
    monkeypatch.setattr(w.s, "decide", lambda *a: 1 / 0)
    assert w.study() is None
    assert w.job()["state"] == "queued" and w.winners() == {}
    assert w.s.s.one("SELECT count(*) AS n FROM trials")["n"] == 0


def test_too_little_data_is_looked_at_again(w):
    w.rows = ROWS[5500:]
    w.study()
    assert json.loads(w.job()["due"])


def test_no_prices_is_waiting_not_failing(w):
    w.down = True
    for _ in range(5):
        w.s.looked = float("-inf")
        assert w.s.round() is None
    assert w.job()["state"] == "queued" and w.job()["attempts"] == 0


def run_until_signal(w, start=5601, stop=6800):
    for i in range(start, stop):
        w.at(int(w.rows[i, 0]) + 2 * MIN_MS)
        w.refresh()
        w.s.signals()
        if r := w.s.s.one("SELECT * FROM signals ORDER BY id DESC LIMIT 1"):
            return i, r
    raise AssertionError("no signal")


def test_signal_life(w, decided, web):
    v = w.published(decided)
    i, r = run_until_signal(w)
    x = json.loads(w.s.active(K)["exit"])
    # entry: the opening price of the candle after the signal closed, on the right side of the spread
    side = 1 if r["side"] == "BUY" else -1
    assert r["entry_time"] == w.rows[i, 0] >= r["bar_close"] and r["bar_close"] <= w.now
    # and it is a signal the finished candles really give
    from aqre.bars import build
    from aqre.indicators import REGISTRY
    p, _ = w.s.path("XAUUSD", "long")
    b, ind = build(p, r["timeframe"]), REGISTRY["RSI"]
    params = tuple(json.loads(w.s.active(K)["entry"])[n] for n in ind.params)
    assert b.close_t[-1] == r["bar_close"] and ind.signal(b, params, ind.lines(b, params, {}))[-1] == side
    assert side * (r["entry_ref"] - w.rows[i, 1]) >= 0
    assert side * (r["tp"] - r["entry_ref"]) > 0 > side * (r["sl"] - r["entry_ref"])
    assert r["expiry"] == r["entry_time"] + x["horizon_minutes"] * MIN_MS
    # asked again in the same candle: the same single event
    w.s.signals()
    assert w.s.s.one("SELECT count(*) AS n FROM signals")["n"] == 1
    with pytest.raises(sqlite3.IntegrityError):
        w.s.s.run("UPDATE signals SET sl = sl + 1")
    seen = ask(web, "/v1/signals/latest")
    assert seen["status"] == "ACTIVE" and seen["signal"]["reference_only"] and seen["signal"]["entry_ref"] == r["entry_ref"]
    # the winner is suspended: the issued plan is still followed to its end, unchanged
    w.s.act(v, "suspend", "owner")
    for n in range(i + 1, i + 60):
        w.at(int(w.rows[n, 0]) + 2 * MIN_MS)
        w.refresh()
        w.s.signals()
    o = w.s.s.one("SELECT * FROM outcomes")
    assert o["status"] in ("TARGET_REACHED", "STOP_REACHED", "EXPIRED")
    assert w.s.s.one("SELECT * FROM signals") == r
    assert web.get(f"/v1/signals/evt-{r['id']:06d}").json()["status"] == o["status"]


def test_live_result_equals_the_study(w, decided):
    """AC-18: the plan issued live and the same signal in a study end the same way."""
    from aqre.bars import build
    from aqre.exits import Exit
    from aqre.study import Market
    w.published(decided)
    i, r = run_until_signal(w)
    for n in range(i + 1, i + 60):
        w.at(int(w.rows[n, 0]) + 2 * MIN_MS)
        w.refresh()
        w.s.signals()
    o = w.s.s.one("SELECT * FROM outcomes WHERE signal_id = ?", r["id"])
    p, _ = w.s.path("XAUUSD", "long")
    b = build(p, r["timeframe"])
    x = Exit.of(json.loads(w.s.active(K)["exit"]))
    m = Market(p, b, w.cfg["symbols"]["XAUUSD"], w.cfg["execution"], [x.horizon_min])
    bar = int(np.searchsorted(b.close_t, r["bar_close"]))
    tr = m.run(x, [bar], [0 if r["side"] == "BUY" else 1])
    assert tr[0, 5] == pytest.approx(r["entry_ref"]) and tr[0, 6] == pytest.approx(r["sl"]) and tr[0, 7] == pytest.approx(r["tp"])
    assert p.t[int(tr[0, 3])] == o["exit_time"] and tr[0, 10] == pytest.approx(o["net_r"])


def test_no_late_signal_after_an_outage(w, decided):
    w.published(decided)
    i, r = run_until_signal(w)
    w.s.s.run("DELETE FROM signals")
    w.at(int(w.rows[i, 0]) + 40 * MIN_MS)
    w.s.signals()
    assert not w.s.s.one("SELECT 1 FROM signals")


def test_stale_prices_stop_signals(w, decided, web):
    w.published(decided)
    w.down = True
    w.at(w.now + 4 * HOUR)
    if w.s.is_stale("XAUUSD", "H1", int(ROWS[5600, 0])):  # not when this lands on a weekend
        w.refresh()
        assert ask(web, "/v1/winners")["status"] == "STALE"
        w.s.signals()
        assert not w.s.s.one("SELECT 1 FROM signals")
    else:
        pytest.fail("pick another date for this test")


def test_weekend_is_not_stale(w):
    from aqre.__main__ import when
    w.at(when("2025-08-02T12:00:00Z"))
    assert w.s.is_stale("XAUUSD", "H1", when("2025-08-01T20:00:00Z")) is False
    assert w.s.is_stale("BTCUSD", "H1", when("2025-08-01T20:00:00Z")) is True


def test_renewal_suspends_a_winner_that_stops_working(w, decided):
    v = w.published(decided)
    noise = candles(HOUR, 420, seed=9)
    w.rows = noise
    for f in (w.s.s.dir / "prices").glob("*.npy"):
        f.unlink()
    w.study()
    assert w.winners()[v] == "SUSPENDED"


def test_the_api_is_closed_without_the_key(w):
    c = TestClient(create(w.s, KEY))
    for path in ("/v1/symbols", "/v1/winners", "/admin/overview", "/admin/runs"):
        assert c.get(path).status_code == 401
        assert c.get(path, headers={"X-AQRE-Key": "k" * 31 + "x"}).status_code == 401
    assert c.post("/admin/policy", json={"change": {}}).status_code == 401
    assert c.get("/health").status_code == 200
    with pytest.raises(SystemExit):
        create(w.s, "short")


def test_visitors_never_see_competitors_or_settings(w, decided, web):
    v = w.published(decided)
    r = ask(web, "/v1/winners")
    assert r["status"] == "APPROVED" and r["winner"]["winner_version"] == v
    text = json.dumps([r, ask(web, "/v1/signals/latest"), web.get("/v1/series", params={"winner_version": v}).json(), web.get("/v1/indicators", params={"mode": "long", "symbol": "XAUUSD"}).json()])
    for word in ("ranking", "trials", "entry_params", "exit_policy", "failed", "score_parts", "policies", "neighbours"):
        assert word not in text
    w.s.change_policy({"show_params_to_clients": True}, "owner")
    assert "entry_params" in ask(web, "/v1/winners")["winner"]
    assert web.get("/v1/winners", params={"mode": "x", "symbol": "XAUUSD", "indicator": "RSI"}).status_code == 400
    assert web.get("/v1/signals/evt-999999").status_code == 404


def test_admin_api(w, decided, web):
    assert web.post("/admin/policy", json={"change": {"gates": {"min_events": -5}}}).status_code == 409
    assert web.post("/admin/policy", json={"change": decided, "actor": "owner"}).json()["version"] == 2
    w.study()
    o = web.get("/admin/overview").json()
    row = next(r for r in o["rows"] if r["mode"] == "long")
    assert row["candidate"]["blocked"] == "" and o["undecided"] == {"scalp": [], "long": []}
    one = web.get(f"/admin/runs/{row['run']['id']}").json()
    assert {t["timeframe"] for t in one["timeframes"]} == {"H1", "H2", "W1"} and one["versions"]
    assert web.post("/admin/winners", json={"version": row["candidate"]["version"], "action": "publish"}).status_code == 200
    assert web.post("/admin/winners", json={"version": row["candidate"]["version"], "action": "publish"}).status_code == 409
    assert web.post("/admin/runs", json=dict(zip(("mode", "symbol", "indicator"), K))).status_code == 200
    assert web.post("/admin/runs", json={"mode": "long", "symbol": "EURUSD", "indicator": "RSI"}).status_code == 409


# ---------- private trials ----------
def trial(w, decided):
    w.s.change_policy(decided, "owner")
    assert w.study()["status"] == "CANDIDATE"
    v = next(iter(w.winners()))
    w.s.act(v, "try", "owner")
    return v


def walk_on(w, a, n):
    for i in range(a, a + n):
        w.at(int(w.rows[i, 0]) + 2 * MIN_MS)
        w.refresh()
        w.s.signals()


def test_trial_is_followed_and_never_public(w, decided, web):
    v = trial(w, decided)
    assert w.winners() == {v: "CANDIDATE"}, "it still waits for a decision"
    walk_on(w, 5601, 400)
    t = web.get("/admin/overview").json()["trials"][0]
    assert t["version"] == v and t["finished"] > 0 and t["ended_at"] is None
    rows = web.get(f"/admin/trials/{t['id']}").json()["rows"]
    done = [r["net_r"] for r in rows if r["status"]]
    assert len(done) == t["finished"] and t["total_r"] == pytest.approx(sum(done), abs=1e-3)
    assert sum(r["status"] is None for r in rows) <= 1, "one open plan at a time"
    # visitors: nothing, on every endpoint
    assert ask(web, "/v1/winners")["winner"] is None
    latest = ask(web, "/v1/signals/latest")
    assert latest["signal"] is None and latest["previous"] is None
    assert web.get("/v1/series", params={"winner_version": v}).status_code == 404
    assert web.get("/v1/signals/evt-000001").status_code == 404
    assert w.s.s.one("SELECT count(*) AS n FROM signals")["n"] == 0


def test_trial_gives_the_signals_a_published_model_would(w, decided):
    v = trial(w, decided)
    w.s.act(v, "publish", "owner")
    walk_on(w, 5601, 300)
    cols = "side, bar_close, entry_time, entry_ref, sl, tp, expiry"
    a, b = w.s.s.all(f"SELECT {cols} FROM signals ORDER BY id"), w.s.s.all(f"SELECT {cols} FROM watch_signals ORDER BY id")
    assert a and a == b
    out = lambda sql: [r["net_r"] for r in w.s.s.all(sql)]
    assert out("SELECT net_r FROM outcomes ORDER BY signal_id") == out("SELECT net_r FROM watch_signals WHERE status IS NOT NULL ORDER BY id")


def test_trial_results_cannot_be_rewritten(w, decided):
    trial(w, decided)
    walk_on(w, 5601, 400)
    for change in ("net_r = 5", "sl = sl + 1", "status = NULL"):
        with pytest.raises(sqlite3.IntegrityError):
            w.s.s.run(f"UPDATE watch_signals SET {change} WHERE status IS NOT NULL")


def test_trial_goes_on_when_the_checks_fail_and_takes_new_numbers(w, decided):
    v = trial(w, decided)
    before = w.s.watches()[0]
    r = {"status": "OK", "failed": ["MIN_EVENTS"], "test": {"expectancy_r": 0.1}, "live": {"entry": {"period": 5, "lower": 20, "upper": 80}, "exit": json.loads(w.s.s.one("SELECT exit FROM watches")["exit"])}}
    w.s.renew_watch(K, {before["timeframe"]: r})
    now = w.s.s.one("SELECT * FROM watches")
    assert json.loads(now["entry"])["period"] == 5 and now["note"] == "MIN_EVENTS" and not now["paused"] and not now["ended_at"]
    w.s.renew_watch(K, {})
    assert w.s.watches()[0]["paused"] == 1
    walk_on(w, 5601, 200)
    assert w.s.watches()[0]["signals"] == 0, "nothing without a setting to use"
    w.s.renew_watch(K, {before["timeframe"]: r | {"failed": []}})
    assert w.s.watches()[0]["paused"] == 0 and w.s.watches()[0]["note"] == ""
    # a newer study replaces the candidate, the trial stays
    w.s.act(v, "reject", "owner")
    assert w.s.watches()[0]["ended_at"] is None


def test_trial_start_and_stop(w, decided, web):
    v = trial(w, decided)
    with pytest.raises(Refused, match="already running"):
        w.s.act(v, "try", "owner")
    i = 5601
    while not w.s.s.one("SELECT 1 FROM watch_signals WHERE status IS NULL"):
        walk_on(w, i, 1)
        i += 1
    n = w.s.watches()[0]["signals"]
    assert web.post("/admin/winners", json={"version": v, "action": "stop_try"}).status_code == 200
    assert web.post("/admin/winners", json={"version": v, "action": "stop_try"}).status_code == 409
    walk_on(w, i, 80)
    t = w.s.watches()[0]
    assert t["ended_at"] and t["signals"] == n == t["finished"], "the open one is followed to its end, and no new ones come"
    w.s.act(v, "try", "owner")
    assert [bool(x["ended_at"]) for x in w.s.watches()] == [False, True]
    assert web.get("/admin/trials/999").status_code == 404


def test_a_database_from_before_trials_opens_and_keeps_its_data(w, decided):
    w.s.change_policy(decided, "owner")
    w.study()
    v = next(iter(w.winners()))
    for sql in ("DROP TABLE watch_signals", "DROP TABLE watches"):
        w.s.s.run(sql)
    again = Service(Store(str(w.s.s.dir), w.cfg["policy"]), w.cfg, fetch=w.fetch, now=lambda: w.now)
    again.act(v, "try", "owner")
    assert again.watches()[0]["version"] == v and again.s.policy()[0] == 2


# ---------- hours and automatic trials ----------
def test_a_model_that_passed_is_followed_by_itself(w, decided, web):
    w.s.change_policy(decided, "owner")
    w.s.change_schedule({"auto_trial": True}, "owner")
    w.study()
    t = w.s.watches()[0]
    assert not t["ended_at"] and w.winners()[t["version"]] == "CANDIDATE", "followed, not published"
    assert ask(web, "/v1/winners")["winner"] is None
    n = web.get("/admin/news").json()
    assert [x["kind"] for x in n["news"]] == ["trial_started"] and n["news"][0]["body"]["timeframe"] == t["timeframe"]
    w.study()
    assert len(w.s.watches()) == 1 and len(web.get("/admin/news").json()["news"]) == 1, "the next study goes on with the same trial"
    w.s.act(t["version"], "stop_try", "owner")
    w.study()
    assert [bool(x["ended_at"]) for x in w.s.watches()] == [True], "a trial the admin stopped stays stopped"
    assert web.get("/admin/news", params={"after": n["last"]}).json() == {"last": n["last"], "news": []}


def test_switching_automatic_trials_on_takes_the_waiting_model(w, decided):
    w.s.change_policy(decided, "owner")
    w.study()
    assert w.s.watches() == []
    w.s.change_schedule({"auto_trial": True}, "owner")
    assert len(w.s.watches()) == 1


def test_a_finished_trial_is_told_once(w, decided, web):
    trial(w, decided | {"gates": decided["gates"] | {"min_resolved_trades": 1}})
    walk_on(w, 5601, 120)
    t = w.s.watches()[0]
    assert t["finished"] >= 1
    told = web.get("/admin/news").json()["news"]
    assert [x["kind"] for x in told] == ["trial_ready"] and told[0]["body"]["finished"] >= 1


def test_chosen_hours(w, web):
    w.study()
    done = w.now
    is_due = lambda: w.s.is_due(w.job())
    w.s.change_schedule({"every_hours": 5}, "owner")
    assert web.get("/admin/overview").json()["schedule"]["every_hours"] == 5
    w.at(done + 4 * HOUR)
    w.refresh()
    assert not is_due()
    w.at(done + 5 * HOUR)
    assert is_due()
    w.s.s.run("UPDATE jobs SET last_cutoff = ?", w.now)
    assert not is_due(), "no new candle, nothing new to study"


def test_a_model_in_use_keeps_the_rhythm_it_was_tested_with(w, decided):
    trial(w, decided)
    k = min(json.loads(w.job()["due"]).values())
    assert k > 1
    w.s.change_schedule({"every_hours": 1, "from_min": 0, "to_min": 1}, "owner")
    assert w.s.own_rhythm(w.job()) and w.s.next_study(w.job()) == w.job()["next_due"]
    w.at(w.now + 2 * HOUR)
    w.refresh()
    assert not w.s.is_due(w.job())


def test_only_between_two_hours(w):
    f, at = Service.wait_ms, lambda h: 40 * DAY + int(h * HOUR)
    day, night = {"from_min": 480, "to_min": 1020}, {"from_min": 1320, "to_min": 360}
    assert [f(day, at(h)) for h in (8, 16.9, 17, 7)] == [0, 0, 15 * HOUR, HOUR]
    assert [f(night, at(h)) for h in (22, 3, 6, 21)] == [0, 0, 16 * HOUR, HOUR]
    w.refresh()
    m = w.now // MIN_MS % 1440
    w.s.change_schedule({"from_min": (m + 60) % 1440, "to_min": (m + 120) % 1440}, "owner")
    assert w.s.due_job() is None, "even a first study waits"
    w.s.request(*K)
    assert w.s.due_job()["indicator"] == "RSI", "Study now doesn't wait"


@pytest.mark.parametrize("bad", [{"every_hours": 0}, {"every_hours": 2.5}, {"every_hours": True}, {"from_min": 60}, {"from_min": 60, "to_min": 60}, {"to_min": 1440, "from_min": 1}, {"auto_trial": 1}, {"x": 1}])
def test_a_bad_schedule_is_refused(w, web, bad):
    before = w.s.schedule()
    assert web.post("/admin/schedule", json={"change": bad}).status_code == 409
    assert w.s.schedule() == before


def test_a_new_schedule_studies_nothing_again(w, decided):
    v = w.published(decided)
    before = w.s.s.all("SELECT * FROM jobs"), w.s.s.policy()
    w.s.change_schedule({"every_hours": 12, "auto_trial": True}, "owner")
    assert (w.s.s.all("SELECT * FROM jobs"), w.s.s.policy()) == before and w.winners()[v] == "APPROVED"
