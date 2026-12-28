"""Candles: quality checks and building every timeframe from one base series.

Times are UTC milliseconds. A base candle has only its opening time; a built candle also has the time it closes, because
nothing may use it before that. Hours and longer follow the broker's day, which ends at 5 pm New York: the broker's clock
is UTC+2, and UTC+3 during American summer time (the same rule as mt5/AlgoQuantFeed.mq5).
"""

from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

import numpy as np

from .config import MIN_MS, TF_MIN, digest

HOUR = 60 * MIN_MS
DAY = 24 * HOUR
WEEK = 7 * DAY


@dataclass
class Path:
    """What prices really did, in the finest detail we have. Bid prices; Ask = Bid + spread.
    Quotes (ticks) are the same thing with open = high = low = close and a spread of their own."""

    t: np.ndarray
    o: np.ndarray
    h: np.ndarray
    l: np.ndarray
    c: np.ndarray
    spread: np.ndarray
    step: int  # ms, 0 for quotes
    provider: str = "csv"

    def __len__(self):
        return len(self.t)

    @property
    def end(self) -> int:
        """Everything up to here is known."""
        return int(self.t[-1]) + self.step if len(self.t) else 0

    def hash(self) -> str:
        return digest(b"".join(np.ascontiguousarray(a).tobytes() for a in (self.t, self.o, self.h, self.l, self.c, self.spread)) + self.provider.encode())

    def until(self, cutoff: int) -> "Path":
        n = int(np.searchsorted(self.t, cutoff - self.step, "right"))
        return Path(*(a[:n] for a in (self.t, self.o, self.h, self.l, self.c, self.spread)), self.step, self.provider)


@dataclass
class Bars:
    tf: str
    t: np.ndarray
    close_t: np.ndarray
    o: np.ndarray
    h: np.ndarray
    l: np.ndarray
    c: np.ndarray

    def __len__(self):
        return len(self.t)


@dataclass
class Quality:
    status: str = "OK"  # OK | INSUFFICIENT | ERROR
    coverage: float = 0.0
    rejected: int = 0
    duplicates: int = 0
    gaps: list = field(default_factory=list)

    def json(self):
        return {"status": self.status, "coverage": round(self.coverage, 4), "rejected": self.rejected, "duplicates": self.duplicates, "gaps": self.gaps[:20]}


def clean(rows, spread, step: int, provider: str) -> tuple[Path, Quality]:
    """rows: [t, open, high, low, close] in any order. Impossible candles and duplicates go, nothing is ever filled in.
    `spread` is a share of the price, or one spread in price units per row."""
    q = Quality()
    a = np.asarray(rows, dtype=np.float64).reshape(-1, 5)
    per_row = None if np.isscalar(spread) else np.asarray(spread, dtype=np.float64)
    t, o, h, l, c = a.T
    with np.errstate(invalid="ignore"):
        ok = np.isfinite(a).all(axis=1) & (l > 0) & (h >= np.maximum(o, c)) & (l <= np.minimum(o, c))
        if per_row is not None:
            ok &= np.isfinite(per_row) & (per_row >= 0)
    q.rejected = int((~ok).sum())
    a = a[ok]
    per_row = per_row[ok] if per_row is not None else None
    order = np.argsort(a[:, 0], kind="stable")
    a = a[order]
    if step:  # the last one sent is the corrected one; two quotes in one millisecond are both real
        keep = np.append(a[1:, 0] != a[:-1, 0], True) if len(a) else np.zeros(0, bool)
        q.duplicates = int((~keep).sum())
        a, order = a[keep], order[keep]
    sp = a[:, 1] * spread if per_row is None else per_row[order]
    p = Path(a[:, 0].astype(np.int64), a[:, 1].copy(), a[:, 2].copy(), a[:, 3].copy(), a[:, 4].copy(), np.asarray(sp, float), step, provider)
    check(p, q)
    return p, q


