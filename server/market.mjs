// Live market data for the trading site, relayed through this server.
//
// Visitors never talk to Binance themselves: Binance blocks some countries (Syria among them), and those visitors
// used to get a made-up chart. Here the server holds one stream to Binance's public market-data endpoints and passes
// it on to every open page over Server-Sent Events. Spot gold comes from gold-api.com every 20 seconds.
//
// The feed only runs while someone is watching: it starts on the first request and stops 5 minutes after the last
// page closes.

/** Crypto pairs on the board; each one also has a 1-minute chart. */
export const PAIRS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "BNBUSDT", "PAXGUSDT"];
const CANDLES = 120; // two hours of 1-minute candles
const REST = ["https://data-api.binance.vision", "https://api.binance.com"];
const WS = ["wss://data-stream.binance.vision/stream", "wss://stream.binance.com:9443/stream"];
const GOLD_URL = "https://api.gold-api.com/price/XAU";
const IDLE_MS = 5 * 60_000;
const MAX_CLIENTS = 400;

/** @type {Map<string, number[][]>} pair -> [t, o, h, l, c][] */
const candles = new Map();
/** @type {Map<string, {p:number, o:number, h:number, l:number, qv:number}>} pair -> last price and its 24h figures */
const tickers = new Map();
let gold = null; // { p, at }
let ws = null;
let wsUrl = 0;
let wsOpen = false;
let retry = 0;
let running = false;
let starting = null;
let lastWanted = 0;
let goldTimer = 0;
let pushTimer = 0;
let idleTimer = 0;
let restTimer = 0;
const clients = new Set();
const dirty = { k: new Set(), t: new Set(), gold: false };

async function getJson(path) {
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

async function loadGold() {
  try {
    const r = await fetch(GOLD_URL, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) return;
    const j = await r.json();
    if (Number.isFinite(j.price)) {
      gold = { p: j.price, at: Date.parse(j.updatedAt) || Date.now() };
      dirty.gold = true;
    }
  } catch {
    /* keep the last known price */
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

/** Sends what changed since the last push to every open page, at most once a second. */
function push() {
  if (!clients.size || (!dirty.k.size && !dirty.t.size && !dirty.gold)) return;
  const msg = { live: wsOpen };
  if (dirty.k.size) msg.k = Object.fromEntries([...dirty.k].map((s) => [s, candles.get(s).at(-1)]));
  if (dirty.t.size) msg.t = Object.fromEntries([...dirty.t].map((s) => [s, tickers.get(s)]));
  if (dirty.gold) msg.gold = gold;
  dirty.k.clear();
  dirty.t.clear();
  dirty.gold = false;
  const line = JSON.stringify(msg);
  for (const send of clients) send(line);
}

function stop() {
  running = false;
  wsOpen = false;
  const sock = ws;
  ws = null;
  sock?.close();
  clearInterval(goldTimer);
  clearInterval(pushTimer);
  clearInterval(restTimer);
  candles.clear();
  tickers.clear();
}

function scheduleIdleStop() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!clients.size && Date.now() - lastWanted >= IDLE_MS) stop();
    else scheduleIdleStop();
  }, IDLE_MS);
  idleTimer.unref?.();
}

/** Starts the feed if it isn't running and waits for the first data (history, 24h figures, gold). */
async function ensure() {
  lastWanted = Date.now();
  scheduleIdleStop();
  if (running) return;
  if (starting) return starting;
  starting = (async () => {
    await Promise.all([loadHistory(), loadTickers(), loadGold()]);
    running = true;
    connect();
    goldTimer = setInterval(loadGold, 20_000);
    pushTimer = setInterval(push, 1000);
    // the 24h figures also arrive on the stream; this catches up if it has been down
    restTimer = setInterval(() => !wsOpen && loadTickers().catch(() => {}), 15_000);
    for (const t of [goldTimer, pushTimer, restTimer]) t.unref?.();
  })().finally(() => {
    starting = null;
  });
  return starting;
}

function snapshot() {
  return {
    live: wsOpen,
    candles: Object.fromEntries(PAIRS.map((s) => [s, candles.get(s) || []])),
    tickers: Object.fromEntries(PAIRS.map((s) => [s, tickers.get(s) || null])),
    gold,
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
      console.error("[market] could not load prices:", e?.message || e);
      return c.json({ error: "market data unavailable" }, 503);
    }
    return c.json(snapshot());
  });

  app.get("/api/market/stream", async (c) => {
    if (clients.size >= MAX_CLIENTS) return c.json({ error: "busy" }, 503);
    try {
      await ensure();
    } catch {
      return c.json({ error: "market data unavailable" }, 503);
    }
    const enc = new TextEncoder();
    let send;
    let beat;
    const body = new ReadableStream({
      start(ctrl) {
        send = (line) => {
          try {
            ctrl.enqueue(enc.encode(`data: ${line}\n\n`));
          } catch {
            clients.delete(send);
          }
        };
        clients.add(send);
        ctrl.enqueue(enc.encode("retry: 3000\n\n"));
        // a small message every 20 s keeps proxies from closing a quiet connection
        beat = setInterval(() => send(JSON.stringify({ live: wsOpen })), 20_000);
      },
      cancel() {
        clients.delete(send);
        clearInterval(beat);
        lastWanted = Date.now();
      },
    });
    c.req.raw.signal?.addEventListener("abort", () => {
      clients.delete(send);
      clearInterval(beat);
      lastWanted = Date.now();
    });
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
