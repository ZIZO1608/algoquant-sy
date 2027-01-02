// Fresh signals every hour, and the opportunities list built from them.
//
// The daily study (server/indicators.mjs) says which indicator settings made money. Every hour this file downloads
// fresh prices and looks at what those settings say now. When a setting that held up over 3, 6 and 12 months changes
// side, that becomes an opportunity: market, side, reference levels and the reasons, with the evidence behind each.
//
// Entry, stop and target are reference levels: the last close, 1.5 x ATR(14) against it and 3 x ATR(14) with it.
// Every opportunity is followed until it reaches one of them or runs out of time, and the result is published, good or bad.
// Prices are Orbex's own, or Yahoo's while Orbex isn't sending a market (server/history.mjs). Yahoo's gold, silver and oil are
// futures, a different price, so an opportunity keeps its source (`px`) and is only ever judged on that one, and
// anything that trades (server/mt5.mjs) uses the distances in percent, never these absolute prices.
//
// Scalping (trades of an hour at most) has its own study (server/scalp.mjs), its own check every 5 minutes and its own
// state, `scalps`: see refreshScalps(). The hourly pass never touches a scalp, and the other way round.
import { db, getSettings } from "./db.mjs";
import { INSTRUMENTS, rsi, SETTINGS, signals, sma, summaryOf, TFS, toH4 } from "./indicators.mjs";
import { barsOf, sourceOf, toM15 } from "./history.mjs";
import { orbexPriceOf } from "./orbex.mjs";
import { validParams, withSource } from "./optimizer.mjs";
import { metalPrice, quotePrice } from "./market.mjs";
import { deliver } from "./autopush.mjs";
import { notifyAdmin } from "./push.mjs";
import { adx, regimeNow } from "./regime.mjs";
import { costFits, SCALP_LIFE, SCALP_TFS, scalpStudyOf } from "./scalp.mjs";
import { usNewsNear } from "./uscalendar.mjs";

db.exec(`
CREATE TABLE IF NOT EXISTS signal_state (
  symbol TEXT PRIMARY KEY,
  state TEXT NOT NULL,
  updated_at TEXT NOT NULL
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS scalp_state (
  symbol TEXT PRIMARY KEY,
  state TEXT NOT NULL,
  updated_at TEXT NOT NULL
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS opportunities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL CHECK (source IN ('auto', 'admin')),
  symbol TEXT NOT NULL,
  tf TEXT NOT NULL,
  side INTEGER NOT NULL CHECK (side IN (1, -1)),
  entry REAL NOT NULL CHECK (entry > 0),
  stop REAL NOT NULL CHECK (stop > 0),
  target REAL NOT NULL CHECK (target > 0),
  reasons TEXT NOT NULL DEFAULT '[]',
  agree INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  note_en TEXT NOT NULL DEFAULT '',
  note_ar TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('draft', 'open', 'target', 'stop', 'expired', 'closed', 'hidden')),
  opened_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  closed_at TEXT,
  close_price REAL,
  result_pct REAL
);
CREATE INDEX IF NOT EXISTS opportunities_status ON opportunities (status, id);
-- one live opportunity per market, timeframe and side
CREATE UNIQUE INDEX IF NOT EXISTS opportunities_live ON opportunities (symbol, tf, side) WHERE status IN ('draft', 'open');
`);
// the checks each opportunity passed (see gate()); older rows have none
if (!db.prepare("SELECT 1 FROM pragma_table_info('opportunities') WHERE name = 'checks'").get())
  db.exec("ALTER TABLE opportunities ADD COLUMN checks TEXT NOT NULL DEFAULT '{}'");
// the price source its levels are written in; before Orbex's history all of them were Yahoo's
if (!db.prepare("SELECT 1 FROM pragma_table_info('opportunities') WHERE name = 'px'").get())
  db.exec("ALTER TABLE opportunities ADD COLUMN px TEXT NOT NULL DEFAULT 'yahoo'");

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const now = () => new Date().toISOString();
/** How many of the last closed bars still count as "just changed", and how long an opportunity is followed: a day trade ends within a day. */
const FRESH = { H1: 2, H4: 1, D1: 1 };
const LIFE = { M5: SCALP_LIFE, M15: SCALP_LIFE, H1: DAY, H4: 7 * DAY, D1: 30 * DAY };
/** Open day trades from when they were followed for two days end after one, like the page says. */
export function capDayTrades() {
  for (const o of db.prepare("SELECT id, opened_at, expires_at FROM opportunities WHERE tf = 'H1' AND status IN ('open', 'draft')").all()) {
    const end = new Date(Date.parse(o.opened_at) + LIFE.H1).toISOString();
    if (end < o.expires_at) db.prepare("UPDATE opportunities SET expires_at = ? WHERE id = ?").run(end, o.id);
  }
}
capDayTrades();
const NAMES = { sma: "SMA", ema: "EMA", cross: "EMA", macd: "MACD", rsi: "RSI", bb: "Bollinger", stoch: "Stochastic", fib: "Fibonacci" };
export const settingLabel = (ind, p) => `${NAMES[ind]} ${ind === "fib" ? `${(p[1] * 100).toFixed(1)}%` : p.join("/")}`;

/** @type {Map<string, any>} symbol -> { at, last, facts, tf: { H1: { ind: [[side, time, price] | null, ...] } } } */
const state = new Map(db.prepare("SELECT symbol, state FROM signal_state").all().map((r) => [r.symbol, JSON.parse(r.state)]));

/** The same for scalping, from its own check every 5 minutes. @type {Map<string, any>} */
const scalps = new Map(db.prepare("SELECT symbol, state FROM scalp_state").all().map((r) => [r.symbol, JSON.parse(r.state)]));
const isScalp = (tf) => SCALP_TFS.includes(tf);
const SCALP_SQL = `tf IN (${SCALP_TFS.map((tf) => `'${tf}'`).join(", ")})`;

