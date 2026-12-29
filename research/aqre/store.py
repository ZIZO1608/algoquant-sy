"""Everything the engine remembers: DATA_DIR/aqre.db (SQLite) and the price files next to it (DATA_DIR/prices)."""

import json
import os
import sqlite3
import time
from datetime import datetime, timezone
from pathlib import Path as File

import numpy as np

from .bars import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS policies (version INTEGER PRIMARY KEY, body TEXT NOT NULL, actor TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS jobs (
  mode TEXT NOT NULL, symbol TEXT NOT NULL, indicator TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','running','idle','failed')),
  forced INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0, progress TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '',
  last_cutoff INTEGER, last_success TEXT, due TEXT NOT NULL DEFAULT '{}', next_due INTEGER,
  PRIMARY KEY (mode, symbol, indicator)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY, mode TEXT NOT NULL, symbol TEXT NOT NULL, indicator TEXT NOT NULL, status TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT '', snapshot TEXT NOT NULL DEFAULT '', cutoff INTEGER, code TEXT NOT NULL DEFAULT '', config TEXT NOT NULL DEFAULT '',
  policy_version INTEGER, body TEXT NOT NULL DEFAULT '{}', started_at TEXT NOT NULL, finished_at TEXT
);
CREATE INDEX IF NOT EXISTS runs_key ON runs (mode, symbol, indicator, id);
CREATE TABLE IF NOT EXISTS trials (
  run_id INTEGER NOT NULL REFERENCES runs(id), timeframe TEXT NOT NULL, status TEXT NOT NULL, score REAL, eligible INTEGER NOT NULL, reasons TEXT NOT NULL, body TEXT NOT NULL,
  PRIMARY KEY (run_id, timeframe)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS winners (
  id INTEGER PRIMARY KEY, version TEXT NOT NULL UNIQUE, mode TEXT NOT NULL, symbol TEXT NOT NULL, indicator TEXT NOT NULL,
  run_id INTEGER NOT NULL REFERENCES runs(id), provider TEXT NOT NULL, timeframe TEXT NOT NULL, entry TEXT NOT NULL, exit TEXT NOT NULL,
  window_days INTEGER NOT NULL, interval_bars INTEGER NOT NULL, score REAL NOT NULL, metrics TEXT NOT NULL, policy_version INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('CANDIDATE','APPROVED','SUPERSEDED','SUSPENDED','REJECTED')),
  reason TEXT NOT NULL DEFAULT '', approver TEXT, created_at TEXT NOT NULL, effective_at TEXT
);
-- one active winner and one waiting candidate per section, market and indicator
CREATE UNIQUE INDEX IF NOT EXISTS one_winner ON winners (mode, symbol, indicator) WHERE status = 'APPROVED';
CREATE UNIQUE INDEX IF NOT EXISTS one_candidate ON winners (mode, symbol, indicator) WHERE status = 'CANDIDATE';
CREATE TABLE IF NOT EXISTS signals (
  id INTEGER PRIMARY KEY, version TEXT NOT NULL REFERENCES winners(version), mode TEXT NOT NULL, symbol TEXT NOT NULL, indicator TEXT NOT NULL, timeframe TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('BUY','SELL')), bar_close INTEGER NOT NULL, entry_time INTEGER NOT NULL, entry_ref REAL NOT NULL,
  sl REAL NOT NULL, tp REAL NOT NULL, expiry INTEGER NOT NULL, provider TEXT NOT NULL, created_at TEXT NOT NULL,
  CHECK ((side = 'BUY' AND sl < entry_ref AND entry_ref < tp) OR (side = 'SELL' AND tp < entry_ref AND entry_ref < sl)),
  UNIQUE (mode, symbol, indicator, bar_close)
);
-- an issued plan never changes, whatever wins later
CREATE TRIGGER IF NOT EXISTS signals_fixed BEFORE UPDATE ON signals BEGIN SELECT RAISE(ABORT, 'an issued signal cannot be changed'); END;
CREATE TABLE IF NOT EXISTS outcomes (
  signal_id INTEGER PRIMARY KEY REFERENCES signals(id), status TEXT NOT NULL, exit_time INTEGER, exit_ref REAL, gross_r REAL, net_r REAL, mfe_r REAL, mae_r REAL,
  unclear INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
-- a private trial: a candidate followed on new prices. Kept apart from winners and signals, which visitors can read.
CREATE TABLE IF NOT EXISTS watches (
  id INTEGER PRIMARY KEY, version TEXT NOT NULL REFERENCES winners(version), mode TEXT NOT NULL, symbol TEXT NOT NULL, indicator TEXT NOT NULL, provider TEXT NOT NULL,
  timeframe TEXT NOT NULL, entry TEXT NOT NULL, exit TEXT NOT NULL, expected_r REAL, paused INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL, started_at TEXT NOT NULL, effective_at TEXT NOT NULL, ended_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS one_watch ON watches (mode, symbol, indicator) WHERE ended_at IS NULL;
CREATE TABLE IF NOT EXISTS watch_signals (
  id INTEGER PRIMARY KEY, watch_id INTEGER NOT NULL REFERENCES watches(id), side TEXT NOT NULL CHECK (side IN ('BUY','SELL')),
  bar_close INTEGER NOT NULL, entry_time INTEGER NOT NULL, entry_ref REAL NOT NULL, sl REAL NOT NULL, tp REAL NOT NULL, expiry INTEGER NOT NULL, created_at TEXT NOT NULL,
  status TEXT, exit_time INTEGER, exit_ref REAL, gross_r REAL, net_r REAL, mfe_r REAL, mae_r REAL, unclear INTEGER,
  UNIQUE (watch_id, bar_close)
);
-- the plan never changes and a result is written once, so a trial can't be made to look better afterwards
CREATE TRIGGER IF NOT EXISTS watch_signals_fixed BEFORE UPDATE ON watch_signals
WHEN OLD.status IS NOT NULL OR NEW.watch_id <> OLD.watch_id OR NEW.side <> OLD.side OR NEW.bar_close <> OLD.bar_close OR NEW.entry_time <> OLD.entry_time OR NEW.entry_ref <> OLD.entry_ref
  OR NEW.sl <> OLD.sl OR NEW.tp <> OLD.tp OR NEW.expiry <> OLD.expiry
BEGIN SELECT RAISE(ABORT, 'a trial signal cannot be changed'); END;
CREATE TABLE IF NOT EXISTS prices (symbol TEXT NOT NULL, base TEXT NOT NULL, provider TEXT NOT NULL, last INTEGER NOT NULL, stale INTEGER NOT NULL, note TEXT NOT NULL, checked_at TEXT NOT NULL, PRIMARY KEY (symbol, base)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, body TEXT NOT NULL) WITHOUT ROWID;
-- what the website tells the admin about. `once` keeps the same thing from being told twice.
CREATE TABLE IF NOT EXISTS news (id INTEGER PRIMARY KEY, once TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL);
"""


def iso(ms: int | None = None) -> str:
    return datetime.fromtimestamp(time.time() if ms is None else ms / 1000, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class Store:
    def __init__(self, folder: str | None = None, policy: dict | None = None):
        self.dir = File(folder or os.environ.get("DATA_DIR") or "./data")
        (self.dir / "prices").mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(self.dir / "aqre.db", timeout=30, isolation_level=None, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA journal_mode = WAL")
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.executescript(SCHEMA)
        if policy and not self.one("SELECT 1 FROM policies"):
            self.db.execute("INSERT OR IGNORE INTO policies VALUES (1, ?, 'defaults', ?)", (json.dumps(policy), iso()))

    def __enter__(self):
        self.db.execute("BEGIN IMMEDIATE")
        return self

    def __exit__(self, kind, *_):
        self.db.execute("ROLLBACK" if kind else "COMMIT")

    def run(self, sql, *a):
        return self.db.execute(sql, a)

    def one(self, sql, *a):
        r = self.db.execute(sql, a).fetchone()
        return dict(r) if r else None

    def all(self, sql, *a):
        return [dict(r) for r in self.db.execute(sql, a).fetchall()]

    def audit(self, actor, action, detail):
        self.run("INSERT INTO audit (at, actor, action, detail) VALUES (?, ?, ?, ?)", iso(), actor, action, json.dumps(detail) if not isinstance(detail, str) else detail)

    def policy(self) -> tuple[int, dict]:
        r = self.one("SELECT version, body FROM policies ORDER BY version DESC LIMIT 1")
        return r["version"], json.loads(r["body"])

    def setting(self, key) -> dict:
        r = self.one("SELECT body FROM settings WHERE key = ?", key)
        return json.loads(r["body"]) if r else {}

    def tell(self, once, kind, body):
        self.run("INSERT OR IGNORE INTO news (once, kind, body, created_at) VALUES (?, ?, ?, ?)", once, kind, json.dumps(body), iso())

    # ---------- prices: raw rows [t, open, high, low, close, spread in price units or NaN] ----------
    def _file(self, provider, symbol, base):
        return self.dir / "prices" / f"{provider}_{symbol}_{base}.npy"

    def rows(self, provider, symbol, base) -> np.ndarray:
        f = self._file(provider, symbol, base)
        return np.load(f) if f.exists() else np.zeros((0, 6))

    def save_snapshot(self, run, p: Path):
        (self.dir / "snapshots").mkdir(exist_ok=True)
        np.savez_compressed(self.dir / "snapshots" / f"{run}.npz", t=p.t, o=p.o, h=p.h, l=p.l, c=p.c, spread=p.spread, step=p.step, provider=p.provider)

    def snapshot(self, run) -> Path:
        with np.load(self.dir / "snapshots" / f"{run}.npz") as z:
            return Path(z["t"], z["o"], z["h"], z["l"], z["c"], z["spread"], int(z["step"]), str(z["provider"]))

    def prune_snapshots(self, days=90):
        """Runs whose candidates were all turned down, and published ones after `days`, except the winner of today."""
        keep = {r["run_id"] for r in self.all("SELECT run_id FROM winners WHERE status IN ('APPROVED','CANDIDATE') OR (status <> 'REJECTED' AND created_at > ?)", iso(int(time.time() * 1000) - days * 86_400_000))}
        for f in (self.dir / "snapshots").glob("*.npz"):
            if int(f.stem) not in keep:
                f.unlink()

    def add_rows(self, provider, symbol, base, rows, quotes=False) -> int:
        """Newer copies of a candle replace older ones. Returns how many finished candles the source corrected."""
        old, new = self.rows(provider, symbol, base), np.asarray(rows, float).reshape(-1, 6)
        if not len(new):
            return 0
        fixed = 0
        if len(old) and not quotes:
            _, i, j = np.intersect1d(old[:-1, 0], new[:, 0], return_indices=True)
            fixed = int((old[i, 1:5] != new[j, 1:5]).any(axis=1).sum())
        a = np.concatenate([old, new])
        a = a[np.argsort(a[:, 0], kind="stable")]
        a = np.unique(a, axis=0) if quotes else a[np.append(a[1:, 0] != a[:-1, 0], True)]
        f = self._file(provider, symbol, base)
        tmp = f.with_suffix(".tmp.npy")
        np.save(tmp, a)
        os.replace(tmp, f)
        return fixed


def split_forming(rows: np.ndarray, step: int, now: int):
    """(finished candles, the candle still forming or None). Only the opening price of a forming candle is ever used."""
    if step and len(rows) and rows[-1, 0] + step > now:
        done = rows[rows[:, 0] + step <= now]
        return done, rows[len(done)]
    return rows, None


def path_with_open(p: Path, forming) -> Path:
    """The path plus the opening price of the candle that just started, so an entry doesn't wait for it to end."""
    if forming is None or (len(p) and forming[0] <= p.t[-1]):
        return p
    o = forming[1]
    add = lambda a, v: np.append(a, v)
    sp = forming[5] if np.isfinite(forming[5]) else (p.spread[-1] / p.o[-1] * o if len(p) else 0.0)
    return Path(add(p.t, int(forming[0])), add(p.o, o), add(p.h, o), add(p.l, o), add(p.c, o), add(p.spread, sp), p.step, p.provider)
