// Years of price history from our own MT5 at Orbex, for the indicator tests, "Best numbers" and the opportunities.
//
// The sender (mt5/AlgoQuantFeed.mq5) uploads each market once and keeps the last bars current. They live in their own
// file, DATA_DIR/prices.db: it can always be uploaded again, so it stays out of the daily backups.
// A market Orbex hasn't sent (or has stopped sending) uses Yahoo Finance. The two don't quote the same price for gold,
// silver and oil (spot and futures), so everything that remembers a price also remembers its source, `px`.
import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { toH4, yahoo } from "./indicators.mjs";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const STEP = { M5: 5 * MIN, M15: 15 * MIN, M30: 30 * MIN, H1: HOUR, H4: 4 * HOUR, D1: DAY };
/** What is stored, and how far back the tests look. M15 and M30 are built from M5, H4 from H1. */
const SPAN = { M5: 84 * DAY, H1: 1096 * DAY, D1: 3653 * DAY };
export const HISTORY_TFS = Object.keys(SPAN);
/** No news from the sender for this long: work with Yahoo until it is back. */
const SILENT_MS = 6 * HOUR;
/** The newest hourly bar may be this old: a long holiday weekend. Older means Orbex isn't trading the market. */
const OLD_MS = 5 * DAY;
/** The longest a market is ever shut is four days (Christmas and New Year weekends). A longer silence is a missing piece. */
const HOLE_MS = 5 * DAY;
const YAHOO = { M5: ["5m", "60d"], M15: ["15m", "60d"], M30: ["30m", "60d"], H1: ["1h", "730d"], D1: ["1d", "10y"] };