/** The current side of one setting and when it last changed: { side, t, p }, or null. */
export function flipOf(symbol, tf, ind, k) {
  const f = state.get(symbol)?.tf?.[tf]?.[ind]?.[k];
  return f ? { side: f[0], t: f[1], p: f[2] } : null;
}
/** The bars of the last refresh, for alerts on numbers that are not in SETTINGS (found with the optimizer or typed). */
const lastBars = new Map();
/** The same as flipOf for any valid numbers. Null until the first refresh after a restart. */
export function flipOfOwn(symbol, tf, ind, p, src = "close") {
  const b = lastBars.get(symbol)?.[tf];
  if (!b || !validParams(ind, p)) return null;
  const f = lastFlip(signals(ind, p, withSource(b, src)), b);
  return f ? { side: f.side, t: f.t, p: f.p } : null;
}
export const factsOf = (symbol) => {
  const s = state.get(symbol);
  return s ? { symbol, last: s.last, at: s.at, ...s.facts } : null;
};
export const signalsUpdatedAt = () => db.prepare("SELECT MAX(updated_at) AS at FROM signal_state").get().at;

/** The last change of side in a list of signals: [side, time, close], plus how many bars ago it was. */
function lastFlip(sig, b) {
  let side = 0;
  let at = -1;
  for (let i = 0; i < sig.length; i++)
    if (sig[i] && sig[i] !== side) {
      side = sig[i];
      at = i;
    }
  return side ? { side, t: b.t[at], p: Number(b.c[at].toPrecision(7)), age: sig.length - 1 - at } : null;
}

/** Average true range of the last n bars. */
function atr(b, n = 14) {
  const len = b.c.length;
  if (len < n + 1) return NaN;
  let s = 0;
  for (let i = len - n; i < len; i++) s += Math.max(b.h[i] - b.l[i], Math.abs(b.h[i] - b.c[i - 1]), Math.abs(b.l[i] - b.c[i - 1]));
  return s / n;
}

/** A setting we'd listen to: it made money over 3, 6 and 12 months, on enough trades to mean something. */
function qualified(w) {
  const [q, h, y] = [w["3M"], w["6M"], w["1Y"]];
  return Boolean(q && h && y && y[0] >= 12 && q[2] > 0 && h[2] > 0 && y[2] > 0 && (y[3] === null || y[3] >= 1.15));
}

/** Out of sample: it also made money in the 9 months before the last 3, on enough trades (the last 3 are in qualified). */
const outOfSample = (g) => Boolean(g.old && g.old[0] >= 6 && g.old[2] > 0);
/** It made money in this regime over the last year, on at least 5 trades. */
const fitsRegime = (g, id) => {
  const v = id && g.reg?.[id];
  return Boolean(v && v[0] >= 5 && v[2] > 0);
};

/**
 * The checks a signal must pass before it is shown with levels. Returns the settings that passed all of them,
 * the checks for the page, and why it was held back (null when it passed).
 */
export function gate(fresh, regime, cost, marketOpen) {
  const studied = fresh.filter((g) => g.old !== undefined && g.reg !== undefined);
  const oos = studied.filter(outOfSample);
  const fit = oos.filter((g) => fitsRegime(g, regime?.id));
  const checks = {
    fresh: marketOpen,
    enough: fresh.length > 0 && fresh.every((g) => g.y[0] >= 12),
    trades: fresh.length ? Math.min(...fresh.map((g) => g.y[0])) : 0,
    outOfSample: oos.length > 0,
    costs: true,
    cost: Math.round(cost * 1e5) / 1e3,
    suitable: fit.length > 0,
    regime: regime?.id ?? null,
  };
  const why = !marketOpen ? "closed" : !studied.length ? "study" : !checks.enough ? "enough" : !oos.length ? "oos" : !fit.length ? "regime" : null;
  return { pass: fit, checks, why };
}

const pctFrom = (b, ms) => {
  const end = b.t.at(-1);
  const i = b.t.findIndex((t) => t >= end - ms);
  return i >= 0 ? Math.round((b.c.at(-1) / b.c[i] - 1) * 1e4) / 100 : null;
};

/** Plain facts about one market, used by the market view (server/brief.mjs). */
function facts(h1, d1, votes) {
  const c = d1.c;
  const last = h1.c.at(-1);
  const ma = (n) => sma(c, n).at(-1);
  return {
    d1: pctFrom(h1, DAY),
    w1: pctFrom(h1, 7 * DAY),
    m1: pctFrom(d1, 30 * DAY),
    above50: last > ma(50),
    above200: last > ma(200),
    rsi: Math.round(rsi(c, 14).at(-1)),
    atrPct: Math.round((atr(d1) / last) * 1e4) / 100,
    hi20: Math.max(...d1.h.slice(-20)),
    lo20: Math.min(...d1.l.slice(-20)),
    buys: votes.filter((v) => v === 1).length,
    sells: votes.filter((v) => v === -1).length,
  };
}

/** How many of the last bars of each timeframe the home page chart gets. */
const CHART_BARS = 60;
const sig = (v) => Number(v.toPrecision(7));
const tail = (b, n) => b.t.slice(-n).map((t, i, all) => {
  const k = b.t.length - all.length + i;
  return [t, sig(b.o[k]), sig(b.h[k]), sig(b.l[k]), sig(b.c[k])];
});

