// Live market data for the trading site, relayed through this server.
//
// Visitors never talk to the data sources themselves: Binance blocks some countries (Syria among them), and those
// visitors used to get a made-up chart. The server fetches the data and passes it on to every open page over
// Server-Sent Events.
//
// - Crypto: one stream to Binance's public market-data endpoints. It runs only while someone is watching: it starts
//   on the first request and stops 5 minutes after the last page closes.
// - Spot gold and silver: gold-api.com, checked every 15 seconds, all the time. No free source has their history,
//   so the server builds 1-minute candles itself and keeps 7 days of them in the database (table metal_candles).
// - Forex, oil and the US indices: Yahoo Finance, all in one request every 15 seconds, while someone is
//   watching (same as crypto). Forex and indices are current; oil is the front-month future, about 10 minutes behind.
// - While an MT5 terminal at Orbex sends its prices (server/orbex.mjs), those replace all of the above, market by
//   market. The other sources keep running underneath, so the board falls back to them within seconds.

import { db } from "./db.mjs";
import { orbexCandles, orbexClosed, orbexLive, orbexPrice, orbexTicker } from "./orbex.mjs";

/** Crypto pairs on the board; each one also has a 1-minute chart. */
export const PAIRS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "BNBUSDT", "PAXGUSDT"];
export const METALS = ["XAU", "XAG"];
const CANDLES = 120; // what a page gets: two hours of 1-minute candles
const DAY = 864e5;
const METAL_KEEP_MS = 7 * DAY;
const METAL_POLL_MS = 15_000;
const REST = ["https://data-api.binance.vision", "https://api.binance.com"];
const WS = ["wss://data-stream.binance.vision/stream", "wss://stream.binance.com:9443/stream"];
const IDLE_MS = 5 * 60_000;
/** Our symbol -> Yahoo's. */
export const QUOTES = { EURUSD: "EURUSD=X", GBPUSD: "GBPUSD=X", USDJPY: "JPY=X", USOIL: "CL=F", US500: "^GSPC", NAS100: "^NDX", US30: "^DJI", AUDUSD: "AUDUSD=X", USDCHF: "CHF=X", USDCAD: "CAD=X", NZDUSD: "NZDUSD=X" };
/** Only for the currency heatmap: a price, no chart. */
export const FX_ONLY = ["AUDUSD", "USDCHF", "USDCAD", "NZDUSD"];
const QUOTE_POLL_MS = 15_000;
const YAHOO_UA = { "User-Agent": "Mozilla/5.0 (compatible; AlgoQuant/1.0)" };
const MAX_CLIENTS = 400;

/** @typedef {[number, number, number, number, number]} Raw  [t, o, h, l, c] */
/** @typedef {{p:number, o:number|null, h:number|null, l:number|null, qv:number|null}} Ticker  last price and 24h figures */

/** @type {Map<string, Raw[]>} crypto pair -> the last CANDLES candles */
const candles = new Map();
/** @type {Map<string, Ticker>} */
const tickers = new Map();
/** @type {Map<string, Raw[]>} metal -> the last 24 hours of candles (for the 24h figures) */
const metalCandles = new Map(METALS.map((m) => [m, []]));
let ws = null;
let wsUrl = 0;
let wsOpen = false;
let retry = 0;
let running = false;
let starting = null;
let lastWanted = 0;
let pushTimer = 0;
let idleTimer = 0;
let restTimer = 0;
let quoteTimer = 0;
/** @type {Promise<void> | null} */
let quotesStarting = null;
const clients = new Set();
const dirty = { k: new Set(), t: new Set() };

// ---------- spot gold and silver ----------

const upsertMetal = db.prepare(`
  INSERT INTO metal_candles (symbol, t, o, h, l, c) VALUES (@s, @t, @p, @p, @p, @p)
  ON CONFLICT (symbol, t) DO UPDATE SET h = max(h, excluded.h), l = min(l, excluded.l), c = excluded.c`);
const lastPrice = new Map();

function metalTicker(m) {
  const arr = metalCandles.get(m);
  const p = lastPrice.get(m) ?? arr.at(-1)?.[4];
  if (p == null) return null;
  // the 24h figures need a day of recorded prices; until then they stay empty rather than wrong
  const covered = arr.length && arr[0][0] <= Date.now() - DAY + 30 * 60_000;
  if (!covered) return { p, o: null, h: null, l: null, qv: null };
  let h = -Infinity;
  let l = Infinity;
  for (const c of arr) {
    if (c[2] > h) h = c[2];
    if (c[3] < l) l = c[3];
  }
  return { p, o: arr[0][1], h, l, qv: null };
}

