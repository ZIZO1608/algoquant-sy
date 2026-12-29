"""The worker: keeps prices current, issues and follows the signals of published winners, and studies what is due.

Nothing here opens a trade. A signal is a reference: "the published model would have entered at this price".
"""

import json
import math
import os
import sys
import time
import traceback
from datetime import datetime, timezone

import httpx
import numpy as np

from .bars import DAY, HOUR, Path, _shifts, broker_day, build, clean
from .config import MIN_MS, SCHEDULE, TF_MIN, clean_policy, clean_schedule, undecided
from .exits import Exit
from .indicators import REGISTRY
from .kernels import CENSORED, REASONS, excursion, fill_price, levels, net_r, walk
from .store import Store, iso, path_with_open, split_forming
from .study import Market, study

ATTEMPTS = 3
OVERLAP = 3 * DAY  # asked for again each time, to notice candles the broker corrected
LATE = 10 * MIN_MS
PAUSE = 20  # seconds between two looks at the prices
CRYPTO = ("BTCUSD", "ETHUSD")
PUBLIC_METRICS = ("n", "expectancy_r", "profit_factor", "win_rate", "max_drawdown_pct", "first_barrier", "avg_minutes")
STATUS = {"TP_FIRST": "TARGET_REACHED", "SL_FIRST": "STOP_REACHED", "TIME_FIRST": "EXPIRED"}


def ms() -> int:
    return int(time.time() * 1000)


def since(t: str) -> int:
    return int(datetime.fromisoformat(t).timestamp() * 1000)


def key_of(row) -> tuple:
    return row["mode"], row["symbol"], row["indicator"]


class Refused(Exception):
    """An action the rules don't allow; the message is shown to the admin."""