/** Fetches one market, stores where every setting stands and returns the bars and what just changed. */
async function refreshOne(inst) {
  const px = sourceOf(inst.id);
  const [h1, d1] = await Promise.all([barsOf(inst, "H1", { px, span: 183 * DAY }), barsOf(inst, "D1", { px, span: 731 * DAY })]);
  const bars = { H1: h1, H4: toH4(h1), D1: d1 };
  lastBars.set(inst.id, bars);
  const study = summaryOf(inst.id);
  // a market that is closed (weekend, holiday) keeps its state but opens nothing new
  const open = Date.now() - h1.t.at(-1) < 3 * HOUR;
  const out = { at: now(), px, last: Number(h1.c.at(-1).toPrecision(7)), lastBar: h1.t.at(-1), open, tf: {}, view: {}, facts: null, candles: {}, chg: null };
  // what the home page draws: the last bars of each timeframe, and the move over the last 24 hours
  for (const tf of TFS) out.candles[tf] = tail(bars[tf], CHART_BARS);
  const dayAgo = h1.t.findLastIndex((t) => t <= h1.t.at(-1) - DAY);
  if (dayAgo >= 0) out.chg = Math.round((h1.c.at(-1) / h1.c[dayAgo] - 1) * 1e4) / 100;
  const found = [];
  const votes = [];
  for (const tf of TFS) {
    const b = bars[tf];
    out.tf[tf] = {};
    const good = [];
    for (const [ind, list] of Object.entries(SETTINGS)) {
      out.tf[tf][ind] = list.map((p, k) => {
        const f = lastFlip(signals(ind, p, b), b);
        const st = study?.tf?.[tf]?.ind?.[ind]?.[k];
        const w = st?.w;
        if (f && w && qualified(w)) good.push({ ind, k, p, f, y: w["1Y"], old: st.old, reg: st.reg });
        return f ? [f.side, f.t, f.p] : null;
      });
    }
    votes.push(...good.map((g) => g.f.side));
    const regime = regimeNow(b);
    // what the board shows for this timeframe: the regime, how the tested settings lean, and any signal held back
    const view = (out.view[tf] = {
      regime,
      studied: Boolean(study?.tf?.[tf]),
      good: good.length,
      buys: good.filter((g) => g.f.side === 1).length,
      sells: good.filter((g) => g.f.side === -1).length,
      held: [],
    });
    for (const side of [1, -1]) {
      const same = good.filter((g) => g.f.side === side);
      const fresh = same.filter((g) => g.f.age < FRESH[tf]);
      // something just changed, and at least 60% of the settings worth listening to agree: the rule of the direction badge
      if (!fresh.length || leanSide(view.buys, view.sells) !== side) continue;
      const a = atr(b);
      const entry = b.c.at(-1);
      if (!(a > 0) || a * 3 >= entry) continue;
      const g = gate(fresh, regime, inst.cost, open);
      if (g.why) {
        view.held.push({ side, why: g.why, checks: g.checks });
        continue;
      }
      const reasons = g.pass
        .sort((x, y) => y.y[2] - x.y[2])
        .slice(0, 4)
        .map((g) => ({ ind: g.ind, k: g.k, label: settingLabel(g.ind, g.p), trades: g.y[0], wins: g.y[1], net: g.y[2], pf: g.y[3] }));
      found.push({ px, symbol: inst.id, tf, side, entry, stop: entry - side * 1.5 * a, target: entry + side * 3 * a, reasons, agree: same.length, total: good.length, checks: g.checks });
    }
  }
  out.facts = facts(h1, d1, votes);
  return { out, found: open ? found : [], h1 };
}

const saveState = db.prepare("INSERT INTO signal_state (symbol, state, updated_at) VALUES (?, ?, ?) ON CONFLICT (symbol) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at");
const insertOpp = db.prepare(
  `INSERT OR IGNORE INTO opportunities (source, symbol, tf, side, entry, stop, target, reasons, agree, total, note_en, note_ar, status, opened_at, expires_at, checks, px)
   VALUES (@source, @symbol, @tf, @side, @entry, @stop, @target, @reasons, @agree, @total, @note_en, @note_ar, @status, @opened_at, @expires_at, @checks, @px)`,
);
const closeOpp = db.prepare("UPDATE opportunities SET status = ?, closed_at = ?, close_price = ?, result_pct = ? WHERE id = ? AND status IN ('open', 'draft')");
const sig7 = (v) => Number(v.toPrecision(7));
export const resultPct = (o, price) => Math.round(o.side * (price / o.entry - 1) * 1e4) / 100;

/**
 * Follows one open opportunity through the bars that started after it opened. When one bar touches both levels
 * there is no telling which came first, so it counts as the stop. What the price does after its time ran out is not
 * part of the trade. `step`: the length of a bar. A scalp is opened seconds after its bar began, so that bar counts for it.
 */
export function outcome(o, b, at = Date.now(), step = HOUR) {
  const opened = Date.parse(o.opened_at);
  const onBar = (t) => (step < HOUR ? Math.floor(t / step) * step : t);
  const from = onBar(opened);
  const end = onBar(Date.parse(o.expires_at));
  for (let i = 0; i < b.t.length; i++) {
    if (b.t[i] < from) continue;
    if (b.t[i] >= end) return { status: "expired", price: b.c[Math.max(0, i - 1)], t: end };
    const hitStop = o.side === 1 ? b.l[i] <= o.stop : b.h[i] >= o.stop;
    const hitTarget = o.side === 1 ? b.h[i] >= o.target : b.l[i] <= o.target;
    if (hitStop) return { status: "stop", price: o.stop, t: Math.min(end, b.t[i] + step) };
    if (hitTarget) return { status: "target", price: o.target, t: Math.min(end, b.t[i] + step) };
  }
  if (at >= end) return { status: "expired", price: b.c.at(-1), t: at };
  return null;
}

/** The source of the price a market shows on the board (its `last`). */
const pxOf = (symbol, tf = "H1") => stateOf(tf).get(symbol)?.px ?? "yahoo";
const stateOf = (tf) => (isScalp(tf) ? scalps : state);

/** How an open opportunity ended, on the prices it was made with, or null while it is open. */
async function judge(inst, o, px, bars) {
  if (isScalp(o.tf)) {
    if (o.px === px) return outcome(o, bars, Date.now(), FIVE);
    // the source changed inside the hour: wait for the old one until the trade has been over for an hour
    return Date.now() > Date.parse(o.expires_at) + HOUR ? outcome(o, await barsOf(inst, "M5", { px: o.px }), Date.now(), FIVE) : null;
  }
  if (o.px === px) return outcome(o, bars);
  if (o.px === "yahoo") return outcome(o, await barsOf(inst, "H1", { px: "yahoo", span: 183 * DAY }));
  // Orbex is silent: what we have may be missing the bar that decides it. Wait for it, but not for ever.
  return Date.now() > Date.parse(o.expires_at) + 3 * DAY ? outcome(o, await barsOf(inst, "H1", { px: "orbex", span: 183 * DAY })) : null;
}

export function createOpportunity(o, { source = "auto", status = "open" } = {}) {
  const r = insertOpp.run({
    source, status, symbol: o.symbol, tf: o.tf, side: o.side, entry: sig7(o.entry), stop: sig7(o.stop), target: sig7(o.target),
    reasons: JSON.stringify(o.reasons || []), agree: o.agree || 0, total: o.total || 0, note_en: o.note_en || "", note_ar: o.note_ar || "",
    opened_at: now(), expires_at: new Date(Date.now() + LIFE[o.tf]).toISOString(), checks: JSON.stringify(o.checks || {}),
    px: o.px ?? pxOf(o.symbol, o.tf),
  });
  return r.changes ? { ...o, id: Number(r.lastInsertRowid) } : null;
}