function recordMetal(m, p) {
  // a closed market repeats the last price: only real moves make candles, like a broker's chart
  if (lastPrice.get(m) === p) return;
  lastPrice.set(m, p);
  const t = Math.floor(Date.now() / 60_000) * 60_000;
  upsertMetal.run({ s: m, t, p });
  const arr = metalCandles.get(m);
  const tail = arr.at(-1);
  if (tail && tail[0] === t) arr[arr.length - 1] = [t, tail[1], Math.max(tail[2], p), Math.min(tail[3], p), p];
  else arr.push([t, tail ? tail[4] : p, Math.max(p, tail ? tail[4] : p), Math.min(p, tail ? tail[4] : p), p]);
  while (arr.length && arr[0][0] < Date.now() - DAY) arr.shift();
  dirty.k.add(m);
  dirty.t.add(m);
}

async function pollMetals() {
  await Promise.all(
    METALS.map(async (m) => {
      try {
        const r = await fetch(`https://api.gold-api.com/price/${m}`, { signal: AbortSignal.timeout(8000) });
        if (!r.ok) return;
        const j = await r.json();
        if (Number.isFinite(j.price) && j.price > 0) recordMetal(m, j.price);
      } catch {
        /* next poll */
      }
    }),
  );
}

/** The last spot price of XAU or XAG, or null. */
export const metalPrice = (m) => orbexPrice(m) ?? lastPrice.get(m) ?? null;

/** Loads the last day of gold and silver candles and starts recording. Called once when the server starts. */
export function startMetals() {
  const since = Date.now() - DAY;
  for (const m of METALS) {
    const rows = db.prepare("SELECT t, o, h, l, c FROM metal_candles WHERE symbol = ? AND t >= ? ORDER BY t").all(m, since);
    metalCandles.set(m, rows.map((r) => [r.t, r.o, r.h, r.l, r.c]));
    if (rows.length) lastPrice.set(m, rows.at(-1).c);
  }
  pollMetals();
  setInterval(pollMetals, METAL_POLL_MS).unref();
  const prune = () => db.prepare("DELETE FROM metal_candles WHERE t < ?").run(Date.now() - METAL_KEEP_MS);
  prune();
  setInterval(prune, 3600_000).unref();
}

// ---------- forex, oil and indices (Yahoo) ----------

/** @type {Map<string, Raw[]>} */
const quoteCandles = new Map();
/** @type {Map<string, Ticker & {at: number}>} */
const quoteTickers = new Map();
const minute = (ms) => Math.floor(ms / 60_000) * 60_000;

/** Today's real 1-minute candles of one market, to start the chart from. */
async function loadQuoteHistory(id) {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(QUOTES[id])}?interval=1m&range=1d`, { headers: YAHOO_UA, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`yahoo ${r.status}`);
  const res = (await r.json())?.chart?.result?.[0];
  const q = res?.indicators?.quote?.[0];
  if (!res?.timestamp || !q) return;
  const rows = [];
  res.timestamp.forEach((s, i) => {
    const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i];
    if ([o, h, l, c].every((v) => Number.isFinite(v) && v > 0)) rows.push([minute(s * 1000), ...[o, h, l, c].map((v) => Number(v.toPrecision(8)))]);
  });
  quoteCandles.set(id, rows.slice(-CANDLES));
}

/** The latest price of every market in one request; the minute that is forming is updated as the price moves. */
async function pollQuotes() {
  const symbols = Object.values(QUOTES).map(encodeURIComponent).join(",");
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/spark?symbols=${symbols}&range=1d&interval=1m`, { headers: YAHOO_UA, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`yahoo ${r.status}`);
  const j = await r.json();
  for (const [id, y] of Object.entries(QUOTES)) {
    const v = j?.[y];
    if (!v?.timestamp?.length) continue;
    const pts = v.timestamp.map((s, i) => [minute(s * 1000), v.close[i]]).filter(([, c]) => Number.isFinite(c) && c > 0);
    if (!pts.length) continue;
    const arr = quoteCandles.get(id) ?? [];
    let changed = false;
    for (const [t, c] of pts.slice(-3)) {
      const tail = arr.at(-1);
      if (tail && tail[0] === t) {
        if (tail[4] !== c) (arr[arr.length - 1] = [t, tail[1], Math.max(tail[2], c), Math.min(tail[3], c), c]), (changed = true);
      } else if (!tail || t > tail[0]) {
        const o = tail ? tail[4] : c;
        arr.push([t, o, Math.max(o, c), Math.min(o, c), c]);
        if (arr.length > CANDLES) arr.shift();
        changed = true;
      }
    }
    quoteCandles.set(id, arr);
    const closes = pts.map(([, c]) => c);
    const p = closes.at(-1);
    const prev = Number(v.previousClose ?? v.chartPreviousClose);
    const before = quoteTickers.get(id);
    quoteTickers.set(id, { p, o: prev > 0 ? prev : null, h: Math.max(...closes), l: Math.min(...closes), qv: null, at: Date.now() });
    if (changed) dirty.k.add(id);
    if (!before || before.p !== p) dirty.t.add(id);
  }
}