def check(p: Path, q: Quality) -> None:
    """Coverage and gaps against this market's own week: an hour of the week counts as open when it has candles in at least
    half of the weeks, so weekends and nightly breaks are never called gaps."""
    if len(p) < 50:
        q.status = "INSUFFICIENT"
        return
    slot = max(p.step, 5 * MIN_MS)
    k = np.unique(p.t // slot)
    server = k * slot + _shifts(k * slot)
    per_week = WEEK // slot
    in_week = (server // slot) % per_week
    weeks = max(1.0, (k[-1] - k[0] + 1) / per_week)
    open_slots = np.bincount(in_week, minlength=per_week) >= 0.5 * weeks
    all_k = np.arange(k[0], k[-1] + 1)
    all_server = all_k * slot
    expected = open_slots[((all_server + _shifts(all_server)) // slot) % per_week]
    have = np.zeros(len(all_k), bool)
    have[k - k[0]] = True
    q.coverage = float((have & expected).sum() / max(1, expected.sum()))
    missing = expected & ~have
    edges = np.flatnonzero(np.diff(np.concatenate([[0], missing.astype(np.int8), [0]])))
    for a, b in zip(edges[::2], edges[1::2]):
        if b - a >= max(3, HOUR // slot):
            q.gaps.append([int(all_k[a] * slot), int((all_k[a] + b - a) * slot)])
    q.gaps.sort(key=lambda g: g[0] - g[1])


# ---------- the broker's clock ----------
_SUMMER: dict[int, tuple[int, int]] = {}


def _summer(year: int) -> tuple[int, int]:
    """American summer time in UTC: 2 am New York on the second Sunday of March to the first Sunday of November."""
    if year not in _SUMMER:
        def sunday(month, nth):
            d = datetime(year, month, 1, tzinfo=timezone.utc)
            return d + timedelta(days=(6 - d.weekday()) % 7 + 7 * (nth - 1))
        a, b = sunday(3, 2) + timedelta(hours=7), sunday(11, 1) + timedelta(hours=6)
        _SUMMER[year] = int(a.timestamp() * 1000), int(b.timestamp() * 1000)
    return _SUMMER[year]


def shift(t: int) -> int:
    a, b = _summer(datetime.fromtimestamp(int(t) / 1000, timezone.utc).year)
    return (3 if a <= t < b else 2) * HOUR


def _shifts(t: np.ndarray) -> np.ndarray:
    out = np.full(len(t), 2 * HOUR, dtype=np.int64)
    if len(t):
        for y in range(datetime.fromtimestamp(int(t[0]) / 1000, timezone.utc).year, datetime.fromtimestamp(int(t[-1]) / 1000, timezone.utc).year + 1):
            a, b = _summer(y)
            out[(t >= a) & (t < b)] = 3 * HOUR
    return out


def broker_day(t: np.ndarray) -> np.ndarray:
    """Number of the broker's day (it ends at 5 pm New York). A trade pays one night for every change of it, however short
    the trade is. Weekend nights count too: the broker charges them as the triple swap in the middle of the week."""
    return (t + _shifts(t)) // DAY


def _to_utc(server: np.ndarray) -> np.ndarray:
    guess = server - 2 * HOUR
    return server - _shifts(guess)


def can_build(base_step: int, tf: str) -> bool:
    return base_step == 0 or (TF_MIN[tf] * MIN_MS) % base_step == 0


def build(p: Path, tf: str) -> Bars:
    """Closed candles of one timeframe. The first one is dropped (it may have started before our data), and so is one that
    is not over at p.end."""
    step = TF_MIN[tf] * MIN_MS
    if not can_build(p.step, tf):
        raise ValueError(f"{tf} can't be built from {p.step // MIN_MS}-minute candles")
    if step <= HOUR:
        start = p.t // step * step
        close = start + step
    else:
        server = p.t + _shifts(p.t)
        if tf == "MN1":
            m = server.astype("datetime64[ms]").astype("datetime64[M]")
            s, e = (x.astype("datetime64[ms]").astype(np.int64) for x in (m, m + 1))
        else:
            off = 4 * DAY if tf == "W1" else 0  # 1970-01-01 was a Thursday; weeks start on Sunday-Monday midnight
            s = (server - off) // step * step + off
            e = s + step
        start, close = _to_utc(s), _to_utc(e)
    first = np.flatnonzero(np.append(True, start[1:] != start[:-1])) if len(start) else np.zeros(0, int)
    if not len(first):
        z = np.zeros(0)
        return Bars(tf, z.astype(np.int64), z.astype(np.int64), z, z, z, z)
    last = np.append(first[1:], len(start)) - 1
    b = [start[first], close[first], p.o[first], np.maximum.reduceat(p.h, first), np.minimum.reduceat(p.l, first), p.c[last]]
    a = 1 if step > p.step and p.t[0] > start[0] else 0
    n = int(np.searchsorted(b[1], p.end, "right"))
    return Bars(tf, *(x[a:n] for x in b))