let running = false;
/** Markets whose price source changed in the last refresh: their signals moved without the market doing anything. */
let moved = new Set();
export const sourceMoved = (symbol) => moved.has(symbol);
let listeners = [];
/** fn(newOpportunities) runs after every refresh. */
export const onSignals = (fn) => listeners.push(fn);

function tell(list) {
  for (const fn of listeners) {
    try {
      fn(list);
    } catch (e) {
      console.error("[signals] listener", e);
    }
  }
}

/** Closes what is over among the open opportunities of a market, on fresh bars. */
async function settle(inst, px, bars, scalp) {
  for (const o of db.prepare(`SELECT * FROM opportunities WHERE symbol = ? AND ${scalp ? "" : "NOT "}${SCALP_SQL} AND status IN ('open', 'draft')`).all(inst.id)) {
    const r = await judge(inst, o, px, bars).catch(() => null);
    // a draft nobody approved just goes away: it was never shown, so it isn't part of the record
    if (r) closeOpp.run(o.status === "draft" ? "hidden" : r.status, new Date(r.t).toISOString(), sig7(r.price), resultPct(o, r.price), o.id);
  }
  settleReached(inst.id, bars.t.at(-1), scalp);
}
/** Opportunities waiting for the team. */
function askTeam(drafts) {
  if (!drafts.length) return;
  notifyAdmin({
    type: "opportunity", site: "trading", link: "/admin?tab=opportunities",
    title: drafts.length === 1 ? "An opportunity is waiting for you" : `${drafts.length} opportunities are waiting for you`,
    body: drafts.slice(0, 4).map((o) => `${o.symbol} ${o.tf} ${o.side === 1 ? "buy" : "sell"}`).join(", "),
  });
}

/** One pass over every market. A market that can't be fetched keeps its last state. */
export async function refreshSignals() {
  if (running) return false;
  running = true;
  moved = new Set();
  const created = [];
  const drafts = [];
  const review = getSettings().opps_mode === "review";
  try {
    for (const inst of INSTRUMENTS) {
      try {
        const { out, found, h1 } = await refreshOne(inst);
        if (state.has(inst.id) && pxOf(inst.id) !== out.px) moved.add(inst.id);
        state.set(inst.id, out);
        saveState.run(inst.id, JSON.stringify(out), out.at);
        await settle(inst, out.px, h1, false);
        for (const f of found) {
          // the market turned: the opposite opportunity on the same timeframe is over
          for (const o of db.prepare("SELECT * FROM opportunities WHERE symbol = ? AND tf = ? AND side = ? AND source = 'auto' AND status IN ('open', 'draft')").all(f.symbol, f.tf, -f.side))
{
            // its result is measured on its own prices
            const p = o.px === f.px ? f.entry : await studyPrice(o.symbol, o.px).catch(() => null);
            if (p) closeOpp.run(o.status === "draft" ? "hidden" : "closed", now(), sig7(p), resultPct(o, p), o.id);
          }
          // the same setup isn't opened again while its signal is still "fresh"
          const recent = db.prepare("SELECT 1 FROM opportunities WHERE symbol = ? AND tf = ? AND side = ? AND opened_at > ?").get(f.symbol, f.tf, f.side, new Date(Date.now() - { H1: 3 * HOUR, H4: 8 * HOUR, D1: 2 * DAY }[f.tf]).toISOString());
          if (recent) continue;
          const o = createOpportunity(f, { status: review ? "draft" : "open" });
          if (o) (review ? drafts : created).push(o);
        }
      } catch (e) {
        console.error(`[signals] ${inst.id}:`, String(e?.message || e).slice(0, 200));
      }
    }
  } finally {
    running = false;
  }
  askTeam(drafts);
  tell(created);
  await announce(created);
  return true;
}

// ---------- scalping ----------
const MIN = 60_000;
const FIVE = 5 * MIN;
/** No new scalp this close to an important US release: the price can jump past a stop. */
const NEWS_MS = 30 * MIN;
/** Seconds after a candle closes before we read it: the sender needs a moment. */
const SETTLE_MS = 40_000;
/** A market nothing passed on is only read for its chart and state, so Yahoo isn't asked every 5 minutes for it. */
const IDLE_MS = 30 * MIN;
const saveScalps = db.prepare("INSERT INTO scalp_state (symbol, state, updated_at) VALUES (?, ?, ?) ON CONFLICT (symbol) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at");
const openScalp = db.prepare(`SELECT 1 FROM opportunities WHERE symbol = ? AND ${SCALP_SQL} AND status IN ('open', 'draft') LIMIT 1`);
/** One scalp per market an hour: that is as long as one can live, so two never run side by side. */
const recentScalp = db.prepare(`SELECT 1 FROM opportunities WHERE symbol = ? AND ${SCALP_SQL} AND opened_at > ? LIMIT 1`);
export const scalpsUpdatedAt = () => db.prepare("SELECT MAX(updated_at) AS at FROM scalp_state").get().at;

/** What the scalping style says about one market on its last closed candles, and the trade it opens, if any. */
export function scalpCheck(inst, px, m5, { at = Date.now(), news = false } = {}) {
  const bars = { M5: m5, M15: toM15(m5) };
  const ended = m5.t.at(-1) + FIVE;
  const open = at - ended < 20 * MIN;
  const last = sig7(m5.c.at(-1));
  const out = { at: new Date(at).toISOString(), px, last, lastBar: m5.t.at(-1), open, tf: {}, view: {}, candles: {}, chg: null };
  const dayAgo = m5.t.findLastIndex((t) => t <= m5.t.at(-1) - DAY);
  if (dayAgo >= 0) out.chg = Math.round((m5.c.at(-1) / m5.c[dayAgo] - 1) * 1e4) / 100;
  const found = [];
  for (const tf of SCALP_TFS) {
    const b = bars[tf];
    out.candles[tf] = tail(b, CHART_BARS);
    const study = scalpStudyOf(inst.id, tf);
    const good = [];
    out.tf[tf] = {};
    for (const g of study?.good ?? []) {
      const f = lastFlip(signals(g.ind, g.p, b), b);
      if (!f) continue;
      (out.tf[tf][g.ind] ||= {})[g.k] = [f.side, f.t, f.p];
      good.push({ ...g, f });
    }
    const count = (side) => good.filter((g) => g.f.side === side).length;
    const regime = regimeNow(b);
    const view = (out.view[tf] = { regime, studied: Boolean(study), good: good.length, buys: count(1), sells: count(-1), held: [] });
    const side = leanSide(view.buys, view.sells);
    const fresh = good.filter((g) => g.f.side === side && g.f.age === 0);
    // the signal's own candle closed just now: a scalp can't wait, and prices that come late are no use for it
    const late = at - (b.t.at(-1) + (tf === "M5" ? FIVE : 3 * FIVE)) > 6 * MIN;
    if (!side || !fresh.length || late) continue;
    const a = adx(b).atr.at(-1);
    const entry = b.c.at(-1);
    if (!(a > 0) || a * 3 >= entry) continue;
    const target = entry + side * 3 * a;
    const g = gate(fresh, regime, inst.cost, open);
    const checks = { ...g.checks, scalp: true, costs: costFits(inst.cost, entry, target) };
    const why = g.why ?? (checks.costs ? (news ? "news" : null) : "costs");
    if (why) {
      view.held.push({ side, why, checks });
      continue;
    }
    const reasons = g.pass
      .sort((x, y) => y.y[2] - x.y[2])
      .slice(0, 4)
      .map((x) => ({ ind: x.ind, k: x.k, label: settingLabel(x.ind, x.p), trades: x.y[0], wins: x.y[1], net: x.y[2], pf: x.y[3] }));
    found.push({ px, symbol: inst.id, tf, side, entry, stop: entry - side * 1.5 * a, target, reasons, agree: count(side), total: good.length, checks });
  }
  return { out, found };
}

