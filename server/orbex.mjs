// Live prices from an MT5 terminal logged in at Orbex, sent by mt5/AlgoQuantFeed.mq5 about once a second.
//
// The sender only reads prices: it can't trade and sends nothing about the account. Off until MT5_FEED_KEY is set.
// Everything is kept in memory: after a restart the server answers HISTORY and the sender sends two hours of candles.
// When a market's prices stop arriving, server/market.mjs goes back to gold-api and Yahoo by itself.
import { createHash, timingSafeEqual } from "node:crypto";

/** The sender's market names -> ours (server/market.mjs). */
const MARKETS = { XAUUSD: "XAU", XAGUSD: "XAG", EURUSD: "EURUSD", GBPUSD: "GBPUSD", USDJPY: "USDJPY", USOIL: "USOIL", US500: "US500", NAS100: "NAS100", US30: "US30" };
const FRESH_MS = 20_000;
const CANDLES = 120;
const MAX_BODY = 200_000;

/** @type {Map<string, {at: number, ticker: object, candles: number[][]}>} */
const feed = new Map();
const freshOf = (s) => {
  const f = feed.get(s);
  return f && Date.now() - f.at < FRESH_MS ? f : null;
};
export const orbexTicker = (s) => freshOf(s)?.ticker ?? null;
export const orbexCandles = (s) => freshOf(s)?.candles ?? null;
export const orbexPrice = (s) => freshOf(s)?.ticker.p ?? null;
/** The markets that show Orbex prices right now. */
export const orbexLive = () => [...feed.keys()].filter(freshOf).sort();

const positive = (list) => list.every((v) => Number.isFinite(v) && v > 0);
const minuteOk = (t) => Number.isInteger(t) && t % 60_000 === 0 && t < Date.now() + 5 * 60_000;

/**
 * Reads one message. Lines: `Q|XAUUSD|bid|previous close|day high|day low` and `K|XAUUSD|minute (UTC ms)|o|h|l|c`.
 * Lines that make no sense are skipped. Returns the markets that need their candle history sent.
 */
export function readFeed(text) {
  const quotes = new Map();
  const bars = new Map();
  for (const line of text.split(/\r?\n/)) {
    const [kind, name, ...rest] = line.replace(/\0/g, "").split("|");
    const s = Object.hasOwn(MARKETS, name) ? MARKETS[name] : null;
    const v = rest.map(Number);
    if (!s) continue;
    if (kind === "Q" && v.length === 4 && positive(v.slice(0, 1))) {
      const [p, o, h, l] = v;
      const day = positive([o, h, l]) && h >= l;
      quotes.set(s, { p, o: day ? o : null, h: day ? Math.max(h, p) : null, l: day ? Math.min(l, p) : null, qv: null });
    } else if (kind === "K" && v.length === 5 && minuteOk(v[0]) && positive(v.slice(1)) && v[2] >= Math.max(v[1], v[4]) && v[3] <= Math.min(v[1], v[4])) {
      if (!bars.has(s)) bars.set(s, []);
      bars.get(s).push(v);
    }
  }
  const missing = [];
  for (const [s, ticker] of quotes) {
    // after a break the old candles have a hole in them: start again from the history
    const byTime = new Map((freshOf(s)?.candles ?? []).map((k) => [k[0], k]));
    for (const k of bars.get(s) ?? []) byTime.set(k[0], k);
    const candles = [...byTime.values()].sort((a, b) => a[0] - b[0]).slice(-CANDLES);
    // without its history a market stays on the backup, so a chart never shows two lonely candles
    if (candles.length < 10) missing.push(s);
    else feed.set(s, { at: Date.now(), ticker, candles });
  }
  return missing;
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
    return c.text(readFeed(await c.req.text()).length ? "HISTORY" : "OK");
  });
}
