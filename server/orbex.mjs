// Live prices, chart history and the economic calendar from an MT5 terminal logged in at Orbex, sent by mt5/AlgoQuantFeed.mq5 about once a second.
//
// The sender only reads prices: it can't trade and sends nothing about the account. Off until MT5_FEED_KEY is set.
// Everything is kept in memory: after a restart the server answers HISTORY and the sender sends two hours of candles.
// When a market's prices stop arriving, server/market.mjs goes back to gold-api and Yahoo by itself.
import { createHash, timingSafeEqual } from "node:crypto";
import { HISTORY_TFS, historyDone, historyMissing, keepBars, keepHistory } from "./history.mjs";
import { INSTRUMENTS } from "./indicators.mjs";

/** The sender's market names -> ours (server/market.mjs). */
const MARKETS = { XAUUSD: "XAU", XAGUSD: "XAG", EURUSD: "EURUSD", GBPUSD: "GBPUSD", USDJPY: "USDJPY", USOIL: "USOIL", US500: "US500", NAS100: "NAS100", US30: "US30",
  BTCUSD: "BTCUSDT", ETHUSD: "ETHUSDT", SOLUSD: "SOLUSDT", XRPUSD: "XRPUSDT", BNBUSD: "BNBUSDT", AUDUSD: "AUDUSD", USDCHF: "USDCHF", USDCAD: "USDCAD", NZDUSD: "NZDUSD" };
/** Only a price, no candles: they are there for the currency heatmap. */
const PRICE_ONLY = new Set(["AUDUSD", "USDCHF", "USDCAD", "NZDUSD"]);
export const CHART_TFS = ["M1", "M5", "M15", "H1", "H4", "D1"];
const CHART_BARS = 300;
const CALENDAR_KEEP_MS = 24 * 3600_000;
const FRESH_MS = 20_000;
/** An open market gets a new 1-minute candle every minute or two. This long without one: it is closed. */
const CLOSED_MS = 15 * 60_000;
const CANDLES = 120;
const MAX_BODY = 400_000;

/** @type {Map<string, {at: number, ticker: object, candles: number[][]}>} */
const feed = new Map();
const freshOf = (s) => {
  const f = feed.get(s);
  return f && Date.now() - f.at < FRESH_MS ? f : null;
};
export const orbexTicker = (s) => freshOf(s)?.ticker ?? null;
export const orbexCandles = (s) => freshOf(s)?.candles ?? null;
export const orbexPrice = (s) => freshOf(s)?.ticker.p ?? null;
/** Markets Orbex is sending whose price has stopped: weekend, holiday or the daily break. */
export const orbexClosed = () => orbexLive().filter((s) => {
  const last = feed.get(s).candles.at(-1);
  return last && Date.now() - last[0] > CLOSED_MS;
});
/** The same by the name the tests use (XAUUSD). */
export const orbexPriceOf = (id) => (Object.hasOwn(MARKETS, id) ? orbexPrice(MARKETS[id]) : null);
/** The markets that show Orbex prices right now. */
export const orbexLive = () => [...feed.keys()].filter(freshOf).sort();

/** @type {Map<string, number[][]>} "XAU|H1" -> [t, o, h, l, c] */
const charts = new Map();
/** The chart of one market while its prices are fresh, or null. */
export const orbexChart = (s, tf) => {
  const bars = freshOf(s) && charts.get(`${s}|${tf}`);
  return bars && bars.length >= 10 ? bars : null;
};
let calendar = { at: 0, events: [] };
/** MetaTrader's economic calendar, or null when it hasn't been sent in the last day. */
export const orbexCalendar = () => (Date.now() - calendar.at < CALENDAR_KEEP_MS ? calendar : null);

const positive = (list) => list.every((v) => Number.isFinite(v) && v > 0);
const minuteOk = (t) => Number.isInteger(t) && t % 60_000 === 0 && t < Date.now() + 5 * 60_000;
const barOk = (v) => positive(v.slice(1)) && v[2] >= Math.max(v[1], v[4]) && v[3] <= Math.min(v[1], v[4]);
// a daily bar carries the broker's date, which starts a few hours before the same date in UTC
const chartBarOk = (v, tf) => v.length === 5 && (tf === "D1" ? Number.isInteger(v[0]) && v[0] % 60_000 === 0 && v[0] < Date.now() + 15 * 3600_000 : minuteOk(v[0])) && barOk(v);

/** `E|id|time|currency|impact|actual|forecast|previous|name` -> one event, or null. */
function readEvent([id, time, cur, impact, actual, forecast, previous, ...name]) {
  const t = Number(time);
  const figure = (v) => (/^-?[\d.]{1,20}[KMBT]?%?$/.test(v) ? v : "");
  const title = name.join("/").trim().slice(0, 120);
  if (!/^\d{1,20}$/.test(id) || !Number.isInteger(t) || Math.abs(t - Date.now()) > 15 * 864e5 || !/^[A-Z]{3}$/.test(cur) || !/^[23]$/.test(impact) || !title) return null;
  return { id, t, cur, impact: Number(impact), actual: figure(actual), forecast: figure(forecast), previous: figure(previous), name: title };
}