let scalping = false;
/** One scalping pass: closes what is over, then opens at most one trade per market. */
export async function refreshScalps() {
  if (scalping) return false;
  scalping = true;
  const created = [];
  const drafts = [];
  const review = getSettings().opps_mode === "review";
  try {
    const news = usNewsNear(NEWS_MS);
    for (const inst of INSTRUMENTS) {
      try {
        const px = sourceOf(inst.id);
        const had = scalps.get(inst.id);
        const live = SCALP_TFS.some((tf) => scalpStudyOf(inst.id, tf)?.good.length) || openScalp.get(inst.id);
        if (px === "yahoo" && !live && had && Date.now() - Date.parse(had.at) < IDLE_MS) continue;
        const m5 = await barsOf(inst, "M5", { px, span: 14 * DAY });
        await settle(inst, px, m5, true);
        const { out, found } = scalpCheck(inst, px, m5, { news });
        scalps.set(inst.id, out);
        saveScalps.run(inst.id, JSON.stringify(out), out.at);
        if (!found.length || recentScalp.get(inst.id, new Date(Date.now() - SCALP_LIFE).toISOString())) continue;
        const o = createOpportunity(found[0], { status: review ? "draft" : "open" });
        if (o) (review ? drafts : created).push(o);
      } catch (e) {
        console.error(`[scalps] ${inst.id}:`, String(e?.message || e).slice(0, 200));
      }
    }
  } finally {
    scalping = false;
  }
  askTeam(drafts);
  // only the people who asked for scalps on a market hear about them: no push to everybody for a trade this short
  if (created.length) tell(created);
  return true;
}
/** Runs after every 5-minute candle. INDICATOR_STUDY=off turns it off too. */
export function startScalps() {
  if (process.env.INDICATOR_STUDY === "off") return;
  let done = 0;
  const check = () => {
    const slot = Math.floor((Date.now() - SETTLE_MS) / FIVE);
    if (slot === done) return;
    done = slot;
    refreshScalps().catch((e) => console.error("[scalps]", e));
  };
  setTimeout(check, 50_000).unref();
  setInterval(check, 20_000).unref();
}

const PUSH_MAX_PER_DAY = 3;
/** One push per refresh to visitors who follow "Opportunities", at most three a day. */
export async function announce(list) {
  if (!list.length || getSettings().feature_opportunities === "0" || process.env.MARKET_ALERTS === "off") return;
  const since = new Date(Date.now() - DAY).toISOString();
  if (db.prepare("SELECT COUNT(*) AS n FROM broadcasts WHERE kind = 'opportunity' AND created_at >= ?").get(since).n >= PUSH_MAX_PER_DAY) return;
  const o = [...list].sort((a, b) => b.agree - a.agree)[0];
  const buy = o.side === 1;
  const more = list.length - 1;
  await deliver({
    site: "trading", topic: "opportunities", kind: "opportunity", ref: String(o.id), url: `/opportunities#o${o.id}`, tag: `aq-opp-${o.id}`,
    title_en: `New ${buy ? "buy" : "sell"} setup: ${o.symbol} (${o.tf})`,
    title_ar: `فرصة ${buy ? "شراء" : "بيع"} جديدة: ${o.symbol} (${o.tf})`,
    body_en: `${more ? `And ${more} more. ` : ""}See the reasons and the levels before you decide. Not investment advice.`,
    body_ar: `${more ? `و${more} غيرها. ` : ""}شوف الأسباب والمستويات قبل ما تقرّر. هاد مو نصيحة استثمارية.`,
  });
}

/** Runs shortly after every full hour, when the last hourly bar is closed. INDICATOR_STUDY=off turns it off too. */
export function startSignals() {
  if (process.env.INDICATOR_STUDY === "off") return;
  let lastHour = signalsUpdatedAt()?.slice(0, 13) ?? "";
  const check = () => {
    const d = new Date();
    const hour = d.toISOString().slice(0, 13);
    // the evidence comes from the study: wait for its first run
    if (hour === lastHour || d.getUTCMinutes() < 3 || !db.prepare("SELECT 1 FROM indicator_study LIMIT 1").get()) return;
    lastHour = hour;
    refreshSignals().catch((e) => console.error("[signals]", e));
  };
  setTimeout(check, 60_000).unref();
  setInterval(check, 2 * 60_000).unref();
}

