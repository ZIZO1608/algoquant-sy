"""Study configuration (config/default.yaml) and the owner's decisions, which are versioned in the database."""

import copy
import hashlib
import json
import os
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
MIN_MS = 60_000
TF_MIN = {"M1": 1, "M2": 2, "M3": 3, "M4": 4, "M5": 5, "M6": 6, "M10": 10, "M12": 12, "M15": 15, "M20": 20, "M30": 30,
          "H1": 60, "H2": 120, "H3": 180, "H4": 240, "H6": 360, "H8": 480, "H12": 720, "D1": 1440, "W1": 10080, "MN1": 43200}


def digest(value) -> str:
    raw = value if isinstance(value, bytes) else json.dumps(value, sort_keys=True, default=str).encode()
    return hashlib.sha256(raw).hexdigest()[:16]


def code_hash() -> str:
    """Changes when any formula or rule changes, so a result always names the code that made it."""
    h = hashlib.sha256()
    for f in sorted(Path(__file__).parent.glob("*.py")):
        h.update(f.name.encode() + f.read_bytes().replace(b"\r\n", b"\n"))
    return h.hexdigest()[:16]


def load(path: str | None = None) -> dict:
    cfg = yaml.safe_load(Path(path or os.environ.get("AQRE_CONFIG") or ROOT / "config" / "default.yaml").read_text("utf-8"))
    for name, m in cfg["modes"].items():
        if sum(m["weights"].values()) != 100:
            raise ValueError(f"the weights of {name} must add up to 100")
    if abs(sum(cfg["validation"]["split"]) - 1) > 1e-9:
        raise ValueError("validation.split must add up to 1")
    return cfg


def study_version(cfg: dict) -> str:
    """The part of the configuration that changes results. The owner's gates are versioned apart from it."""
    return digest({k: v for k, v in cfg.items() if k not in ("policy", "enabled", "publishable_providers", "max_minutes_per_study")})


def spread_values(spec) -> list:
    """[1, 2, 3] stays as it is; {min, max, step} becomes every value from min to max."""
    if isinstance(spec, dict):
        n = int(round((spec["max"] - spec["min"]) / spec["step"] - 1e-9 + 0.5)) if spec["max"] > spec["min"] else 0
        vals = [round(spec["min"] + i * spec["step"], 10) for i in range(n + 1)]
        vals = [v for v in vals if v <= spec["max"] + 1e-9]
        return [int(v) if float(v).is_integer() and isinstance(spec["step"], int) else v for v in vals]
    return list(spec)


GATES = {  # name: (lowest, highest) value the owner may set
    "min_events": (1, 100_000), "min_resolved_trades": (1, 100_000), "min_oos_folds": (1, 10_000), "max_drawdown_pct": (0.1, 100),
    "min_coverage_pct": (0, 100), "max_ambiguous_pct": (0, 100), "max_cost_stress_degradation": (0, 1),
}


def clean_policy(old: dict, change: dict) -> dict:
    """The owner's decisions with `change` applied. Raises ValueError with a readable reason."""
    p = copy.deepcopy(old)
    unknown = set(change) - set(p)
    if unknown:
        raise ValueError(f"unknown setting: {', '.join(sorted(unknown))}")
    for k, v in (change.get("gates") or {}).items():
        if k not in GATES:
            raise ValueError(f"unknown gate: {k}")
        if v is not None:
            lo, hi = GATES[k]
            if isinstance(v, bool) or not isinstance(v, (int, float)) or not lo <= v <= hi:
                raise ValueError(f"{k} must be between {lo} and {hi}")
        p["gates"][k] = v
    choices = {"costs_approved": (None, True), "execution_scalp": (None, "quotes", "bars"), "execution_long": (None, "quotes", "bars"),
               "publish_mode": ("manual", "auto"), "show_params_to_clients": (True, False)}
    for k, allowed in choices.items():
        if k in change:
            if not any(change[k] is a or (isinstance(a, str) and change[k] == a) for a in allowed):
                raise ValueError(f"{k} must be one of {', '.join(str(a) for a in allowed)}")
            p[k] = change[k]
    if "switch_margin" in change:
        v = change["switch_margin"]
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not 0 <= v <= 100:
            raise ValueError("switch_margin must be between 0 and 100")
        p["switch_margin"] = v
    return p


# When the engine studies by itself. Apart from the owner's decisions: a change here studies nothing again and blocks no approval.
SCHEDULE = {"every_hours": None, "from_min": None, "to_min": None, "auto_trial": True}


def clean_schedule(old: dict, change: dict) -> dict:
    """The schedule with `change` applied. every_hours None = the rhythm each study picked. from_min/to_min = minutes of the UTC day."""
    s = SCHEDULE | old | change
    if unknown := set(s) - set(SCHEDULE):
        raise ValueError(f"unknown setting: {', '.join(sorted(unknown))}")
    for k, lo, hi in (("every_hours", 1, 720), ("from_min", 0, 1439), ("to_min", 0, 1439)):
        if s[k] is not None and (type(s[k]) is not int or not lo <= s[k] <= hi):
            raise ValueError(f"{k} must be a whole number from {lo} to {hi}")
    if (s["from_min"] is None) != (s["to_min"] is None):
        raise ValueError("Choose both hours, or neither.")
    if s["from_min"] is not None and s["from_min"] == s["to_min"]:
        raise ValueError("The two hours must be different.")
    if type(s["auto_trial"]) is not bool:
        raise ValueError("auto_trial must be true or false")
    return s


def undecided(policy: dict, mode: str) -> list[str]:
    """Owner decisions that are still open for this mode. Nothing is published while there are any."""
    out = [k for k, v in policy["gates"].items() if v is None]
    return out + [k for k in ("costs_approved", f"execution_{mode}") if policy[k] is None]
