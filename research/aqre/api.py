"""The engine's HTTP API. Only the website's server calls it, with the shared key; visitors and admins go through the
website, which checks who they are (server/research.mjs)."""

import hmac
import json
import os

import numpy as np
from fastapi import Depends, FastAPI, Header, HTTPException, Query
from pydantic import BaseModel

from . import __version__
from .bars import build
from .config import load, undecided
from .indicators import REGISTRY
from .service import PUBLIC_METRICS, Refused, Service, ms
from .store import Store, iso


class Key(BaseModel):
    mode: str
    symbol: str
    indicator: str
    actor: str = "admin"


class Action(BaseModel):
    version: str
    action: str
    actor: str = "admin"


class Change(BaseModel):
    change: dict
    actor: str = "admin"


def create(service: Service | None = None, key: str | None = None) -> FastAPI:
    cfg = service.cfg if service else load()
    key = key if key is not None else os.environ.get("AQRE_KEY", "")
    if len(key) < 24:
        raise SystemExit("AQRE_KEY must be at least 24 random characters")

    def svc():
        # one connection per request: requests run on several threads
        return Service(Store(service.s.dir if service else None, cfg["policy"]), cfg, fetch=lambda *_: [], now=service.now if service else ms)

    def guard(x_aqre_key: str = Header("")):
        if not hmac.compare_digest(x_aqre_key.encode(), key.encode()):
            raise HTTPException(401, "key")

    app = FastAPI(title="AlgoQuant Research Engine", version=__version__)
    at = [Depends(guard)]

    def known(mode, symbol, indicator):
        if mode not in cfg["modes"] or symbol not in cfg["symbols"] or indicator not in REGISTRY:
            raise HTTPException(400, "unknown mode, symbol or indicator")

    def state(v, mode, symbol):
        r = v.s.one("SELECT * FROM prices WHERE symbol = ? AND base = ?", symbol, cfg["modes"][mode]["base"])
        return {"data_as_of": iso(r["last"]) if r and r["last"] else None, "stale": bool(r["stale"]) if r else True}

    def signal_json(r, stale=False):
        if not r:
            return None
        done = r.get("status")
        return {"event_id": f"evt-{r['id']:06d}", "status": done or ("STALE" if stale else "ACTIVE"), "winner_version": r["version"], "side": r["side"], "timeframe": r["timeframe"],
                "signal_time": iso(r["bar_close"]), "entry_quote_time": iso(r["entry_time"]), "entry_ref": r["entry_ref"], "price_basis": "reference_ask" if r["side"] == "BUY" else "reference_bid",
                "stop_loss": r["sl"], "take_profit": r["tp"], "risk_distance": round(abs(r["entry_ref"] - r["sl"]), 8), "reward_distance": round(abs(r["tp"] - r["entry_ref"]), 8),
                "expiry_at": iso(r["expiry"]), "reference_only": True,
                "outcome": {"exit_time": iso(r["exit_time"]), "exit_ref": r["exit_ref"], "net_r": round(r["net_r"], 3)} if done else None}

    JOINED = "SELECT s.*, o.status, o.exit_time, o.exit_ref, o.net_r FROM signals s LEFT JOIN outcomes o ON o.signal_id = s.id"

    def winner_json(v, w, mode, symbol, indicator):
        job = v.s.one("SELECT * FROM jobs WHERE mode = ? AND symbol = ? AND indicator = ?", mode, symbol, indicator)
        head = {"mode": mode, "symbol": symbol, "indicator": indicator, **state(v, mode, symbol), "last_study": job and job["last_success"], "next_due_estimate": iso(job["next_due"]) if job and job["next_due"] else None}
        if not w:
            return head | {"status": "STUDYING" if job and not job["last_success"] else "NO_ELIGIBLE", "winner": None}
        m, policy = json.loads(w["metrics"])["validation"], v.s.policy()[1]
        body = {"winner_version": w["version"], "timeframe": w["timeframe"], "interval_bars": w["interval_bars"], "lookback_days": w["window_days"], "score": w["score"], "effective_at": w["effective_at"],
                "horizon_minutes": json.loads(w["exit"])["horizon_minutes"], "validation": {"sample_type": "out_of_sample"} | {k: m.get(k) for k in PUBLIC_METRICS}}
        if policy["show_params_to_clients"]:
            body |= {"entry_params": json.loads(w["entry"]), "exit_policy": json.loads(w["exit"])}
        return head | {"status": "STALE" if head["stale"] else "APPROVED", "winner": body}

    @app.get("/health")
    def health():
        return {"ok": True, "version": __version__}

    # ---------- for the website's visitors ----------
    @app.get("/v1/symbols", dependencies=at)
    def symbols(mode: str = "scalp"):
        if mode not in cfg["modes"]:
            raise HTTPException(400, "unknown mode")
        v = svc()
        return {"mode": mode, "symbols": [{"id": s, **state(v, mode, s)} for s in cfg["enabled"]["symbols"]]}

    @app.get("/v1/indicators", dependencies=at)
    def indicators(mode: str, symbol: str):
        known(mode, symbol, "RSI")
        v = svc()
        won = {r["indicator"] for r in v.s.all("SELECT indicator FROM winners WHERE mode = ? AND symbol = ? AND status = 'APPROVED'", mode, symbol)}
        return {"mode": mode, "symbol": symbol, "indicators": [{"id": i, "name": REGISTRY[i].name, "capability": REGISTRY[i].capability, "status": "APPROVED" if i in won else "NO_ELIGIBLE"} for i in cfg["enabled"]["indicators"]]}

    @app.get("/v1/winners", dependencies=at)
    def winners(mode: str, symbol: str, indicator: str):
        known(mode, symbol, indicator)
        v = svc()
        return winner_json(v, v.active((mode, symbol, indicator)), mode, symbol, indicator)

    @app.get("/v1/signals/latest", dependencies=at)
    def latest(mode: str, symbol: str, indicator: str):
        known(mode, symbol, indicator)
        v = svc()
        w = v.active((mode, symbol, indicator))
        r = w and v.s.one(f"{JOINED} WHERE s.mode = ? AND s.symbol = ? AND s.indicator = ? ORDER BY s.id DESC LIMIT 1", mode, symbol, indicator)
        if r and not r["status"]:
            return {"status": "ACTIVE", "signal": signal_json(r, state(v, mode, symbol)["stale"])}
        # the last finished one is history, never shown as a plan to follow
        return {"status": "NONE", "signal": None, "reason": "no open signal" if w else "no published model", "previous": signal_json(r)}

    @app.get("/v1/signals/{event_id}", dependencies=at)
    def one_signal(event_id: str):
        n = event_id.removeprefix("evt-")
        r = svc().s.one(f"{JOINED} WHERE s.id = ?", int(n)) if n.isdigit() and len(n) < 12 else None
        if not r:
            raise HTTPException(404, "not found")
        return signal_json(r)

    @app.get("/v1/series", dependencies=at)
    def series(winner_version: str, limit: int = Query(120, ge=10, le=500)):
        v = svc()
        w = v.s.one("SELECT * FROM winners WHERE version = ? AND status = 'APPROVED'", winner_version)
        if not w:
            raise HTTPException(404, "not published")
        v.provider = w["provider"]
        p, _ = v.path(w["symbol"], w["mode"])
        b = build(p, w["timeframe"])
        ind = REGISTRY[w["indicator"]]
        params = tuple(json.loads(w["entry"])[n] for n in ind.params)
        n = slice(max(0, len(b) - limit), None)
        lines = {k: [None if not np.isfinite(x) else round(float(x), 6) for x in a[n]] for k, a in ind.lines(b, params, {}).items() if k != "side"}
        since = int(b.close_t[n][0]) if len(b) else 0
        issued = v.s.all(f"{JOINED} WHERE s.mode = ? AND s.symbol = ? AND s.indicator = ? AND s.timeframe = ? AND s.bar_close >= ? ORDER BY s.id", w["mode"], w["symbol"], w["indicator"], w["timeframe"], since)
        return {"winner_version": winner_version, "timeframe": w["timeframe"], "pane": ind.pane, "lines": lines, "signals": [signal_json(r) for r in issued],
                "candles": [[int(b.t[i]), *(round(float(x[i]), 6) for x in (b.o, b.h, b.l, b.c))] for i in range(len(b))[n]]}

    # ---------- for the admin ----------
    def closest(v, run):
        """The refused timeframe with the fewest reasons. All reasons of all timeframes together say little about any of them."""
        rows = [{"timeframe": t["timeframe"], "reasons": json.loads(t["reasons"]), "score": t["score"] or 0} for t in v.s.all("SELECT * FROM trials WHERE run_id = ? AND status = 'OK'", run)]
        rows = [r for r in rows if r["reasons"]]
        return min(rows, key=lambda r: (len(r["reasons"]), -r["score"]), default=None)

    @app.get("/admin/overview", dependencies=at)
    def overview():
        v = svc()
        version, policy = v.s.policy()
        rows = []
        for j in v.s.all("SELECT * FROM jobs ORDER BY symbol, indicator, mode DESC"):
            if not v.is_enabled(j):
                continue
            k = (j["mode"], j["symbol"], j["indicator"])
            last = v.s.one("SELECT id, status, cutoff, body, finished_at FROM runs WHERE mode = ? AND symbol = ? AND indicator = ? AND finished_at IS NOT NULL ORDER BY id DESC LIMIT 1", *k)
            if last:
                body = json.loads(last.pop("body"))
                last |= {"reasons": body.get("reasons", []), "error": body.get("error"), "closest": closest(v, last["id"])}
            brief = lambda w: w and {x: w[x] for x in ("version", "timeframe", "score", "status", "effective_at", "created_at", "provider")}
            wait = v.s.one("SELECT * FROM winners WHERE mode = ? AND symbol = ? AND indicator = ? AND status = 'CANDIDATE'", *k)
            rows.append({**{x: j[x] for x in ("mode", "symbol", "indicator", "state", "progress", "error", "last_success")}, "next_due": iso(t) if (t := v.next_study(j)) else None,
                         "run": last, "winner": brief(v.active(k)), "candidate": wait and brief(wait) | {"blocked": v.blocked(wait)}})
        return {"engine": __version__, "policy_version": version, "policy": policy, "undecided": {m: undecided(policy, m) for m in cfg["modes"]}, "rows": rows, "trials": v.watches(), "schedule": v.schedule(),
                "prices": v.s.all("SELECT * FROM prices"), "costs": {s: {k: cfg["symbols"][s][k] for k in ("spread", "commission", "swap_per_day")} for s in cfg["enabled"]["symbols"]}}

    @app.get("/admin/runs", dependencies=at)
    def runs(mode: str, symbol: str, indicator: str, limit: int = Query(20, ge=1, le=100), before: int = 2**62):
        known(mode, symbol, indicator)
        return {"runs": svc().s.all("SELECT id, status, provider, snapshot, cutoff, code, config, policy_version, started_at, finished_at FROM runs WHERE mode = ? AND symbol = ? AND indicator = ? AND id < ? ORDER BY id DESC LIMIT ?", mode, symbol, indicator, before, limit)}

    @app.get("/admin/runs/{run}", dependencies=at)
    def one_run(run: int):
        s = svc().s
        r = s.one("SELECT * FROM runs WHERE id = ?", run)
        if not r:
            raise HTTPException(404, "not found")
        body = json.loads(r.pop("body"))
        return r | {"study": body, "timeframes": [json.loads(t["body"]) for t in s.all("SELECT body FROM trials WHERE run_id = ?", run)],
                    "versions": s.all("SELECT version, timeframe, status, reason, approver, score, effective_at, created_at FROM winners WHERE mode = ? AND symbol = ? AND indicator = ? ORDER BY id DESC LIMIT 20", r["mode"], r["symbol"], r["indicator"])}

    @app.get("/admin/trials/{watch}", dependencies=at)
    def one_trial(watch: int):
        rows = svc().watches(watch)
        if not rows:
            raise HTTPException(404, "not found")
        return rows[0]

    def attempt(fn):
        try:
            return fn()
        except (Refused, ValueError) as e:
            raise HTTPException(409, str(e))

    @app.post("/admin/runs", dependencies=at)
    def start(b: Key):
        attempt(lambda: svc().request(b.mode, b.symbol, b.indicator, b.actor))
        return {"ok": True}

    @app.post("/admin/winners", dependencies=at)
    def act(b: Action):
        attempt(lambda: svc().act(b.version, b.action, b.actor))
        return {"ok": True}

    @app.post("/admin/policy", dependencies=at)
    def policy(b: Change):
        return {"version": attempt(lambda: svc().change_policy(b.change, b.actor))}

    @app.post("/admin/schedule", dependencies=at)
    def schedule(b: Change):
        return {"schedule": attempt(lambda: svc().change_schedule(b.change, b.actor))}

    @app.get("/admin/news", dependencies=at)
    def news(after: int = Query(0, ge=0)):
        """What the website should tell the admin, oldest first. `last` lets it notice a new, empty database."""
        s = svc().s
        return {"last": s.one("SELECT coalesce(max(id), 0) AS n FROM news")["n"],
                "news": [r | {"body": json.loads(r["body"])} for r in s.all("SELECT id, kind, body, created_at FROM news WHERE id > ? ORDER BY id LIMIT 50", after)]}

    return app
