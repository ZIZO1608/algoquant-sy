"""python -m aqre serve | worker | study | benchmark | import

  serve                              the worker and the API together (what the container runs)
  worker                             only the worker
  study MODE SYMBOL INDICATOR        one study on the stored prices, printed as JSON; publishes nothing
  reproduce RUN                      a published study again from its saved prices, compared with what was stored
  import SYMBOL BASE FILE PROVIDER   candles (time_open_utc,open,high,low,close[,spread]) or, with BASE = quotes, ticks (time_utc,bid,ask)
  benchmark                          how long the handbook's full grids take on this machine
"""

import csv
import json
import math
import os
import subprocess
import sys
import time
from datetime import datetime, timezone


def when(text: str) -> int:
    if text.isdigit():
        return int(text)
    d = datetime.fromisoformat(text)
    return int((d if d.tzinfo else d.replace(tzinfo=timezone.utc)).timestamp() * 1000)


def main(args):
    import numba

    # the server also runs the website: leave it half of the cores unless told otherwise
    numba.set_num_threads(max(1, int(os.environ.get("AQRE_THREADS") or max(1, numba.get_num_threads() // 2))))
    from .config import load
    from .service import Service
    from .store import Store

    cfg = load()
    cmd = args[0] if args else ""
    if cmd == "serve":
        import uvicorn

        from .api import create

        app = create()
        worker = subprocess.Popen([sys.executable, "-m", "aqre", "worker"])

        async def watch():
            import asyncio
            while worker.poll() is None:
                await asyncio.sleep(5)
            print("[aqre] the worker stopped: ending so the container restarts", flush=True)
            os._exit(1)

        async def start():
            import asyncio
            asyncio.get_running_loop().create_task(watch())

        app.router.on_startup.append(start)
        try:
            uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", 8000)), log_level="warning")
        finally:
            worker.terminate()
        return
    if cmd == "worker":
        if hasattr(os, "nice"):
            os.nice(10)
        return Service(Store(policy=cfg["policy"]), cfg).forever()
    if cmd == "study" and len(args) == 4:
        from .study import study

        s = Service(Store(policy=cfg["policy"]), cfg)
        p, q = s.path(args[2], args[1])
        print(json.dumps(study(p, q, args[2], args[1], args[3], cfg, s.s.policy()[1]), indent=1))
        return
    if cmd == "reproduce" and len(args) == 2:
        from .bars import Quality, check
        from .config import code_hash, study_version
        from .study import study

        st = Store(policy=cfg["policy"])
        run = st.one("SELECT * FROM runs WHERE id = ?", int(args[1]))
        p, q = st.snapshot(int(args[1])), Quality()
        check(p, q)
        if (run["code"], run["config"]) != (code_hash(), study_version(cfg)):
            print("warning: the code or the configuration is not the one of that run")
        policy = json.loads(st.one("SELECT body FROM policies WHERE version = ?", run["policy_version"])["body"])
        again = study(p, q, run["symbol"], run["mode"], run["indicator"], cfg, policy)
        bare = lambda r: {k: v for k, v in r.items() if k != "seconds"}
        old = [json.loads(t["body"]) for t in st.all("SELECT body FROM trials WHERE run_id = ?", run["id"])]
        new = json.loads(json.dumps(again["timeframes"]))
        same = again["snapshot"] == run["snapshot"] and {r["timeframe"]: bare(r) for r in old} == {r["timeframe"]: bare(r) for r in new}
        print("identical" if same else "DIFFERENT")
        return 0 if same else 1
    if cmd == "import" and len(args) == 5:
        _, symbol, base, file, provider = args
        with open(file, newline="", encoding="utf-8-sig") as f:
            rows = list(csv.DictReader(f))
        if base == "quotes":
            data = [[when(r["time_utc"]), *[float(r["bid"])] * 4, float(r["ask"]) - float(r["bid"])] for r in rows]
        else:
            data = [[when(r["time_open_utc"]), *(float(r[k]) for k in ("open", "high", "low", "close")), float(r["spread"]) if r.get("spread") else math.nan] for r in rows]
        fixed = Store(policy=cfg["policy"]).add_rows(provider, symbol, base, data, base == "quotes")
        print(f"{len(data)} rows read, {fixed} candles corrected")
        return
    if cmd == "benchmark":
        from .benchmark import run

        return run(cfg)
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
