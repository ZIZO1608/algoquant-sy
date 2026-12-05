import { AnimatePresence, motion } from "framer-motion";
import { Lock, TrendingDown, TrendingUp, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useConfig } from "../lib/config";
import { l, useI18n } from "../lib/i18n";
import { orbexHref, track } from "../lib/track";

type Sym = { id: string; stream: string; label: string; digits: number };
const SYMBOLS: Sym[] = [
  { id: "BTC", stream: "btcusdt", label: "BTC / USD", digits: 1 },
  { id: "ETH", stream: "ethusdt", label: "ETH / USD", digits: 2 },
  { id: "GOLD", stream: "paxgusdt", label: "Gold (PAXG)", digits: 2 },
];
type Position = { id: string; sym: string; side: "buy" | "sell"; size: number; entry: number; at: number };
type State = { balance: number; used: number; open: Position[]; history: (Position & { exit: number; pnl: number })[] };

const KEY = "aq_practice";
const START = 10_000;
const load = (): State => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "");
    if (typeof s.balance === "number") return s;
  } catch {
    /* fresh start */
  }
  return { balance: START, used: 0, open: [], history: [] };
};

/** Live prices from Binance public streams; falls back to a simulated walk if blocked. */
function usePrices() {
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [series, setSeries] = useState<Record<string, number[]>>({});
  const [live, setLive] = useState(true);
  const last = useRef<Record<string, number>>({});

  useEffect(() => {
    let ws: WebSocket | null = null;
    let fallback: number | undefined;
    let gotData = false;
    const push = (id: string, p: number) => {
      last.current[id] = p;
      setPrices((x) => ({ ...x, [id]: p }));
      setSeries((x) => ({ ...x, [id]: [...(x[id] || []).slice(-79), p] }));
    };
    const simulate = () => {
      setLive(false);
      const base: Record<string, number> = { BTC: 97000, ETH: 3600, GOLD: 2650, ...last.current };
      fallback = window.setInterval(() => {
        for (const s of SYMBOLS) {
          base[s.id] = base[s.id] * (1 + (Math.random() - 0.5) * 0.0012);
          push(s.id, base[s.id]);
        }
      }, 1000);
    };
    try {
      ws = new WebSocket(`wss://stream.binance.com:9443/stream?streams=${SYMBOLS.map((s) => `${s.stream}@miniTicker`).join("/")}`);
      const timeout = window.setTimeout(() => !gotData && (ws?.close(), simulate()), 5000);
      ws.onmessage = (e) => {
        gotData = true;
        clearTimeout(timeout);
        const d = JSON.parse(e.data)?.data;
        const sym = SYMBOLS.find((s) => s.stream === String(d?.s).toLowerCase());
        if (sym) push(sym.id, Number(d.c));
      };
      ws.onerror = () => !gotData && simulate();
    } catch {
      simulate();
    }
    return () => {
      ws?.close();
      clearInterval(fallback);
    };
  }, []);
  return { prices, series, live };
}