class Service:
    def __init__(self, store: Store, cfg: dict, fetch=None, now=ms):
        self.s, self.cfg, self.now = store, cfg, now
        self.provider = os.environ.get("AQRE_PROVIDER", "orbex")
        self.fetch = fetch or self._from_site
        self.looked = -math.inf

    # ---------- prices ----------
    def _from_site(self, symbol, base, since):
        url = os.environ["AQRE_SITE_URL"].rstrip("/")
        r = httpx.get(f"{url}/api/engine/bars/{symbol}", params={"base": base, "from": since, "provider": self.provider},
                      headers={"X-AQRE-Key": os.environ["AQRE_KEY"]}, timeout=60)
        r.raise_for_status()
        return r.json()["rows"]

    def refresh(self, symbol, base):
        rows = self.s.rows(self.provider, symbol, base)
        since = int(rows[-1, 0]) - OVERLAP if len(rows) else 0
        note = ""
        try:
            got = [[*r[:5], r[5] if len(r) > 5 else math.nan] for r in self.fetch(symbol, base, since)]
            if fixed := self.s.add_rows(self.provider, symbol, base, got):
                self.s.audit("engine", "prices_corrected", {"symbol": symbol, "base": base, "candles": fixed})
        except Exception as e:  # the last good prices stay; the page shows them as old
            note = f"{type(e).__name__}: {str(e)[:150]}"
        rows = self.s.rows(self.provider, symbol, base)
        last = int(rows[-1, 0]) if len(rows) else 0
        self.s.run("INSERT OR REPLACE INTO prices VALUES (?, ?, ?, ?, ?, ?, ?)", symbol, base, self.provider, last, int(self.is_stale(symbol, base, last)), note, iso(self.now()))

    def is_stale(self, symbol, base, last) -> bool:
        """No new candle for a while, although the market is open. Holidays look the same, and pausing then is right too."""
        now = self.now()
        step = TF_MIN[base] * MIN_MS
        if now - last < step + max(30 * MIN_MS, step):
            return False
        at = np.array([now - step - 30 * MIN_MS, now], dtype=np.int64)
        local = at + _shifts(at)
        open_ = ((local // DAY + 3) % 7 < 5) & ((local // HOUR) % 24 != 0)
        return bool(symbol in CRYPTO or open_.all())

    def path(self, symbol, mode, live=False):
        """(prices for a study, quality). `live` adds the opening price of the candle that just started."""
        base = self.cfg["modes"][mode]["base"]
        spec = self.cfg["symbols"][symbol]
        step = TF_MIN[base] * MIN_MS
        rows, ticks = self.s.rows(self.provider, symbol, base), self.s.rows(self.provider, symbol, "quotes")
        # imported ticks are better for a study, but only while they are recent; a signal always needs the newest prices
        if len(ticks) and (not len(rows) or ticks[-1, 0] >= rows[-1, 0] - (0 if live else 2 * DAY)):
            rows, step = ticks, 0
        rows, forming = split_forming(rows, step, self.now())
        if len(rows):
            rows = rows[rows[:, 0] >= rows[-1, 0] - self.cfg["history_days"][base] * DAY]
        sp = np.where(np.isfinite(rows[:, 5]), rows[:, 5], rows[:, 1] * spec["spread"])
        p, q = clean(rows[:, :5], sp, step, self.provider)
        return (path_with_open(p, forming) if live else p), q

    # ---------- studies ----------
    def ensure_jobs(self):
        e = self.cfg["enabled"]
        for mode in self.cfg["modes"]:
            for symbol in e["symbols"]:
                for ind in e["indicators"]:
                    if REGISTRY[ind].signal:
                        self.s.run("INSERT OR IGNORE INTO jobs (mode, symbol, indicator) VALUES (?, ?, ?)", mode, symbol, ind)

    def recover(self):
        """A study that was running when the worker stopped starts again from the beginning. Half a study is never kept."""
        self.s.run("UPDATE runs SET status = 'FAILED', finished_at = ? WHERE status = 'RUNNING'", iso())
        self.s.run("UPDATE jobs SET state = CASE WHEN attempts >= ? THEN 'failed' ELSE 'queued' END, error = 'the worker stopped during the study' WHERE state = 'running'", ATTEMPTS)

    def is_enabled(self, j):
        e = self.cfg["enabled"]
        return j["symbol"] in e["symbols"] and j["indicator"] in e["indicators"]

    def due_job(self):
        jobs = [j for j in self.s.all("SELECT * FROM jobs WHERE state IN ('queued', 'idle') ORDER BY forced DESC, last_cutoff IS NOT NULL, last_cutoff") if self.is_enabled(j)]
        ready = {(r["symbol"], r["base"]) for r in self.s.all("SELECT symbol, base FROM prices WHERE last > 0")}
        schedule = self.schedule()
        for j in jobs:
            if not j["forced"] and not self.own_rhythm(j) and self.wait_ms(schedule, self.now()):
                continue
            if (j["symbol"], self.cfg["modes"][j["mode"]]["base"]) not in ready:
                continue  # no prices yet: that is waiting, not a failed study
            if j["state"] == "queued" or self.is_due(j, schedule):
                return j
        return None

    # ---------- when ----------
    def schedule(self) -> dict:
        return SCHEDULE | self.s.setting("schedule")

    def own_rhythm(self, j) -> bool:
        """A published model or a private trial renews itself in the rhythm it was tested with, whatever hours the admin chose."""
        w = "WHERE mode = ? AND symbol = ? AND indicator = ? AND"
        return bool(self.s.one(f"SELECT 1 FROM winners {w} status = 'APPROVED' UNION SELECT 1 FROM watches {w} ended_at IS NULL", *key_of(j), *key_of(j)))

    @staticmethod
    def wait_ms(schedule, t) -> int:
        """How long after `t` the chosen hours begin; 0 = now. They may pass midnight."""
        a, b = schedule["from_min"], schedule["to_min"]
        if a is None:
            return 0
        day = DAY // MIN_MS
        into = (t / MIN_MS - a) % day
        return 0 if into < (b - a) % day else int((day - into) * MIN_MS)

    def next_study(self, j) -> int | None:
        """About when this is studied again, for the admin. Closed markets make it later."""
        if j["state"] != "idle" or not j["last_success"]:
            return None
        s = self.schedule()
        if self.own_rhythm(j):
            return j["next_due"]
        t = since(j["last_success"]) + s["every_hours"] * HOUR if s["every_hours"] else j["next_due"]
        return t and max(t, self.now()) + self.wait_ms(s, max(t, self.now()))

    def is_due(self, j, schedule=None) -> bool:
        """K real candle closes since the last study, on any timeframe. A closed market makes no candles, so it counts none.
        With hours chosen by the admin: that long after the last study, if there is a new candle at all."""
        due = json.loads(j["due"])
        if not due:
            return False
        hours = (schedule or self.schedule())["every_hours"]
        if hours and not self.own_rhythm(j):
            if self.now() < since(j["last_success"]) + hours * HOUR:
                return False
            due = {self.cfg["modes"][j["mode"]]["base"]: 1}
        p, _ = self.path(j["symbol"], j["mode"])
        return any(int((build(p, tf).close_t > j["last_cutoff"]).sum()) >= k for tf, k in due.items())

    def request(self, mode, symbol, indicator, actor="admin"):
        if (mode, symbol, indicator) not in [key_of(j) for j in self.s.all("SELECT * FROM jobs") if self.is_enabled(j)]:
            raise Refused("This combination is not switched on in the engine's configuration.")
        n = self.s.run("UPDATE jobs SET state = 'queued', forced = 1, attempts = 0, error = '' WHERE mode = ? AND symbol = ? AND indicator = ? AND state <> 'running'", mode, symbol, indicator).rowcount
        if not n:
            raise Refused("This study is already running.")
        self.s.audit(actor, "study_requested", f"{mode}/{symbol}/{indicator}")

    def run_job(self, j) -> dict | None:
        k = key_of(j)
        where = "WHERE mode = ? AND symbol = ? AND indicator = ?"
        if not self.s.run(f"UPDATE jobs SET state = 'running', attempts = attempts + 1, progress = '' {where} AND state IN ('queued', 'idle')", *k).rowcount:
            return None  # someone else took it
        version, policy = self.s.policy()
        run = self.s.run("INSERT INTO runs (mode, symbol, indicator, status, policy_version, started_at) VALUES (?, ?, ?, 'RUNNING', ?, ?)", *k, version, iso(self.now())).lastrowid
        try:
            path, quality = self.path(k[1], k[0])

            def progress(a, b):
                self.s.run(f"UPDATE jobs SET progress = ? {where}", f"{a}/{b}", *k)
                self.keep_up()

            res = study(path, quality, k[1], k[0], k[2], self.cfg, policy, progress)
            self.finish(k, run, version, policy, res)
        except Exception as e:
            traceback.print_exc()
            error = f"{type(e).__name__}: {str(e)[:300]}"
            self.s.run("UPDATE runs SET status = 'FAILED', finished_at = ?, body = ? WHERE id = ?", iso(), json.dumps({"error": error}), run)
            self.s.run(f"UPDATE jobs SET state = CASE WHEN attempts >= ? THEN 'failed' ELSE 'queued' END, error = ? {where}", ATTEMPTS, error, *k)
            return None
        # the exact prices behind anything that was or may be published: `python -m aqre reproduce RUN`
        if self.s.one("SELECT 1 FROM winners WHERE run_id = ?", run):
            self.s.save_snapshot(run, path)
        self.s.prune_snapshots()
        return {"run": run, **res}

    def finish(self, k, run, version, policy, res):
        """Store a study and act on it, all or nothing."""
        tfs = res.pop("timeframes")
        due = {}
        for r in tfs:
            if r["status"] in ("OK", "NO_POLICY"):
                v = self.cfg["validation"]["intervals_bars"]
                due[r["timeframe"]] = r.get("interval_bars") or max(v.get(r["timeframe"], v["default"]))
        due = due or {self.cfg["modes"][k[0]]["base"]: 48}  # nothing could be studied: look again when there is more data
        with self.s:
            self.s.run("UPDATE runs SET status = ?, provider = ?, snapshot = ?, cutoff = ?, code = ?, config = ?, body = ?, finished_at = ? WHERE id = ?",
                       res["status"], res["provider"], res["snapshot"], res["cutoff"], res["code"], res["config"], json.dumps(res), iso(), run)
            for r in tfs:
                self.s.run("INSERT INTO trials VALUES (?, ?, ?, ?, ?, ?, ?)", run, r["timeframe"], r["status"], r.get("score"), int(r["status"] == "OK" and not r["failed"]),
                           json.dumps(r.get("failed") or ([r["reason"]] if r.get("reason") else [])), json.dumps(r))
            self.s.run("UPDATE jobs SET state = 'idle', forced = 0, attempts = 0, error = '', last_cutoff = ?, last_success = ?, due = ?, next_due = ? WHERE mode = ? AND symbol = ? AND indicator = ?",
                       res["cutoff"], iso(self.now()), json.dumps(due), min((res["cutoff"] + n * TF_MIN[tf] * MIN_MS for tf, n in due.items()), default=None), *k)
            if res["status"] != "INCOMPLETE":
                by_tf = {r["timeframe"]: r for r in tfs}
                self.decide(k, run, version, policy, res, by_tf)
                self.renew_watch(k, by_tf)
                self.auto_trials(k)

    # ---------- champion and challenger ----------
    def decide(self, k, run, version, policy, res, by_tf):
        """What a finished study does to the published winner. An approval covers the timeframe and the way it renews
        itself, because that is what was validated: new numbers for the same timeframe go live by themselves while they
        pass every check. Another timeframe is a candidate, and waits for an approval unless publish_mode is auto."""
        now = self.active(k)
        if now:
            mine = by_tf.get(now["timeframe"])
            ok = mine and mine["status"] == "OK" and not mine["failed"] and (mine["test"].get("expectancy_r") or 0) > 0
            if not ok:
                why = ", ".join((mine or {}).get("failed") or [(mine or {}).get("reason") or "FINAL_TEST_NOT_POSITIVE"])
                self.set_status(now, "SUSPENDED", "engine", f"study {run}: {why}")
                now = None
            else:
                same = (json.loads(now["entry"]), json.loads(now["exit"])) == (mine["live"]["entry"], mine["live"]["exit"])
                if self.blocked(now):
                    self.set_status(now, "SUSPENDED", "engine", self.blocked(now))
                    now = None
                elif not same or mine["window_days"] != now["window_days"] or mine["interval_bars"] != now["interval_bars"]:
                    self.publish(self.save(k, run, version, res, mine, "CANDIDATE"), "engine", "renewed by the approved schedule")
                    now = self.active(k)
        self.s.run("UPDATE winners SET status = 'REJECTED', reason = 'replaced by a newer study' WHERE mode = ? AND symbol = ? AND indicator = ? AND status = 'CANDIDATE'", *k)
        if res["status"] != "CANDIDATE":
            return
        top = by_tf[res["winner"]]
        if now and (now["timeframe"] == top["timeframe"] or top["score"] < by_tf[now["timeframe"]]["score"] + policy["switch_margin"]):
            return
        w = self.save(k, run, version, res, top, "CANDIDATE")
        if policy["publish_mode"] == "auto" and not self.blocked(w):
            self.publish(w, "engine", "passed every check (automatic)")

    def save(self, k, run, version, res, r, status) -> dict:
        self.s.run("UPDATE winners SET status = 'REJECTED', reason = 'replaced by a newer study' WHERE mode = ? AND symbol = ? AND indicator = ? AND status = 'CANDIDATE'", *k)
        n = self.s.one("SELECT count(*) AS n FROM winners WHERE mode = ? AND symbol = ? AND indicator = ?", *k)["n"] + 1
        name = f"{k[2]}-{k[1]}-{k[0][0]}-{n:04d}".lower()
        metrics = {p: r[p] for p in ("validation", "test", "predictive", "events", "folds", "cost_stress", "neighbours")}
        i = self.s.run("""INSERT INTO winners (version, mode, symbol, indicator, run_id, provider, timeframe, entry, exit, window_days, interval_bars, score, metrics, policy_version, status, created_at)
                          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""", name, *k, run, res["provider"], r["timeframe"], json.dumps(r["live"]["entry"]), json.dumps(r["live"]["exit"]),
                       r["window_days"], r["interval_bars"], r["score"], json.dumps(metrics), version, status, iso(self.now())).lastrowid
        return self.s.one("SELECT * FROM winners WHERE id = ?", i)

    def active(self, k):
        return self.s.one("SELECT * FROM winners WHERE mode = ? AND symbol = ? AND indicator = ? AND status = 'APPROVED'", *k)

    def set_status(self, w, status, actor, reason):
        self.s.run("UPDATE winners SET status = ?, reason = ? WHERE id = ?", status, reason, w["id"])
        self.s.audit(actor, status.lower(), {"version": w["version"], "reason": reason})

    def blocked(self, w) -> str:
        version, policy = self.s.policy()
        if w["provider"] not in self.cfg["publishable_providers"]:
            return f"Prices from {w['provider']} may not be published."
        if open_ := undecided(policy, w["mode"]):
            return f"Still to be decided by the owner: {', '.join(open_)}."
        return ""

    def publish(self, w, actor, reason=""):
        """Swap in one step: the old winner steps down and the new one starts, or nothing changes."""
        if why := self.blocked(w):
            raise Refused(why)
        if old := self.active(key_of(w)):
            self.set_status(old, "SUPERSEDED", actor, f"replaced by {w['version']}")
        self.s.run("UPDATE winners SET status = 'APPROVED', approver = ?, reason = ?, effective_at = ? WHERE id = ?", actor, reason, iso(self.now()), w["id"])
        self.s.audit(actor, "published", {"version": w["version"], "reason": reason})

    def act(self, version, action, actor):
        """publish / reject / privately try a candidate, stop a trial, suspend the winner, or go back to an earlier one."""
        with self.s:
            if action == "stop_try":
                if not self.s.run("UPDATE watches SET ended_at = ? WHERE version = ? AND ended_at IS NULL", iso(self.now()), version).rowcount:
                    raise Refused("This trial has already ended. Reload the page.")
                return self.s.audit(actor, "trial_stopped", {"version": version})
            w = self.s.one("SELECT * FROM winners WHERE version = ?", version)
            allowed = {"publish": ["CANDIDATE"], "reject": ["CANDIDATE"], "try": ["CANDIDATE"], "suspend": ["APPROVED"], "rollback": ["SUPERSEDED"]}
            if not w or w["status"] not in allowed.get(action, []):
                raise Refused("This version can't be changed that way any more. Reload the page.")
            if action == "try":
                self.start_watch(w, actor)
            elif action == "publish":
                if w["policy_version"] != self.s.policy()[0]:
                    raise Refused("The owner's decisions changed after this study. Study it again first.")
                self.publish(w, actor, "approved")
            elif action == "rollback":
                self.publish(w, actor, "went back to an earlier version")
            else:
                self.set_status(w, "REJECTED" if action == "reject" else "SUSPENDED", actor, "by the admin")

    def change_policy(self, change, actor):
        with self.s:
            version, old = self.s.policy()
            new = clean_policy(old, change)
            if new == old:
                return version
            self.s.run("INSERT INTO policies VALUES (?, ?, ?, ?)", version + 1, json.dumps(new), actor, iso(self.now()))
            self.s.audit(actor, "policy", {"version": version + 1, "before": old, "after": new})
            # the old candidates were judged by the old rules
            self.s.run("UPDATE jobs SET state = 'queued', attempts = 0 WHERE state IN ('idle', 'failed')")
            return version + 1

    # ---------- private trials ----------
    def start_watch(self, w, actor):
        """Follow a candidate on prices that don't exist yet, for the admin only."""
        k = key_of(w)
        if self.s.one("SELECT 1 FROM watches WHERE mode = ? AND symbol = ? AND indicator = ? AND ended_at IS NULL", *k):
            raise Refused("A private trial of this indicator is already running. Stop it first.")
        now = iso(self.now())
        self.s.run("INSERT INTO watches (version, mode, symbol, indicator, provider, timeframe, entry, exit, expected_r, actor, started_at, effective_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                   w["version"], *k, w["provider"], w["timeframe"], w["entry"], w["exit"], json.loads(w["metrics"])["validation"].get("expectancy_r"), actor, now, now)
        self.s.audit(actor, "trial_started", {"version": w["version"]})

    def change_schedule(self, change, actor):
        with self.s:
            old = self.schedule()
            new = clean_schedule(old, change)
            if new != old:
                self.s.run("INSERT OR REPLACE INTO settings VALUES ('schedule', ?)", json.dumps(new))
                self.s.audit(actor, "schedule", {"before": old, "after": new})
                self.auto_trials()
        return new

    def auto_trials(self, k=None):
        """A model that passed is followed privately without waiting for the admin. One the admin stopped isn't started again."""
        if not self.schedule()["auto_trial"]:
            return
        for w in self.s.all("""SELECT * FROM winners w WHERE status = 'CANDIDATE' AND NOT EXISTS (SELECT 1 FROM watches x WHERE x.mode = w.mode AND x.symbol = w.symbol
                               AND x.indicator = w.indicator AND (x.ended_at IS NULL OR x.timeframe = w.timeframe))"""):
            if self.is_enabled(w) and (k is None or key_of(w) == k):
                self.start_watch(w, "engine")
                self.s.tell(f"started {w['version']}", "trial_started", {x: w[x] for x in ("version", "mode", "symbol", "indicator", "timeframe")})

    def ready_trials(self):
        """Tells the admin once when a trial has as many finished trades as the owner asks for."""
        goal = self.s.policy()[1]["gates"]["min_resolved_trades"]
        for w in self.s.all("""SELECT w.*, count(r.id) AS finished, avg(r.net_r) AS average_r FROM watches w JOIN watch_signals r ON r.watch_id = w.id AND r.status IS NOT NULL
                               WHERE w.ended_at IS NULL GROUP BY w.id""") if goal else []:
            if w["finished"] >= goal:
                self.s.tell(f"ready {w['id']}", "trial_ready", {x: w[x] for x in ("version", "mode", "symbol", "indicator", "timeframe", "finished", "average_r", "expected_r")})

    def renew_watch(self, k, by_tf):
        """A trial follows the timeframe with the numbers of each new study, as a published model would. It goes on when the
        timeframe stops passing the checks: ending it there would leave out the bad stretches. `note` says what failed."""
        w = self.s.one("SELECT * FROM watches WHERE mode = ? AND symbol = ? AND indicator = ? AND ended_at IS NULL", *k)
        if not w:
            return
        r = by_tf.get(w["timeframe"])
        if not r or r["status"] != "OK" or not r["live"]:
            self.s.run("UPDATE watches SET paused = 1, note = ? WHERE id = ?", (r or {}).get("reason") or "NO_CURRENT_SETTING", w["id"])
            return
        failed = r["failed"] or ([] if (r["test"].get("expectancy_r") or 0) > 0 else ["FINAL_TEST_NOT_POSITIVE"])
        same = not w["paused"] and (json.loads(w["entry"]), json.loads(w["exit"])) == (r["live"]["entry"], r["live"]["exit"])
        self.s.run("UPDATE watches SET entry = ?, exit = ?, paused = 0, note = ?, effective_at = ? WHERE id = ?",
                   json.dumps(r["live"]["entry"]), json.dumps(r["live"]["exit"]), ",".join(failed), w["effective_at"] if same else iso(self.now()), w["id"])

    def watches(self, one=None):
        """Trials with their results so far, the running ones first."""
        out = []
        for w in self.s.all("SELECT * FROM watches WHERE ? IS NULL OR id = ? ORDER BY ended_at IS NOT NULL, id DESC LIMIT 100", one, one):
            rows = self.s.all("SELECT * FROM watch_signals WHERE watch_id = ? ORDER BY id DESC", w["id"])
            net = [r["net_r"] for r in rows if r["status"]]
            out.append({x: w[x] for x in ("id", "version", "mode", "symbol", "indicator", "timeframe", "expected_r", "paused", "note", "started_at", "ended_at")} | {
                "signals": len(rows), "finished": len(net), "total_r": round(sum(net), 3), "average_r": round(sum(net) / len(net), 4) if net else None,
                "won": sum(x > 0 for x in net)} | ({"rows": rows} if one is not None else {}))
        return out

    # ---------- signals ----------
    def signals(self):
        for w in self.s.all("SELECT * FROM winners WHERE status = 'APPROVED'"):
            if self.is_fresh(w):
                self.follow(w["symbol"], w["mode"])
                self.issue(w)
        for r in self.s.all("SELECT DISTINCT symbol, mode FROM signals s LEFT JOIN outcomes o ON o.signal_id = s.id WHERE o.signal_id IS NULL"):
            self.follow(r["symbol"], r["mode"])
        # an ended trial still gets the result of its last open signal
        for w in self.s.all("SELECT * FROM watches w WHERE ended_at IS NULL OR EXISTS (SELECT 1 FROM watch_signals WHERE watch_id = w.id AND status IS NULL)"):
            self.follow_watch(w)
            if not w["ended_at"] and not w["paused"] and self.is_fresh(w):
                self.issue_watch(w)
        self.ready_trials()

    def is_fresh(self, w):
        state = self.s.one("SELECT * FROM prices WHERE symbol = ? AND base = ?", w["symbol"], self.cfg["modes"][w["mode"]]["base"])
        return bool(w["provider"] == self.provider and state and not state["stale"])

    def plan(self, w):
        """The signal on the candle that just closed, or None: (side, candle close, entry time, entry, stop, target, expiry)."""
        p, q = self.path(w["symbol"], w["mode"], live=True)
        if q.status != "OK":
            return None
        ind, x = REGISTRY[w["indicator"]], Exit.of(json.loads(w["exit"]))
        bars = build(p.until(self.now()), w["timeframe"])  # the candle still forming gives an entry price, never a signal
        if not len(bars):
            return None
        i = len(bars) - 1
        close = int(bars.close_t[i])
        if close < int(datetime.fromisoformat(w["effective_at"]).timestamp() * 1000):
            return None
        params = tuple(json.loads(w["entry"])[n] for n in ind.params)
        side = int(ind.signal(bars, params, ind.lines(bars, params, {}))[i])
        if not side:
            return None
        m = Market(p, bars, self.cfg["symbols"][w["symbol"]], self.cfg["execution"], [x.horizon_min])
        row = int(m.entry_k[i])
        if row < 0:
            return None  # no price after the candle yet: asked again at the next round
        entry_t = int(p.t[row])
        # after a break in the feed the price of that moment is gone: such a signal is not published late
        if self.now() - entry_t > LATE:
            return None
        ds, dp = (float(d[i]) for d in m.dist.of(x, 0 if side == 1 else 1))
        tick, min_stop, slip, *_ = m.money
        entry = float(fill_price(p.o, p.spread, side, row, slip))
        sl, tp = levels(entry, side, ds, dp, tick, min_stop * p.spread[row])
        if math.isnan(sl):
            return None
        return "BUY" if side == 1 else "SELL", close, entry_t, entry, round(sl, 8), round(tp, 8), entry_t + x.horizon_min * MIN_MS

    def issue(self, w):
        k = key_of(w)
        if self.s.one("SELECT 1 FROM signals s LEFT JOIN outcomes o ON o.signal_id = s.id WHERE o.signal_id IS NULL AND s.mode = ? AND s.symbol = ? AND s.indicator = ?", *k):
            return  # one open plan at a time, as it was tested
        if plan := self.plan(w):
            self.s.run("""INSERT OR IGNORE INTO signals (version, mode, symbol, indicator, timeframe, side, bar_close, entry_time, entry_ref, sl, tp, expiry, provider, created_at)
                          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""", w["version"], *k, w["timeframe"], *plan, w["provider"], iso(self.now()))

    def issue_watch(self, w):
        if self.s.one("SELECT 1 FROM watch_signals WHERE watch_id = ? AND status IS NULL", w["id"]):
            return
        if plan := self.plan(w):
            self.s.run("INSERT OR IGNORE INTO watch_signals (watch_id, side, bar_close, entry_time, entry_ref, sl, tp, expiry, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", w["id"], *plan, iso(self.now()))

    def ended(self, p, symbol, r):
        """How an open plan ended, by the same rule as the study, or None: status, time, price, gross, net, MFE, MAE, unclear."""
        side = 1 if r["side"] == "BUY" else -1
        k0 = int(np.searchsorted(p.t, r["entry_time"]))
        if k0 >= len(p):
            return None
        reason, k, px, both = walk(p.t, p.o, p.h, p.l, p.spread, side, k0, r["sl"], r["tp"], r["expiry"])
        if reason == CENSORED:
            return None
        spec, slip = self.cfg["symbols"][symbol], self.cfg["execution"]["slippage_of_spread"]
        risk = abs(r["entry_ref"] - r["sl"])
        nights = int(np.diff(broker_day(p.t[[k0, k]]))[0])
        gross, net = net_r(r["entry_ref"], px, reason, side, risk, p.spread[k], slip, spec["commission"], spec["swap_per_day"], nights)
        mfe, mae = excursion(p.h, p.l, p.spread, side, r["entry_ref"], k0, k)
        return STATUS[REASONS[reason]], int(p.t[k]), float(px), float(gross), float(net), float(mfe / risk), float(mae / risk), int(both)

    def closed_path(self, symbol, mode):
        return self.path(symbol, mode, live=True)[0].until(self.now())  # without the candle that is still forming

    def follow(self, symbol, mode):
        """How open plans ended. The levels are the ones issued, whoever wins now."""
        rows = self.s.all("""SELECT s.* FROM signals s LEFT JOIN outcomes o ON o.signal_id = s.id WHERE o.signal_id IS NULL AND s.symbol = ? AND s.mode = ? AND s.provider = ?""", symbol, mode, self.provider)
        p = self.closed_path(symbol, mode) if rows else None
        for r in rows:
            if e := self.ended(p, symbol, r):
                self.s.run("INSERT OR IGNORE INTO outcomes VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", r["id"], *e, iso(self.now()))

    def follow_watch(self, w):
        rows = self.s.all("SELECT * FROM watch_signals WHERE watch_id = ? AND status IS NULL", w["id"]) if w["provider"] == self.provider else []
        p = self.closed_path(w["symbol"], w["mode"]) if rows else None
        for r in rows:
            if e := self.ended(p, w["symbol"], r):
                self.s.run("UPDATE watch_signals SET status = ?, exit_time = ?, exit_ref = ?, gross_r = ?, net_r = ?, mfe_r = ?, mae_r = ?, unclear = ? WHERE id = ?", *e, r["id"])

    # ---------- the loop ----------
    def keep_up(self):
        """Prices and signals. Also called between the timeframes of a study, so a long study doesn't hold up a signal."""
        if time.monotonic() - self.looked < PAUSE * 0.9:
            return
        try:
            for symbol in self.cfg["enabled"]["symbols"]:
                for base in sorted({m["base"] for m in self.cfg["modes"].values()}):
                    self.refresh(symbol, base)
            self.signals()
        except Exception:
            traceback.print_exc()
        self.looked = time.monotonic()

    def round(self):
        self.ensure_jobs()
        self.keep_up()
        if j := self.due_job():
            return self.run_job(j)

    def forever(self):
        self.recover()
        print(f"[aqre] worker started, prices from {self.provider}", flush=True)
        while True:
            try:
                r = self.round()
                if r:
                    print(f"[aqre] study {r['run']} {r['mode']}/{r['symbol']}/{r['indicator']}: {r['status']} {r.get('winner') or ''}", flush=True)
            except Exception:
                traceback.print_exc()
            sys.stdout.flush()
            time.sleep(PAUSE)