// ---------- prices ----------
const CRYPTO = { BTCUSD: "BTCUSDT", ETHUSD: "ETHUSDT" };
const getJson = async (url) => {
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; AlgoQuant/1.0)" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
};
const yahooCache = new Map();
/** The latest price from one source (`px` of an opportunity). At most one request a minute per market to Yahoo. */
export async function studyPrice(symbol, px = pxOf(symbol)) {
  if (px === "orbex") {
    const live = orbexPriceOf(symbol);
    if (!live) throw new Error("no price");
    return live;
  }
  const hit = yahooCache.get(symbol);
  if (hit && Date.now() - hit.at < 60_000) return hit.p;
  const inst = INSTRUMENTS.find((i) => i.id === symbol);
  const j = await getJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(inst.y)}?interval=1m&range=1d`);
  const p = Number(j?.chart?.result?.[0]?.meta?.regularMarketPrice);
  if (!(p > 0)) throw new Error("no price");
  yahooCache.set(symbol, { p, at: Date.now() });
  return p;
}
/** Prices as the live board shows them: Orbex, else spot gold and silver, Binance crypto, Yahoo for the rest. Missing ones are left out. */
export async function livePrices(symbols) {
  const out = {};
  await Promise.all(
    symbols.map(async (s) => {
      try {
        if (s === "XAUUSD" || s === "XAGUSD") out[s] = metalPrice(s.slice(0, 3));
        else if (CRYPTO[s]) out[s] = orbexPriceOf(s) ?? Number((await getJson(`https://data-api.binance.vision/api/v3/ticker/price?symbol=${CRYPTO[s]}`)).price);
        else out[s] = quotePrice(s) ?? (await studyPrice(s));
      } catch {
        /* next pass */
      }
    }),
  );
  return out;
}

// ---------- a level reached between two hourly checks ----------
/** id of an open opportunity -> { hit: "stop" | "target", at }. Only shown: the hourly check still closes it and writes the result. */
const reached = new Map();
/** The level a price is at or past, or null. */
export const levelHit = (o, p) => (o.side * (p - o.stop) <= 0 ? "stop" : o.side * (p - o.target) >= 0 ? "target" : null);
/** Marks every open opportunity whose price got to its stop or target, each on its own price source. The first level reached stays. */
export async function watchLevels(priceOf = studyPrice) {
  const open = db.prepare("SELECT id, symbol, side, stop, target, px FROM opportunities WHERE status = 'open'").all();
  const ids = new Set(open.map((o) => o.id));
  for (const id of reached.keys()) if (!ids.has(id)) reached.delete(id);
  await Promise.all(
    open.map(async (o) => {
      if (reached.has(o.id)) return;
      const p = await priceOf(o.symbol, o.px).catch(() => null);
      const hit = p > 0 ? levelHit(o, p) : null;
      if (hit) reached.set(o.id, { hit, at: Date.now() });
    }),
  );
}
/** After a check of one market: a mark from an hour that check has read, on a trade it left open, was a price its bars don't have. */
function settleReached(symbol, lastBar, scalp) {
  for (const { id } of db.prepare(`SELECT id FROM opportunities WHERE symbol = ? AND ${scalp ? "" : "NOT "}${SCALP_SQL} AND status = 'open'`).all(symbol)) if (reached.get(id)?.at < lastBar) reached.delete(id);
}
export function startLevels() {
  let busy = false;
  const look = async () => {
    if (busy) return;
    busy = true;
    await watchLevels().catch((e) => console.error("[signals] levels", e));
    busy = false;
  };
  setTimeout(look, 10_000).unref();
  setInterval(look, 15_000).unref();
}

// ---------- routes ----------
const publicOpp = (o) => ({
  id: o.id, source: o.source, symbol: o.symbol, tf: o.tf, side: o.side, entry: o.entry, stop: o.stop, target: o.target, reasons: JSON.parse(o.reasons),
  agree: o.agree, total: o.total, note_en: o.note_en, note_ar: o.note_ar, status: o.status, openedAt: o.opened_at, expiresAt: o.expires_at,
  closedAt: o.closed_at, closePrice: o.close_price, result: o.status === "open" ? null : o.result_pct,
  last: o.px === pxOf(o.symbol, o.tf) ? (stateOf(o.tf).get(o.symbol)?.last ?? null) : null, checks: JSON.parse(o.checks || "{}"),
  reached: o.status === "open" ? (reached.get(o.id)?.hit ?? null) : null,
});

/** Scalping reads the 5 and 15-minute charts; day trading the hourly one; longer trades read the 4-hour and daily ones (the daily gives the regime). */
export const MODES = { scalp: SCALP_TFS, day: ["H1"], swing: ["H4", "D1"] };
const modeOf = (tf) => Object.keys(MODES).find((m) => MODES[m].includes(tf));
/** Is there an open trade on this market in the style of this chart? */
export const tradeOpen = (symbol, tf) => (MODES[modeOf(tf)] ?? []).some((x) => db.prepare("SELECT 1 FROM opportunities WHERE symbol = ? AND tf = ? AND status = 'open' LIMIT 1").get(symbol, x));
const STALE_MS = 3 * HOUR;

/**
 * One row per market for a trading style: BUY or SELL with levels when an opportunity is open, WAIT with the reason
 * when there is nothing to act on or a signal was held back, DATA when the data or the study isn't there.
 */
export function boardView(mode) {
  const tfs = MODES[mode];
  const open = db.prepare("SELECT * FROM opportunities WHERE status = 'open' ORDER BY id DESC").all().map(publicOpp);
  return {
    mode,
    tfs,
    updatedAt: mode === "scalp" ? scalpsUpdatedAt() : signalsUpdatedAt(),
    rows: INSTRUMENTS.map(({ id, cost }) => {
      const s = stateOf(tfs[0]).get(id);
      const opp = open.find((o) => o.symbol === id && tfs.includes(o.tf)) || null;
      const views = tfs.map((tf) => ({ tf, ...(s?.view?.[tf] || {}) }));
      // the state shown next to a trade is the one of the chart that trade was read from
      const main = views.find((v) => v.tf === opp?.tf) ?? views.at(-1);
      // "unavailable": we couldn't fetch it lately; "closed": fetched fine, but the market isn't trading
      const dataStatus = !s ? "unavailable" : Date.now() - Date.parse(s.at) > STALE_MS ? "stale" : s.open === false ? "closed" : "ready";
      const good = views.reduce((n, v) => n + (v.good || 0), 0);
      const held = views.flatMap((v) => (v.held || []).map((h) => ({ ...h, tf: v.tf })));
      let signal = "WAIT";
      let why = "quiet";
      if (opp) (signal = opp.side === 1 ? "BUY" : "SELL"), (why = null);
      else if (dataStatus === "unavailable" || dataStatus === "stale") (signal = "DATA"), (why = dataStatus);
      else if (!views.some((v) => v.studied)) (signal = "DATA"), (why = "study");
      // for a scalp that is the usual answer, not a lack of data
      else if (!good && mode === "scalp") why = "scalp_none";
      else if (!good) (signal = "DATA"), (why = "nothing");
      else if (held.length) why = held[0].why;
      else if (dataStatus === "closed") why = "closed";
      return {
        id,
        asOf: s?.at ?? null,
        lastBar: s?.lastBar ?? null,
        last: s?.last ?? null,
        dataStatus,
        chg: s?.chg ?? null,
        spark: (s?.candles?.[tfs[0]] || s?.candles?.H1 || []).slice(-24).map((x) => x[4]),
        signal,
        why,
        cost: Math.round(cost * 1e5) / 1e3,
        regime: main?.regime ?? null,
        tfs: views.map((v) => ({ tf: v.tf, regime: v.regime ?? null, good: v.good ?? 0, buys: v.buys ?? 0, sells: v.sells ?? 0 })),
        held,
        opp,
      };
    }),
  };
}

