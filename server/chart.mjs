// The big chart and the economic calendar on the Markets page.
//
// Charts come from our own MT5 at Orbex (server/orbex.mjs). While it isn't sending a market, the same chart is drawn
// from Binance (crypto), our own recording (gold and silver, up to H1) or Yahoo Finance.
import { db } from "./db.mjs";
import { toH4, yahoo } from "./indicators.mjs";
import { getJson, METALS, PAIRS, QUOTES } from "./market.mjs";
import { CHART_TFS, orbexCalendar, orbexChart } from "./orbex.mjs";

const MIN = 60_000;
const STEP = { M1: MIN, M5: 5 * MIN, M15: 15 * MIN, H1: 60 * MIN, H4: 240 * MIN, D1: 1440 * MIN };
const BARS = 300;
const BINANCE_TF = { M1: "1m", M5: "5m", M15: "15m", H1: "1h", H4: "4h", D1: "1d" };
/** Yahoo's interval and how far back to ask, enough for BARS bars. H4 is built from H1. */
const YAHOO_TF = { M1: ["1m", "1d"], M5: ["5m", "5d"], M15: ["15m", "1mo"], H1: ["1h", "3mo"], H4: ["1h", "6mo"], D1: ["1d", "2y"] };
const YAHOO_METAL = { XAU: "GC=F", XAG: "SI=F" };
const MARKETS = new Set([...PAIRS, ...METALS, "EURUSD", "GBPUSD", "USDJPY", "USOIL", "US500", "NAS100", "US30"]);

/** 1-minute rows [t, o, h, l, c] -> bars of another length. */
export function grouped(rows, step) {
  const out = [];
  for (const [t, o, h, l, c] of rows) {
    const at = Math.floor(t / step) * step;
    const b = out.at(-1);
    if (b && b[0] === at) (b[2] = Math.max(b[2], h)), (b[3] = Math.min(b[3], l)), (b[4] = c);
    else out.push([at, o, h, l, c]);
  }
  return out;
}

const sig = (v) => Number(v.toPrecision(8));
// Yahoo's daily currency bars sometimes open or close outside their own high and low
const rowsOf = (b) =>
  b.t.map((t, i) => {
    const [o, h, l, c] = [b.o[i], b.h[i], b.l[i], b.c[i]].map(sig);
    return [t, o, Math.max(o, h, c), Math.min(o, l, c), c];
  });

async function backup(s, tf) {
  if (PAIRS.includes(s)) {
    const rows = await getJson(`/api/v3/klines?symbol=${s}&interval=${BINANCE_TF[tf]}&limit=${BARS}`);
    return { source: "Binance", live: true, candles: rows.map((r) => [r[0], +r[1], +r[2], +r[3], +r[4]]) };
  }
  if (METALS.includes(s) && STEP[tf] <= STEP.H1) {
    const rows = db.prepare("SELECT t, o, h, l, c FROM metal_candles WHERE symbol = ? AND t >= ? ORDER BY t").all(s, Date.now() - BARS * STEP[tf]);
    const candles = grouped(rows.map((r) => [r.t, r.o, r.h, r.l, r.c]), STEP[tf]);
    // too little recorded yet: the futures chart below
    if (candles.length >= 30) return { source: "gold-api.com", live: true, candles };
  }
  const [interval, range] = YAHOO_TF[tf];
  const b = await yahoo(YAHOO_METAL[s] ?? QUOTES[s], interval, range, tf === "H4" ? STEP.H1 : STEP[tf]);
  // gold and silver there are futures: the spot price must not be drawn onto their last bar
  return { source: "Yahoo Finance", live: !METALS.includes(s), candles: rowsOf(tf === "H4" ? toH4(b) : b).slice(-BARS) };
}

/** Backup charts are fetched once for everyone. A failure is remembered for a short time too. */
const cache = new Map();
function backupOnce(s, tf) {
  const key = `${s}|${tf}`;
  const hit = cache.get(key);
  if (hit && Date.now() < hit.until) return hit.data;
  const entry = { until: Date.now() + (STEP[tf] > STEP.M15 ? 5 * MIN : 45_000), data: backup(s, tf) };
  entry.data.catch(() => (entry.until = Date.now() + 15_000));
  cache.set(key, entry);
  return entry.data;
}

/**
 * GET /api/chart/:market?tf=H1 and GET /api/calendar.
 * @param {import("hono").Hono} app
 * @param {(c: any) => boolean} tooMany rate limit, per visitor
 */
export function addChartRoutes(app, tooMany) {
  app.get("/api/chart/:market", async (c) => {
    if (tooMany(c)) return c.json({ error: "slow down" }, 429);
    const s = c.req.param("market");
    const tf = c.req.query("tf") || "H1";
    if (!MARKETS.has(s) || !CHART_TFS.includes(tf)) return c.json({ error: "unknown market" }, 404);
    c.header("Cache-Control", "no-store");
    const ours = orbexChart(s, tf);
    if (ours) return c.json({ source: "Orbex", live: true, candles: ours });
    try {
      return c.json(await backupOnce(s, tf));
    } catch (e) {
      console.error(`[chart] ${s} ${tf}:`, String(e?.message || e).slice(0, 120));
      return c.json({ error: "no chart right now" }, 503);
    }
  });
  app.get("/api/calendar", (c) => {
    if (tooMany(c)) return c.json({ error: "slow down" }, 429);
    c.header("Cache-Control", "no-store");
    return c.json({ events: orbexCalendar()?.events ?? null });
  });
}