let quoteGen = 0;
async function startQuotes() {
  const gen = ++quoteGen;
  await Promise.all(Object.keys(QUOTES).filter((id) => !FX_ONLY.includes(id)).map((id) => loadQuoteHistory(id).catch(() => {})));
  await pollQuotes().catch((e) => console.error("[market] yahoo quotes:", e?.message || e));
  // stopped while starting (nobody watching any more): don't leave a timer behind
  if (gen !== quoteGen) return;
  quoteTimer = setInterval(() => pollQuotes().catch(() => {}), QUOTE_POLL_MS);
  quoteTimer.unref?.();
}

/** The live price of a forex, oil or index market if it was updated in the last 2 minutes, or null. */
export function quotePrice(id) {
  const live = orbexPrice(id);
  if (live) return live;
  const q = quoteTickers.get(id);
  return q && Date.now() - q.at < 120_000 ? q.p : null;
}

// ---------- crypto (Binance) ----------

export async function getJson(path) {
  let last;
  for (const base of REST) {
    try {
      const r = await fetch(base + path, { signal: AbortSignal.timeout(6000) });
      if (r.ok) return await r.json();
      last = new Error(`${base} ${r.status}`);
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

async function loadHistory() {
  await Promise.all(
    PAIRS.map(async (s) => {
      const rows = await getJson(`/api/v3/klines?symbol=${s}&interval=1m&limit=${CANDLES}`);
      candles.set(s, rows.map((r) => [r[0], +r[1], +r[2], +r[3], +r[4]]));
    }),
  );
}

async function loadTickers() {
  const rows = await getJson(`/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(PAIRS))}`);
  for (const r of rows) {
    tickers.set(r.symbol, { p: +r.lastPrice, o: +r.openPrice, h: +r.highPrice, l: +r.lowPrice, qv: +r.quoteVolume });
    dirty.t.add(r.symbol);
  }
}

function upsertCandle(s, k) {
  const arr = candles.get(s);
  if (!arr) return;
  const tail = arr[arr.length - 1];
  if (tail && tail[0] === k[0]) arr[arr.length - 1] = k;
  else if (!tail || k[0] > tail[0]) {
    arr.push(k);
    if (arr.length > CANDLES) arr.shift();
  }
  dirty.k.add(s);
}

function connect() {
  if (!running) return;
  const streams = PAIRS.flatMap((s) => [`${s.toLowerCase()}@kline_1m`, `${s.toLowerCase()}@miniTicker`]).join("/");
  const sock = new WebSocket(`${WS[wsUrl]}?streams=${streams}`);
  ws = sock;
  sock.onopen = () => {
    wsOpen = true;
    retry = 0;
  };
  sock.onmessage = (e) => {
    let d;
    try {
      d = JSON.parse(e.data)?.data;
    } catch {
      return;
    }
    if (!d) return;
    if (d.e === "kline" && d.k) upsertCandle(d.s, [d.k.t, +d.k.o, +d.k.h, +d.k.l, +d.k.c]);
    else if (d.e === "24hrMiniTicker") {
      tickers.set(d.s, { p: +d.c, o: +d.o, h: +d.h, l: +d.l, qv: +d.q });
      dirty.t.add(d.s);
    }
  };
  sock.onclose = () => {
    if (ws !== sock) return;
    wsOpen = false;
    ws = null;
    if (!running) return;
    // try the other address next time, waiting a little longer after each failure (max 30 s)
    wsUrl = (wsUrl + 1) % WS.length;
    retry += 1;
    setTimeout(async () => {
      // the stream was down for a while: refill the candles it missed
      await loadHistory().catch(() => {});
      connect();
    }, Math.min(30_000, 1000 * 2 ** Math.min(retry, 5)));
  };
  sock.onerror = () => sock.close();
}

// ---------- to the pages ----------

/** Prices are moving: from Orbex, or from Binance's stream. */
const isLive = () => wsOpen || orbexLive().length > 0;
const isMetal = (s) => METALS.includes(s);
const isQuote = (s) => s in QUOTES;
const quoteTicker = (s) => {
  const q = quoteTickers.get(s);
  return q ? { p: q.p, o: q.o, h: q.h, l: q.l, qv: null } : null;
};
const tickerOf = (s) => orbexTicker(s) ?? (isMetal(s) ? metalTicker(s) : isQuote(s) ? quoteTicker(s) : tickers.get(s) || null);
const candlesOf = (s) => orbexCandles(s) ?? (isMetal(s) ? metalCandles.get(s).slice(-CANDLES) : isQuote(s) ? quoteCandles.get(s) || [] : candles.get(s) || []);
const lastCandle = (s) => candlesOf(s).at(-1);

/** Sends what changed since the last push to every open page, at most once a second. */
let lastFeed = "";
function push() {
  const feed = orbexLive();
  for (const s of feed) dirty.k.add(s), dirty.t.add(s);
  // a market that changed source needs all its candles again: the page reloads them when `feed` changes
  const moved = feed.join() !== lastFeed;
  lastFeed = feed.join();
  if (!clients.size || (!moved && !dirty.k.size && !dirty.t.size)) return;
  const msg = { live: isLive(), feed, closed: orbexClosed() };
  if (dirty.k.size) msg.k = Object.fromEntries([...dirty.k].filter((s) => !FX_ONLY.includes(s)).map((s) => [s, lastCandle(s)]).filter(([, c]) => c));
  if (dirty.t.size) msg.t = Object.fromEntries([...dirty.t].map((s) => [s, tickerOf(s)]));
  dirty.k.clear();
  dirty.t.clear();
  const line = JSON.stringify(msg);
  for (const send of clients) send(line);
}

function stop() {
  running = false;
  wsOpen = false;
  const sock = ws;
  ws = null;
  sock?.close();
  clearInterval(pushTimer);
  clearInterval(restTimer);
  clearInterval(quoteTimer);
  pushTimer = 0;
  quoteTimer = 0;
  quoteGen++;
  quotesStarting = null;
  candles.clear();
  tickers.clear();
  quoteCandles.clear();
  quoteTickers.clear();
}

function scheduleIdleStop() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!clients.size && Date.now() - lastWanted >= IDLE_MS) stop();
    else scheduleIdleStop();
  }, IDLE_MS);
  idleTimer.unref?.();
}