/** Which way the tested settings of a market point: 1 or -1 when at least 60% agree, 0 when they are split. */
export const leanSide = (buys, sells) => {
  const n = buys + sells;
  return n && Math.max(buys, sells) / n >= 0.6 ? (buys > sells ? 1 : -1) : 0;
};

/** The settings worth listening to on one market and the timeframes of one style, with the side and price of their last signal. */
function leanOf(symbol, tfs) {
  const study = summaryOf(symbol);
  const all = [];
  for (const tf of tfs.filter(isScalp))
    for (const g of scalpStudyOf(symbol, tf)?.good ?? []) {
      const f = scalps.get(symbol)?.tf?.[tf]?.[g.ind]?.[g.k];
      if (f) all.push({ ind: g.ind, label: settingLabel(g.ind, g.p), tf, side: f[0], t: f[1], p: f[2], net: g.y[2] });
    }
  for (const tf of tfs.filter((x) => !isScalp(x)))
    for (const [ind, list] of Object.entries(SETTINGS))
      list.forEach((p, k) => {
        const f = flipOf(symbol, tf, ind, k);
        const w = study?.tf?.[tf]?.ind?.[ind]?.[k]?.w;
        if (f && w && qualified(w)) all.push({ ind, label: settingLabel(ind, p), tf, ...f, net: w["1Y"][2] });
      });
  const count = (list, side) => list.filter((x) => x.side === side).length;
  const buys = count(all, 1);
  const sells = count(all, -1);
  const side = leanSide(buys, sells);
  const best = all.sort((a, b) => b.net - a.net).map(({ net: _net, ...x }) => x);
  const top = side ? best.filter((x) => x.side === side).slice(0, 5) : [1, -1].flatMap((s) => best.filter((x) => x.side === s).slice(0, 3));
  return { side, buys, sells, tfs: tfs.map((tf) => ({ tf, buys: count(all.filter((x) => x.tf === tf), 1), sells: count(all.filter((x) => x.tf === tf), -1) })), top };
}

/**
 * The short answer for one trading style, one row per market: its published opportunity, and where the tested indicators
 * of that style point. Styles are never mixed: each reads its own charts, so they can honestly disagree. A market has one
 * answer, its newest opportunity; an older one in the same style is in `more`. A draft waiting for approval is never in it.
 */
function summaryRows(mode, open) {
  const rows = boardView(mode).rows.map((r) => {
    const known = r.dataStatus === "ready" || r.dataStatus === "closed";
    const lean = known ? leanOf(r.id, MODES[mode]) : { side: 0, buys: 0, sells: 0, tfs: [], top: [] };
    const opps = open.filter((o) => o.symbol === r.id && MODES[mode].includes(o.tf));
    return { id: r.id, last: r.last, dataStatus: r.dataStatus, why: r.why ?? "quiet", opps: opps.slice(0, 1), more: opps.slice(1), lean };
  });
  return rows.sort((a, b) => b.opps.length - a.opps.length);
}
export function summaryView() {
  const open = db.prepare("SELECT * FROM opportunities WHERE status = 'open' ORDER BY id DESC").all().map(publicOpp);
  return { updatedAt: signalsUpdatedAt(), scalpAt: scalpsUpdatedAt(), ...Object.fromEntries(Object.keys(MODES).map((mode) => [mode, summaryRows(mode, open)])) };
}

/** How one style's tested indicators stand on a market, from the last hourly check. */
export function styleVotes(symbol, mode) {
  const sum = (k) => MODES[mode].reduce((n, tf) => n + (stateOf(tf).get(symbol)?.view?.[tf]?.[k] ?? 0), 0);
  const [buys, sells] = [sum("buys"), sum("sells")];
  return { buys, sells, leaning: { 1: "up", "-1": "down", 0: "mixed" }[leanSide(buys, sells)] };
}

export function opportunitiesView() {
  const open = db.prepare("SELECT * FROM opportunities WHERE status = 'open' ORDER BY id DESC LIMIT 60").all().map(publicOpp);
  // the record and the closed list are kept per style: the page only ever shows one
  const inStyle = (mode) => `tf IN (${MODES[mode].map((tf) => `'${tf}'`).join(", ")})`;
  const past = Object.keys(MODES)
    .flatMap((mode) => db.prepare(`SELECT * FROM opportunities WHERE status IN ('target', 'stop', 'expired', 'closed') AND ${inStyle(mode)} ORDER BY closed_at DESC LIMIT 30`).all())
    .sort((a, b) => (a.closed_at < b.closed_at ? 1 : -1))
    .map(publicOpp);
  const recordOf = (where) => db
    .prepare(
      `SELECT COUNT(*) AS n, COALESCE(SUM(status = 'target'), 0) AS target, COALESCE(SUM(status = 'stop'), 0) AS stop,
         COALESCE(SUM(result_pct > 0), 0) AS wins, ROUND(COALESCE(SUM(result_pct), 0), 2) AS net
       FROM opportunities WHERE status IN ('target', 'stop', 'expired', 'closed') AND closed_at >= ? AND ${where}`,
    )
    .get(new Date(Date.now() - 90 * DAY).toISOString());
  const records = Object.fromEntries(Object.keys(MODES).map((mode) => [mode, recordOf(inStyle(mode))]));
  // "record" is what a page opened before the styles were split still reads
  return { open, past, records, record: recordOf("1"), updatedAt: signalsUpdatedAt() };
}

/**
 * An open opportunity for a visitor whose free trial is over: the market, the direction and the reasons stay, the
 * levels go. Closed ones keep theirs: the record is what earns the trust.
 */
