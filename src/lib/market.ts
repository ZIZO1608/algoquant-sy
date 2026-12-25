import { useSyncExternalStore } from "react";

// Live prices from our own server (server/market.mjs), which relays Orbex (MT5), Binance, gold-api.com and Yahoo.
// One connection per page however many components read it; it closes 30 s after the last one unmounts.

export type Candle = { t: number; o: number; h: number; l: number; c: number };
/**
 * Last price and the 24h open, high, low and quote volume (USD). For gold and silver the 24h figures are null until
 * the server has recorded a full day, and volume is always null (spot metals have no single exchange volume).
 */
export type Ticker = { p: number; o: number | null; h: number | null; l: number | null; qv: number | null };
export type Status = "loading" | "live" | "reconnecting" | "down";
type Raw = [number, number, number, number, number];
/** `feed`: the markets whose prices come from Orbex right now. */
type State = { status: Status; tickers: Record<string, Ticker | null>; feed: string[] };

/**
 * `tv`: the same market on TradingView, for the big chart on the Markets page. `label`: how the market is written.
 * `study`: its symbol in the indicator study and the opportunity board (server/indicators.mjs), if it is in it.
 */
export const MARKETS = [
  { pair: "XAU", id: "XAU", label: "XAU/USD", name: "Gold", digits: 2, tv: "OANDA:XAUUSD", study: "XAUUSD" },
  { pair: "XAG", id: "XAG", label: "XAG/USD", name: "Silver", digits: 3, tv: "OANDA:XAGUSD", study: "XAGUSD" },
  { pair: "EURUSD", id: "EUR", label: "EUR/USD", name: "Euro", digits: 5, tv: "FX:EURUSD", study: "EURUSD" },
  { pair: "GBPUSD", id: "GBP", label: "GBP/USD", name: "Pound", digits: 5, tv: "FX:GBPUSD", study: "GBPUSD" },
  { pair: "USDJPY", id: "JPY", label: "USD/JPY", name: "Yen", digits: 3, tv: "FX:USDJPY", study: "USDJPY" },
  { pair: "USOIL", id: "OIL", label: "WTI", name: "Oil", digits: 2, tv: "TVC:USOIL", study: "USOIL" },
  { pair: "US500", id: "SPX", label: "S&P 500", name: "S&P 500", digits: 2, tv: "FOREXCOM:SPXUSD", study: "US500" },
  { pair: "NAS100", id: "NDX", label: "Nasdaq 100", name: "Nasdaq 100", digits: 2, tv: "FOREXCOM:NSXUSD", study: "NAS100" },
  { pair: "US30", id: "DJI", label: "Dow 30", name: "Dow Jones 30", digits: 2, tv: "FOREXCOM:DJI", study: "US30" },
  { pair: "BTCUSDT", id: "BTC", label: "BTC/USD", name: "Bitcoin", digits: 2, tv: "BINANCE:BTCUSDT", study: "BTCUSD" },
  { pair: "ETHUSDT", id: "ETH", label: "ETH/USD", name: "Ethereum", digits: 2, tv: "BINANCE:ETHUSDT", study: "ETHUSD" },
  { pair: "SOLUSDT", id: "SOL", label: "SOL/USD", name: "Solana", digits: 2, tv: "BINANCE:SOLUSDT", study: null },
  { pair: "XRPUSDT", id: "XRP", label: "XRP/USD", name: "XRP", digits: 4, tv: "BINANCE:XRPUSDT", study: null },
  { pair: "BNBUSDT", id: "BNB", label: "BNB/USD", name: "BNB", digits: 2, tv: "BINANCE:BNBUSDT", study: null },
  { pair: "PAXGUSDT", id: "PAXG", label: "PAXG/USD", name: "Gold token", digits: 2, tv: "BINANCE:PAXGUSDT", study: null },
] as const;
/** The live market of a symbol in the study (XAUUSD -> gold), if there is one. */
export const liveOf = (study: string) => MARKETS.find((m) => m.study === study);
export type Market = (typeof MARKETS)[number];

const MAX = 120;
/** 1-minute candles per pair. Kept outside React state: the chart reads them every frame. */
export const candles = new Map<string, Candle[]>();
let state: State = { status: "loading", tickers: {}, feed: [] };
const subs = new Set<() => void>();
let es: EventSource | null = null;
let users = 0;
let closeTimer = 0;
let retryTimer = 0;
let hadError = false;

const toCandle = (r: Raw): Candle => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4] });

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
}

function upsert(pair: string, k: Candle) {
  const arr = candles.get(pair);
  if (!arr) return;
  const tail = arr[arr.length - 1];
  if (tail && tail.t === k.t) arr[arr.length - 1] = k;
  else if (!tail || k.t > tail.t) {
    arr.push(k);
    if (arr.length > MAX) arr.shift();
  }
}

async function loadSnapshot() {
  const r = await fetch("/api/market", { cache: "no-store" });
  if (!r.ok) throw new Error(String(r.status));
  const j: { live: boolean; feed: string[]; candles: Record<string, Raw[]>; tickers: State["tickers"] } = await r.json();
  for (const [pair, rows] of Object.entries(j.candles)) candles.set(pair, rows.map(toCandle));
  set({ status: j.live ? "live" : "loading", tickers: j.tickers, feed: j.feed });
}

async function start() {
  try {
    await loadSnapshot();
  } catch {
    set({ status: "down" });
    retryTimer = window.setTimeout(() => users && start(), 10_000);
    return;
  }
  if (!users || es) return;
  es = new EventSource("/api/market/stream");
  es.onopen = () => {
    // back after a drop: fetch the full picture again so no candles are missing
    if (hadError) loadSnapshot().catch(() => {});
    hadError = false;
  };
  es.onmessage = (e) => {
    const m: { live: boolean; feed?: string[]; k?: Record<string, Raw>; t?: State["tickers"] } = JSON.parse(e.data);
    // a market moved to another source: its old candles don't fit the new prices
    if (m.feed && m.feed.join() !== state.feed.join()) loadSnapshot().catch(() => {});
    if (m.k) for (const [pair, raw] of Object.entries(m.k)) upsert(pair, toCandle(raw));
    const patch: Partial<State> = { status: m.live ? "live" : "reconnecting" };
    if (m.t) patch.tickers = { ...state.tickers, ...m.t };
    set(patch);
  };
  // EventSource reconnects by itself; show it meanwhile
  es.onerror = () => {
    hadError = true;
    set({ status: "reconnecting" });
  };
}

function subscribe(fn: () => void) {
  subs.add(fn);
  users += 1;
  clearTimeout(closeTimer);
  if (users === 1 && !es && state.status !== "live") start();
  return () => {
    subs.delete(fn);
    users -= 1;
    if (users) return;
    closeTimer = window.setTimeout(() => {
      if (users) return;
      es?.close();
      es = null;
      clearTimeout(retryTimer);
      state = { ...state, status: "loading" };
    }, 30_000);
  };
}

const get = () => state;
/** Live tickers and connection status; re-renders when they change (about once a second). */
export const useMarket = () => useSyncExternalStore(subscribe, get, get);

export const fmtPrice = (v: number, d: number) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
/** 24h change in percent, or null while it is unknown */
export const changePct = (t: Ticker | null | undefined): number | null => (t && t.o ? ((t.p - t.o) / t.o) * 100 : null);
/** 1234567 -> "1.23M" */
export const fmtCompact = (v: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(v);