function Spark({ data }: { data: number[] }) {
  if (data.length < 2) return <div className="h-full animate-pulse rounded-lg bg-ink-3" />;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${100 - ((v - min) / (max - min || 1)) * 90 - 5}`).join(" ");
  const up = data[data.length - 1] >= data[0];
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full">
      <defs>
        <linearGradient id="sg" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={up ? "#2eca71" : "#4cb8ff"} stopOpacity=".35" />
          <stop offset="1" stopColor={up ? "#2eca71" : "#4cb8ff"} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,100 ${pts} 100,100`} fill="url(#sg)" />
      <polyline points={pts} fill="none" stroke={up ? "#2eca71" : "#4cb8ff"} strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function PracticeSim() {
  const { t } = useI18n();
  const { practiceTrades } = useConfig();
  const limit = Math.max(1, practiceTrades || 4);
  const { prices, series, live } = usePrices();
  const [st, setSt] = useState<State>(load);
  const [sym, setSym] = useState("BTC");
  const [size, setSize] = useState(1000);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(st));
    } catch {
      /* storage blocked */
    }
  }, [st]);

  const s = SYMBOLS.find((x) => x.id === sym)!;
  const price = prices[sym];
  const pnlOf = (p: Position) => {
    const now = prices[p.sym];
    if (!now) return 0;
    const ch = (now - p.entry) / p.entry;
    return p.size * (p.side === "buy" ? ch : -ch) * 10; // 1:10 leverage for the demo
  };
  const floating = st.open.reduce((a, p) => a + pnlOf(p), 0);
  const locked = st.used >= limit;
  const left = Math.max(0, limit - st.used);

  const open = (side: "buy" | "sell") => {
    if (!price || locked) return;
    const p: Position = { id: crypto.randomUUID(), sym, side, size, entry: price, at: Date.now() };
    setSt((x) => ({ ...x, used: x.used + 1, open: [p, ...x.open] }));
    track("trading", "practice_trade", "/practice", { sym, side, n: st.used + 1 });
  };
  const close = (p: Position) => {
    const pnl = pnlOf(p);
    setSt((x) => ({
      ...x,
      balance: x.balance + pnl,
      open: x.open.filter((o) => o.id !== p.id),
      history: [{ ...p, exit: prices[p.sym] ?? p.entry, pnl }, ...x.history].slice(0, 20),
    }));
  };

  const sizes = useMemo(() => [500, 1000, 2500, 5000], []);

  return (
    <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
      <div className="card p-5">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {SYMBOLS.map((x) => (
            <button
              key={x.id}
              onClick={() => setSym(x.id)}
              className={`rounded-xl border px-3.5 py-2 text-sm font-bold transition ${sym === x.id ? "border-aq bg-aq/15 text-white" : "border-ink-line text-mute hover:text-white"}`}
              dir="ltr"
            >
              {x.label}
            </button>
          ))}
          <span className={`ms-auto inline-flex items-center gap-1.5 text-xs ${live ? "text-emerald-400" : "text-amber-300"}`}>
            <span className={`h-2 w-2 rounded-full ${live ? "animate-pulse bg-emerald-400" : "bg-amber-300"}`} />
            {live ? t(l("Live prices", "أسعار مباشرة")) : t(l("Simulated prices", "أسعار تجريبية"))}
          </span>
        </div>
        <div className="mb-2 flex items-baseline gap-3" dir="ltr">
          <span className="text-4xl font-extrabold tabular-nums">{price ? price.toLocaleString("en-US", { minimumFractionDigits: s.digits, maximumFractionDigits: s.digits }) : "—"}</span>
          <span className="text-sm text-mute">{s.label}</span>
        </div>
        <div className="h-48">
          <Spark data={series[sym] || []} />
        </div>

        <div className="relative mt-5">
          <div className={`grid gap-3 sm:grid-cols-[1fr_auto_auto] ${locked ? "pointer-events-none blur-sm" : ""}`}>
            <div className="flex gap-1.5" dir="ltr">
              {sizes.map((v) => (
                <button key={v} onClick={() => setSize(v)} className={`flex-1 rounded-lg border px-2 py-2.5 text-sm font-bold ${size === v ? "border-aq bg-aq/15" : "border-ink-line text-mute"}`}>
                  ${v.toLocaleString()}
                </button>
              ))}
            </div>
            <button onClick={() => open("sell")} disabled={!price} className="btn bg-[#1f3a63] px-6 text-white hover:bg-[#28497a]">
              <TrendingDown size={17} /> {t(l("Sell", "بيع"))}
            </button>
            <button onClick={() => open("buy")} disabled={!price} className="btn bg-emerald-500 px-6 text-white hover:bg-emerald-400">
              <TrendingUp size={17} /> {t(l("Buy", "شراء"))}
            </button>
          </div>
          <AnimatePresence>
            {locked && (
              <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="absolute inset-0 flex items-center justify-center">
                <a href={orbexHref("trading", "/practice")} className="btn-primary px-6 py-3.5 text-base">
                  <Lock size={17} /> {t(l("Open your Orbex account to keep trading", "افتح حسابك على Orbex لتكمّل تداول"))}
                </a>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <p className="mt-3 text-xs text-mute">
          {locked
            ? t(l("You've used all your free practice trades. You can still close open positions.", "خلّصت كل الصفقات التجريبية المجانية. فيك بعد تسكّر الصفقات المفتوحة."))
            : t(l(`${left} of ${limit} free practice trades left · virtual money · 1:10 leverage`, `باقيلك ${left} من ${limit} صفقات تجريبية مجانية · أموال افتراضية · رافعة 1:10`))}
        </p>
      </div>

      <div className="flex flex-col gap-4">
        <div className="card grid grid-cols-2 gap-3 p-5" dir="ltr">
          <div>
            <p className="text-xs text-mute">{t(l("Balance", "الرصيد"))}</p>
            <p className="text-xl font-extrabold tabular-nums">{money(st.balance)}</p>
          </div>
          <div>
            <p className="text-xs text-mute">{t(l("Open P/L", "الربح/الخسارة"))}</p>
            <p className={`text-xl font-extrabold tabular-nums ${floating >= 0 ? "text-emerald-400" : "text-aq-light"}`}>{money(floating)}</p>
          </div>
          <div className="col-span-2 flex gap-1.5">
            {Array.from({ length: limit }).map((_, i) => (
              <span key={i} className={`h-1.5 flex-1 rounded-full ${i < st.used ? "bg-aq" : "bg-ink-line"}`} />
            ))}
          </div>
        </div>
        <div className="card flex-1 p-5">
          <p className="mb-3 text-sm font-bold">{t(l("Open positions", "الصفقات المفتوحة"))}</p>
          {st.open.length === 0 && <p className="text-sm text-mute">{t(l("No open positions yet. Pick a market and press Buy or Sell.", "ما في صفقات مفتوحة. اختار سوق واضغط شراء أو بيع."))}</p>}
          <ul className="space-y-2">
            {st.open.map((p) => {
              const pnl = pnlOf(p);
              return (
                <li key={p.id} className="flex items-center gap-3 rounded-xl border border-ink-line bg-ink px-3 py-2.5 text-sm" dir="ltr">
                  <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold uppercase ${p.side === "buy" ? "bg-emerald-500/20 text-emerald-300" : "bg-aq/20 text-aq-light"}`}>{p.side}</span>
                  <span className="font-semibold">{SYMBOLS.find((x) => x.id === p.sym)?.label}</span>
                  <span className="text-mute">${p.size.toLocaleString()}</span>
                  <span className={`ms-auto font-bold tabular-nums ${pnl >= 0 ? "text-emerald-400" : "text-aq-light"}`}>{money(pnl)}</span>
                  <button onClick={() => close(p)} className="grid h-7 w-7 place-items-center rounded-lg border border-ink-line hover:border-aq" aria-label="Close position">
                    <X size={14} />
                  </button>
                </li>
              );
            })}
          </ul>
          {st.history.length > 0 && (
            <>
              <p className="mb-2 mt-5 text-xs font-bold uppercase tracking-wider text-mute">{t(l("Closed", "المسكّرة"))}</p>
              <ul className="space-y-1 text-xs text-mute" dir="ltr">
                {st.history.slice(0, 5).map((h) => (
                  <li key={h.id} className="flex justify-between">
                    <span>
                      {h.side.toUpperCase()} {SYMBOLS.find((x) => x.id === h.sym)?.label}
                    </span>
                    <span className={h.pnl >= 0 ? "text-emerald-400" : "text-aq-light"}>{money(h.pnl)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