/**
 * Reads one message. Lines: `Q|XAUUSD|bid|previous close|day high|day low` and `K|XAUUSD|minute (UTC ms)|o|h|l|c`.
 * Version 2 of the sender adds a chart's whole history (`H|XAUUSD|H1|t|o|h|l|c`), its last bars (`B|...`) and the
 * calendar (`E|...` lines closed by `Z`). Lines that make no sense are skipped.
 * Version 2.1 uploads years of history for the tests (server/history.mjs): `D|XAUUSD|H1|...` bars, then `Y|XAUUSD|H1`.
 * Returns the markets that need their candle history sent, and whether a chart's history is missing.
 */
export function readFeed(text) {
  const quotes = new Map();
  const bars = new Map();
  const full = new Map();
  const deep = new Map();
  const deepDone = [];
  const last = new Map();
  const events = [];
  let calendarDone = false;
  for (const line of text.split(/\r?\n/)) {
    const [kind, name, ...rest] = line.replace(/\0/g, "").split("|");
    if (kind === "E" && rest.length >= 7) {
      const e = readEvent([name, ...rest]);
      if (e && events.length < 1000) events.push(e);
      continue;
    }
    if (kind === "Z") calendarDone = true;
    const s = Object.hasOwn(MARKETS, name) ? MARKETS[name] : null;
    if (!s) continue;
    if (kind === "Y") {
      if (studied(name) && HISTORY_TFS.includes(rest[0])) deepDone.push([name, rest[0]]);
      continue;
    }
    if (kind === "H" || kind === "B" || kind === "D") {
      const [tf, ...bar] = rest;
      const v = bar.map(Number);
      if (PRICE_ONLY.has(s) || !CHART_TFS.includes(tf) || !chartBarOk(v, tf)) continue;
      if (kind === "D" && !studied(name)) continue;
      const into = kind === "D" ? deep : kind === "H" ? full : last;
      const key = kind === "D" ? `${name}|${tf}` : `${s}|${tf}`;
      if (!into.has(key)) into.set(key, []);
      into.get(key).push(v);
      continue;
    }
    const v = rest.map(Number);
    if (kind === "Q" && v.length === 4 && positive(v.slice(0, 1))) {
      const [p, o, h, l] = v;
      const day = positive([o, h, l]) && h >= l;
      quotes.set(s, { p, o: day ? o : null, h: day ? Math.max(h, p) : null, l: day ? Math.min(l, p) : null, qv: null });
    } else if (kind === "K" && v.length === 5 && minuteOk(v[0]) && barOk(v)) {
      if (!bars.has(s)) bars.set(s, []);
      bars.get(s).push(v);
    }
  }
  const inOrder = (rows) => [...new Map(rows.map((k) => [k[0], k])).values()].sort((a, b) => a[0] - b[0]).slice(-CHART_BARS);
  for (const [key, rows] of full) {
    charts.set(key, inOrder(rows));
    keep(key, rows, true);
  }
  let bare = false;
  for (const [key, rows] of last) {
    const have = charts.get(key);
    // unknown chart, or a hole between what we have and what came: ask for all of it
    if (!have || Math.min(...rows.map((k) => k[0])) > have.at(-1)[0]) bare = true;
    else {
      charts.set(key, inOrder([...have, ...rows]));
      keep(key, rows, false);
    }
  }
  for (const [key, rows] of deep) keepHistory(...key.split("|"), rows);
  for (const [name, tf] of deepDone) historyDone(name, tf);
  if (calendarDone) calendar = { at: Date.now(), events: events.sort((a, b) => a.t - b.t || b.impact - a.impact) };
  const missing = [];
  for (const [s, ticker] of quotes) {
    if (PRICE_ONLY.has(s)) {
      feed.set(s, { at: Date.now(), ticker, candles: [] });
      continue;
    }
    // after a break the old candles have a hole in them: start again from the history
    const byTime = new Map((freshOf(s)?.candles ?? []).map((k) => [k[0], k]));
    for (const k of bars.get(s) ?? []) byTime.set(k[0], k);
    const candles = [...byTime.values()].sort((a, b) => a[0] - b[0]).slice(-CANDLES);
    // without its history a market stays on the backup, so a chart never shows two lonely candles
    if (candles.length < 10) missing.push(s);
    else feed.set(s, { at: Date.now(), ticker, candles });
  }
  return { missing, bare };
}

const studied = (id) => INSTRUMENTS.some((i) => i.id === id);
const STUDY_ID = Object.fromEntries(Object.entries(MARKETS).map(([id, s]) => [s, id]));
/** Also into the history the tests use, if they use this market. */
function keep(key, rows, whole) {
  const [s, tf] = key.split("|");
  if (studied(STUDY_ID[s])) keepBars(STUDY_ID[s], tf, rows, whole);
}

const digest = (t) => createHash("sha256").update(t).digest();

export function addOrbexRoutes(app, { limited, ipOf }) {
  const key = process.env.MT5_FEED_KEY || "";
  if (key && key.length < 24) console.error("[orbex] MT5_FEED_KEY is shorter than 24 characters: the price feed stays off");
  app.post("/api/feed/orbex", async (c) => {
    if (key.length < 24) return c.text("ERR off", 403);
    if (limited(`feed:${ipOf(c)}`, 180, 60_000)) return c.text("ERR slow_down", 429);
    if (!timingSafeEqual(digest(c.req.header("x-aq-feed-key") || ""), digest(key))) return c.text("ERR key", 401);
    if (!(Number(c.req.header("content-length")) <= MAX_BODY)) return c.text("ERR size", 413);
    const { missing, bare } = readFeed(await c.req.text());
    return c.text(missing.length ? "HISTORY" : bare ? "BARS" : historyMissing() ? "DEEP" : "OK");
  });
}
