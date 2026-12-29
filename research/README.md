# AlgoQuant Research Engine

Studies indicators on past prices and gives the trading site at most one approved timeframe per section, market and
indicator. It never opens trades. Built from the AQRE v3.0 handbook.

## How it works

1. The worker pulls Orbex candles from the site every 20 seconds (`GET /api/engine/bars/...`) and keeps them in `DATA_DIR`.
2. When enough new candles have closed (K), it studies the choice again. For each timeframe it tests every entry and exit,
   using only past prices, and picks the lookback window (W) and K on the first 60% of the history.
3. Timeframes are compared on the next 20%: first the gates, then a 0-100 score on fixed scales.
4. The best one that passed faces the last 20%. If it lost money there, there is no winner.
5. The admin approves it in Admin > Research. Visitors then see it at `/research` on the trading site.

An approval covers a timeframe and its schedule. New numbers for the same timeframe go live by themselves while they pass
every check. If they stop passing, the model is taken off the site. A different timeframe always waits for approval,
unless Publishing is set to "By itself".

## Private trials

"Try privately" follows a waiting model on new prices without publishing it. Admin > Research lists each signal, how it
ended and the total. Visitors can't see a trial, even when the public page is on. Its signals follow the same rules as a
published model's, and a written plan or result can't be changed.

A trial keeps its timeframe and takes the new numbers of each study. It goes on when a study no longer passes the checks,
so that bad stretches count too, and it lasts until someone stops it.

With "Start private trials by itself" on, a model that passes starts its trial at once. A trial the admin stopped isn't
started again by itself. The website asks for news every five minutes (`/admin/news`) and tells the admin when a trial
starts this way and when it has as many finished trades as the owner's rule asks for.

## When it studies

By itself, after the number of closed candles that tested best for that indicator (`intervals_bars`). Admin > Research >
Automatic studies can set hours between two studies instead, and a part of the day. Both are kept apart from the owner's
decisions, so a change studies nothing again. A published model or a running trial ignores them: it renews itself in the
rhythm it was tested with. "Study now" never waits.

## Setting it up on Coolify

1. Add a second application from this repository with the base directory `/research` and the Dockerfile build.
2. Give it a persistent volume on `/data`. It needs no public domain. Set its network alias to `aqre-engine`: Coolify
   changes the container's name on every deployment, so the name can't be used as an address. Both apps must be on the
   same Docker network (destination).
3. Set the variables. `AQRE_KEY` is one random value of at least 24 characters, the same on both sides.

| Where | Variable | Value |
| --- | --- | --- |
| engine | `AQRE_KEY` | the shared key |
| engine | `AQRE_SITE_URL` | address of the site, e.g. `https://trading.algoquant-sy.com` |
| engine | `AQRE_THREADS` | optional: processor cores to use (default: half) |
| site | `AQRE_KEY` | the same key |
| site | `AQRE_URL` | `http://aqre-engine:8000` |

4. Fill in Admin > Research > Owner decisions. Nothing can be published while one is empty.
5. When a model is approved, switch the page on in Admin > Settings > Tested models.

## Running it here

```sh
py -3.13 -m venv .venv
.venv/Scripts/python -m pip install -r requirements-dev.txt
.venv/Scripts/python -m pytest -q
.venv/Scripts/python -m aqre            # lists the commands
```

`AQRE_PROVIDER=yahoo` studies Yahoo's prices, to try things without Orbex. Those results can't be published.

## What it can't do yet

- M1, M2, M3, M4, M6 and M12 are skipped: they need 1-minute history, and the site only stores 5-minute candles.
- Without Bid/Ask ticks, a candle that touches both levels counts as a stop. Ticks can be loaded with `aqre import`.
- W1 and MN1 are off until they have an approved time limit (handbook 4.4).
- Only gold is switched on, with 12 indicators. Other markets go in `enabled` in `config/default.yaml`. The more
  combinations are studied, the more likely one passes by luck.
- Gold's costs come from Orbex's website, and its overnight rate changes over time. For the other markets the overnight
  cost is 0, meaning not known. Check `symbols` in the config before approving the costs.

## Choices that differ from the handbook

- SQLite and price files instead of PostgreSQL, Parquet and Celery: one worker on one server doesn't need more.
- `grid_profile: starter` covers the handbook's ranges in bigger steps. `handbook` uses its exact steps; run
  `python -m aqre benchmark` first to see how long that takes.
- Percentile exits measure moves after every candle, not only after signals, so there are always enough cases.
- A price that jumps past the target is counted at the target, not better.
- Admin routes are under the site's `/api/admin/research`, behind its sign-in, not `/api/v1/admin`.