/** Starts the crypto feed if it isn't running and waits for its first data (history and 24h figures). */
/** Starts forex, oil and indices and the pushes to pages, once; neither depends on Binance. */
function ensureQuotes() {
  if (!pushTimer) {
    pushTimer = setInterval(push, 1000);
    pushTimer.unref?.();
  }
  quotesStarting ??= startQuotes();
  return quotesStarting;
}

async function ensure() {
  lastWanted = Date.now();
  scheduleIdleStop();
  const quotes = ensureQuotes();
  if (running) return quotes;
  if (starting) return Promise.all([quotes, starting]);
  starting = (async () => {
    await Promise.all([loadHistory(), loadTickers()]);
    running = true;
    connect();
    // the 24h figures also arrive on the stream; this catches up if it has been down
    restTimer = setInterval(() => !wsOpen && loadTickers().catch(() => {}), 15_000);
    restTimer.unref?.();
  })().finally(() => {
    starting = null;
  });
  return Promise.all([quotes, starting]);
}

function snapshot() {
  const all = [...PAIRS, ...METALS, ...Object.keys(QUOTES)];
  return {
    live: isLive(),
    feed: orbexLive(),
    closed: orbexClosed(),
    candles: Object.fromEntries(all.filter((s) => !FX_ONLY.includes(s)).map((s) => [s, candlesOf(s)])),
    tickers: Object.fromEntries(all.map((s) => [s, tickerOf(s)])),
  };
}

/**
 * Adds GET /api/market (everything a page needs to draw) and GET /api/market/stream (changes, once a second).
 * @param {import("hono").Hono} app
 * @param {(c: any) => boolean} tooMany rate limit check for the snapshot, per visitor
 */
export function addMarketRoutes(app, tooMany) {
  app.get("/api/market", async (c) => {
    if (tooMany(c)) return c.json({ error: "slow down" }, 429);
    c.header("Cache-Control", "no-store");
    try {
      await ensure();
    } catch (e) {
      // crypto is down; gold and silver can still be shown
      console.error("[market] could not load crypto prices:", e?.message || e);
    }
    return c.json(snapshot());
  });

  app.get("/api/market/stream", async (c) => {
    if (clients.size >= MAX_CLIENTS) return c.json({ error: "busy" }, 503);
    await ensure().catch(() => {});
    if (!running && !quoteTickers.size && !orbexLive().length) return c.json({ error: "market data unavailable" }, 503);
    const enc = new TextEncoder();
    let send;
    let beat;
    const drop = () => {
      clients.delete(send);
      clearInterval(beat);
      lastWanted = Date.now();
    };
    const body = new ReadableStream({
      start(ctrl) {
        send = (line) => {
          try {
            ctrl.enqueue(enc.encode(`data: ${line}\n\n`));
          } catch {
            drop();
          }
        };
        clients.add(send);
        ctrl.enqueue(enc.encode("retry: 3000\n\n"));
        // a small message every 20 s keeps proxies from closing a quiet connection
        beat = setInterval(() => send(JSON.stringify({ live: isLive() })), 20_000);
      },
      cancel: drop,
    });
    c.req.raw.signal?.addEventListener("abort", drop);
    return new Response(body, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  });
}
