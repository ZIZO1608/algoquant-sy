import { useSyncExternalStore } from "react";

// Live prices from our own server (server/market.mjs), which relays Binance and gold-api.com.
// One connection per page however many components read it; it closes 30 s after the last one unmounts.

export type Candle = { t: number; o: number; h: number; l: number; c: number };
/**
 * Last price and the 24h open, high, low and quote volume (USD). For gold and silver the 24h figures are null until
 * the server has recorded a full day, and volume is always null (spot metals have no single exchange volume).
 */
export type Ticker = { p: number; o: number | null; h: number | null; l: number | null; qv: number | null };
export type Status = "loading" | "live" | "reconnecting" | "down";
type Raw = [number, number, number, number, number];
type State = { status: Status; tickers: Record<string, Ticker | null> };

/** `tv`: the same market on TradingView, for the big chart on the Markets page. */
export const MARKETS = [
  { pair: "XAU", id: "XAU", name: "Gold", digits: 2, tv: "OANDA:XAUUSD" },
  { pair: "XAG", id: "XAG", name: "Silver", digits: 3, tv: "OANDA:XAGUSD" },
  { pair: "BTCUSDT", id: "BTC", name: "Bitcoin", digits: 2, tv: "BINANCE:BTCUSDT" },
  { pair: "ETHUSDT", id: "ETH", name: "Ethereum", digits: 2, tv: "BINANCE:ETHUSDT" },
  { pair: "SOLUSDT", id: "SOL", name: "Solana", digits: 2, tv: "BINANCE:SOLUSDT" },
  { pair: "XRPUSDT", id: "XRP", name: "XRP", digits: 4, tv: "BINANCE:XRPUSDT" },
  { pair: "BNBUSDT", id: "BNB", name: "BNB", digits: 2, tv: "BINANCE:BNBUSDT" },
  { pair: "PAXGUSDT", id: "PAXG", name: "Gold token", digits: 2, tv: "BINANCE:PAXGUSDT" },
] as const;
export type Market = (typeof MARKETS)[number];

const MAX = 120;
/** 1-minute candles per pair. Kept outside React state: the chart reads them every frame. */
export const candles = new Map<string, Candle[]>();
let state: State = { status: "loading", tickers: {} };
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
  const j: { live: boolean; candles: Record<string, Raw[]>; tickers: State["tickers"] } = await r.json();
  for (const [pair, rows] of Object.entries(j.candles)) candles.set(pair, rows.map(toCandle));
  set({ status: j.live ? "live" : "loading", tickers: j.tickers });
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
    const m: { live: boolean; k?: Record<string, Raw>; t?: State["tickers"] } = JSON.parse(e.data);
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