let store = null;
/** Opened on first use, so a test that never touches it leaves no file behind. */
function open() {
  if (store) return store;
  const dir = process.env.DATA_DIR || "./data";
  mkdirSync(dir, { recursive: true });
  const db = new Database(join(dir, "prices.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("synchronous = NORMAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS bars (
      symbol TEXT NOT NULL, tf TEXT NOT NULL, t INTEGER NOT NULL, o REAL NOT NULL, h REAL NOT NULL, l REAL NOT NULL, c REAL NOT NULL,
      PRIMARY KEY (symbol, tf, t)
    ) WITHOUT ROWID;
    -- charts whose whole history has arrived, with no hole since
    CREATE TABLE IF NOT EXISTS complete (symbol TEXT NOT NULL, tf TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (symbol, tf)) WITHOUT ROWID;
  `);
  store = {
    db,
    put: db.prepare(`INSERT INTO bars VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT DO UPDATE SET o = excluded.o, h = excluded.h, l = excluded.l, c = excluded.c
      WHERE o <> excluded.o OR h <> excluded.h OR l <> excluded.l OR c <> excluded.c`),
    last: db.prepare("SELECT max(t) AS t FROM bars WHERE symbol = ? AND tf = ?"),
    read: db.prepare("SELECT t, o, h, l, c FROM bars WHERE symbol = ? AND tf = ? AND t >= ? ORDER BY t"),
    full: db.prepare("INSERT OR REPLACE INTO complete VALUES (?, ?, ?)"),
    hole: db.prepare("DELETE FROM complete WHERE symbol = ? AND tf = ?"),
    prune: db.prepare("DELETE FROM bars WHERE tf = ? AND t < ?"),
    widest: db.prepare("SELECT max(t - before) AS ms FROM (SELECT t, lag(t) OVER (ORDER BY t) AS before FROM bars WHERE symbol = ? AND tf = ? AND t >= ?)"),
    complete: new Map(),
  };
  for (const r of db.prepare("SELECT * FROM complete").all())
    if (hasHole(r.symbol, r.tf)) store.hole.run(r.symbol, r.tf);
    else store.complete.set(`${r.symbol}|${r.tf}`, r.at);
  return store;
}

/** While a new version of the site goes live, a piece of the upload can land on the old copy of the server and be lost. */
const hasHole = (symbol, tf) => store.widest.get(symbol, tf, Date.now() - SPAN[tf]).ms > HOLE_MS;

/** Study market -> when the sender last wrote about it. In memory: after a restart it is known again within seconds. */
const heard = new Map();

const write = (symbol, tf, rows) => {
  const s = open();
  s.db.transaction(() => rows.forEach((r) => s.put.run(symbol, tf, ...r)))();
};

/** Bars that came with the live prices: a chart's last 300 (`whole`) or its last three. */
export function keepBars(symbol, tf, rows, whole) {
  if (!SPAN[tf] || !rows.length) return;
  heard.set(symbol, Date.now());
  const s = open();
  const last = s.last.get(symbol, tf).t;
  if (last === null || Math.min(...rows.map((r) => r[0])) > last) {
    // three bars after a break would leave a hole; the 300 that follow usually cover it
    if (!whole) return;
    if (s.complete.delete(`${symbol}|${tf}`)) s.hole.run(symbol, tf);
  }
  write(symbol, tf, rows);
}
/** A piece of the full history. */
export const keepHistory = (symbol, tf, rows) => SPAN[tf] && rows.length && write(symbol, tf, rows);
/** The sender has uploaded all of it. With a hole in it, it stays wanted and is sent again. */
export function historyDone(symbol, tf) {
  const s = open();
  if (!SPAN[tf] || s.last.get(symbol, tf).t === null) return;
  if (hasHole(symbol, tf)) return console.error(`[history] ${symbol} ${tf} arrived with a hole: waiting for it again`);
  const at = new Date().toISOString();
  s.full.run(symbol, tf, at);
  s.complete.set(`${symbol}|${tf}`, at);
  s.prune.run(tf, Date.now() - SPAN[tf] - 30 * DAY);
}
const complete = (symbol) => HISTORY_TFS.every((tf) => open().complete.has(`${symbol}|${tf}`));
/** When the last piece of a market's history was in place. Tests older than that ran on something else. */
export const completeSince = (symbol) => HISTORY_TFS.map((tf) => open().complete.get(`${symbol}|${tf}`) ?? "").sort().at(-1);
/** Is the history of a market that is being sent still missing? */
export const historyMissing = () => [...heard.keys()].some((s) => !complete(s));

/** Where the tests and the opportunities of a market get their prices now: "orbex" or "yahoo". */
export function sourceOf(symbol) {
  if (Date.now() - (heard.get(symbol) ?? 0) > SILENT_MS || !complete(symbol)) return "yahoo";
  return Date.now() - open().last.get(symbol, "H1").t < OLD_MS ? "orbex" : "yahoo";
}

const columns = (rows) => ({ t: rows.map((r) => r.t), o: rows.map((r) => r.o), h: rows.map((r) => r.h), l: rows.map((r) => r.l), c: rows.map((r) => r.c) });
/** 5-minute bars -> 15 or 30-minute ones. */
function grouped(b, step) {
  const rows = [];
  b.t.forEach((time, i) => {
    const t = Math.floor(time / step) * step;
    const last = rows.at(-1);
    if (last?.t === t) (last.h = Math.max(last.h, b.h[i])), (last.l = Math.min(last.l, b.l[i])), (last.c = b.c[i]);
    else rows.push({ t, o: b.o[i], h: b.h[i], l: b.l[i], c: b.c[i] });
  });
  return columns(rows);
}
/** The closed 15-minute candles inside closed 5-minute ones. */
export const toM15 = (b) => closed(grouped(b, STEP.M15), STEP.M15);
/** Without the bar that is still forming. */
function closed(b, step) {
  let n = b.t.length;
  while (n && b.t[n - 1] + step > Date.now()) n--;
  return n === b.t.length ? b : columns(b.t.slice(0, n).map((t, i) => ({ t, o: b.o[i], h: b.h[i], l: b.l[i], c: b.c[i] })));
}

/**
 * Closed bars of one market: { t, o, h, l, c } arrays, oldest first. `px` picks the source, `span` how far back.
 * H4 comes with the block that is forming, as the tests have always had it.
 */
export async function barsOf(inst, tf, { px = sourceOf(inst.id), span } = {}) {
  if (tf === "H4") return toH4(await barsOf(inst, "H1", { px, span }));
  if (px === "yahoo") return yahoo(inst.y, YAHOO[tf][0], span && span <= 183 * DAY && tf === "H1" ? "6mo" : YAHOO[tf][1], STEP[tf]);
  const from = tf === "M15" || tf === "M30" ? "M5" : tf;
  const rows = columns(open().read.all(inst.id, from, Date.now() - Math.min(span ?? Infinity, SPAN[from])));
  const b = closed(from === tf ? rows : grouped(rows, STEP[tf]), STEP[tf]);
  if (b.t.length < 50) throw new Error(`only ${b.t.length} bars from Orbex`);
  return b;
}

/**
 * Rows [t, o, h, l, c] as they are stored, the bar that is still forming included, for the research engine (server/research.mjs).
 * null while the market's history isn't complete.
 */
export const rawBars = (symbol, tf, from = 0) => (SPAN[tf] && complete(symbol) ? open().read.all(symbol, tf, from).map((r) => [r.t, r.o, r.h, r.l, r.c]) : null);

/** For the admin: where each market's tests come from. */
export const historyStatus = (symbol) => ({ source: sourceOf(symbol), complete: complete(symbol) });