const lockOpp = (o) => ({ ...o, entry: null, stop: null, target: null, locked: true });

export function addSignalRoutes(app, { tooMany, accessOf = () => ({ full: true }) }) {
  app.get("/api/opportunities", (c) => {
    if (tooMany(c)) return c.json({ error: "slow down" }, 429);
    c.header("Cache-Control", "no-store");
    const v = opportunitiesView();
    const access = accessOf(c);
    return c.json(access.full ? { ...v, access } : { ...v, open: v.open.map(lockOpp), access });
  });
  app.get("/api/summary", (c) => {
    if (tooMany(c)) return c.json({ error: "slow down" }, 429);
    c.header("Cache-Control", "no-store");
    const v = summaryView();
    const lock = (rows) => (accessOf(c).full ? rows : rows.map((r) => {
      // a trade opens at the price of an indicator's signal: next to locked levels that price would give the entry away
      const lean = r.opps.length ? { ...r.lean, top: r.lean.top.map((x) => ({ ...x, p: null })) } : r.lean;
      return { ...r, lean, opps: r.opps.map(lockOpp), more: r.more.map(lockOpp) };
    }));
    const styles = Object.fromEntries(Object.keys(MODES).map((mode) => [mode, lock(v[mode])]));
    // "rows" is what a page opened before the styles were split still reads
    return c.json({ updatedAt: v.updatedAt, scalpAt: v.scalpAt, ...styles, rows: styles.day });
  });
  app.get("/api/board/candles/:symbol", (c) => {
    if (tooMany(c)) return c.json({ error: "slow down" }, 429);
    const tf = modeOf(c.req.query("tf")) ? c.req.query("tf") : "H1";
    const s = stateOf(tf).get(c.req.param("symbol"));
    if (!s) return c.json({ error: "unknown market" }, 404);
    c.header("Cache-Control", "no-store");
    return c.json({ symbol: c.req.param("symbol"), tf, candles: s.candles?.[tf] || [] });
  });
  app.get("/api/board", (c) => {
    if (tooMany(c)) return c.json({ error: "slow down" }, 429);
    const mode = Object.hasOwn(MODES, c.req.query("mode") ?? "") ? c.req.query("mode") : "day";
    c.header("Cache-Control", "no-store");
    const v = boardView(mode);
    const access = accessOf(c);
    return c.json(access.full ? { ...v, access } : { ...v, rows: v.rows.map((r) => (r.opp ? { ...r, opp: lockOpp(r.opp) } : r)), access });
  });
}

export function addSignalAdminRoutes(admin, { audit, clean }) {
  admin.get("/opportunities", (c) =>
    c.json({
      items: db.prepare("SELECT * FROM opportunities ORDER BY status = 'draft' DESC, status = 'open' DESC, id DESC LIMIT 200").all().map((o) => ({ ...o, reasons: JSON.parse(o.reasons), last: state.get(o.symbol)?.last ?? null })),
      markets: INSTRUMENTS.map((i) => ({ id: i.id, last: state.get(i.id)?.last ?? null })),
      updatedAt: signalsUpdatedAt(),
      running,
    }),
  );
  admin.post("/opportunities/refresh", (c) => {
    if (running) return c.json({ error: "Already checking the markets." }, 409);
    refreshSignals().catch((e) => console.error("[signals]", e));
    audit(c, "opportunities.refresh");
    return c.json({ ok: true });
  });
  admin.post("/opportunities", async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const o = { symbol: b.symbol, tf: b.tf, side: b.side === "sell" ? -1 : 1, entry: Number(b.entry), stop: Number(b.stop), target: Number(b.target), note_en: clean(b.note_en, 600), note_ar: clean(b.note_ar, 600) };
    if (!INSTRUMENTS.some((i) => i.id === o.symbol) || !TFS.includes(o.tf)) return c.json({ error: "Choose a market and a timeframe." }, 400);
    if (![o.entry, o.stop, o.target].every((v) => v > 0)) return c.json({ error: "Entry, stop and target must be prices above 0." }, 400);
    if (!(o.side * (o.target - o.entry) > 0 && o.side * (o.entry - o.stop) > 0))
      return c.json({ error: o.side === 1 ? "For a buy: stop below the entry, target above it." : "For a sell: stop above the entry, target below it." }, 400);
    const made = createOpportunity(o, { source: "admin" });
    if (!made) return c.json({ error: "There is already an open opportunity on this market, timeframe and side. Close it first." }, 409);
    audit(c, "opportunity.create", `${o.symbol} ${o.tf} ${o.side === 1 ? "buy" : "sell"}`);
    if (b.notify) announce([made]).catch((e) => console.error("[signals] announce", e));
    return c.json({ ok: true, id: made.id });
  });
  admin.patch("/opportunities/:id", async (c) => {
    const o = db.prepare("SELECT * FROM opportunities WHERE id = ?").get(Number(c.req.param("id")));
    if (!o) return c.json({ error: "not found" }, 404);
    const b = await c.req.json().catch(() => ({}));
    if (b.action === "publish" && o.status === "draft") {
      db.prepare("UPDATE opportunities SET status = 'open' WHERE id = ?").run(o.id);
      tell([o]);
      if (!isScalp(o.tf)) announce([o]).catch((e) => console.error("[signals] announce", e));
    } else if (b.action === "close" && o.status === "open") {
      const p = (o.px === pxOf(o.symbol, o.tf) ? stateOf(o.tf).get(o.symbol)?.last : await studyPrice(o.symbol, o.px).catch(() => null)) ?? null;
      if (!p) return c.json({ error: "There is no price for this market right now. Try again in a minute." }, 503);
      closeOpp.run("closed", now(), p, resultPct(o, p), o.id);
    } else if (b.action === "discard" && o.status === "draft") db.prepare("UPDATE opportunities SET status = 'hidden', closed_at = ? WHERE id = ?").run(now(), o.id);
    else if (b.action === "note") db.prepare("UPDATE opportunities SET note_en = ?, note_ar = ? WHERE id = ?").run(clean(b.note_en, 600), clean(b.note_ar, 600), o.id);
    else return c.json({ error: "That can't be done in its current state." }, 400);
    audit(c, `opportunity.${b.action}`, `${o.symbol} ${o.tf} #${o.id}`);
    return c.json({ ok: true });
  });
}
