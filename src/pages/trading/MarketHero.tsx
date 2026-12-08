import { AnimatePresence, motion } from "framer-motion";
import { RollText } from "../../components/RollText";
import { ArrowRight, TrendingDown, TrendingUp } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Magnetic, SplitWords } from "../../components/motion";
import { l, useI18n } from "../../lib/i18n";
import { GlowText } from "../../components/GlowText";
import { orbexHref } from "../../lib/track";

type Candle = { t: number; o: number; h: number; l: number; c: number };
type Sym = { id: string; pair: string; label: string; digits: number; base: number };

const SYMBOLS: Sym[] = [
  { id: "BTC", pair: "BTCUSDT", label: "BTC / USD", digits: 1, base: 97000 },
  { id: "ETH", pair: "ETHUSDT", label: "ETH / USD", digits: 2, base: 3600 },
  { id: "GOLD", pair: "PAXGUSDT", label: "GOLD", digits: 2, base: 2650 },
];
const MAX = 120;
const UP = "#34d399";
const DOWN = "#fb7185";

/** Made-up 1-minute candles, used when Binance can't be reached. */
function fakeHistory(base: number): Candle[] {
  const out: Candle[] = [];
  const start = Math.floor(Date.now() / 60000) * 60000 - (MAX - 1) * 60000;
  let p = base;
  for (let i = 0; i < MAX; i++) {
    const o = p;
    const c = o * (1 + (Math.random() - 0.48) * 0.003);
    out.push({ t: start + i * 60000, o, c, h: Math.max(o, c) * (1 + Math.random() * 0.0012), l: Math.min(o, c) * (1 - Math.random() * 0.0012) });
    p = c;
  }
  return out;
}

/** 1-minute candles for one symbol: history from Binance REST, then live from the kline stream. Simulated if blocked. */
function useCandles(sym: Sym) {
  const candles = useRef<Candle[]>([]);
  const [last, setLast] = useState<Candle | null>(null);
  const [first, setFirst] = useState<number>(0);
  const [live, setLive] = useState(true);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let sim = 0;
    let dead = false;
    candles.current = [];
    setLast(null);

    const publish = () => {
      const arr = candles.current;
      if (!arr.length) return;
      setLast({ ...arr[arr.length - 1] });
      setFirst(arr[0].o);
    };
    const upsert = (k: Candle) => {
      const arr = candles.current;
      const tail = arr[arr.length - 1];
      if (tail && tail.t === k.t) arr[arr.length - 1] = k;
      else if (!tail || k.t > tail.t) {
        arr.push(k);
        if (arr.length > MAX) arr.shift();
      }
      publish();
    };
    const simulate = () => {
      if (dead) return;
      setLive(false);
      if (!candles.current.length) candles.current = fakeHistory(sym.base);
      publish();
      sim = window.setInterval(() => {
        const arr = candles.current;
        const tail = arr[arr.length - 1];
        const t = Math.floor(Date.now() / 60000) * 60000;
        const p = tail.c * (1 + (Math.random() - 0.5) * 0.0009);
        upsert(t === tail.t ? { ...tail, c: p, h: Math.max(tail.h, p), l: Math.min(tail.l, p) } : { t, o: tail.c, c: p, h: Math.max(tail.c, p), l: Math.min(tail.c, p) });
      }, 700);
    };

    fetch(`https://api.binance.com/api/v3/klines?symbol=${sym.pair}&interval=1m&limit=${MAX}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((rows: [number, string, string, string, string][]) => {
        if (dead) return;
        candles.current = rows.map((r) => ({ t: r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4] }));
        setLive(true);
        publish();
        ws = new WebSocket(`wss://stream.binance.com:9443/ws/${sym.pair.toLowerCase()}@kline_1m`);
        ws.onmessage = (e) => {
          const k = JSON.parse(e.data)?.k;
          if (k) upsert({ t: k.t, o: +k.o, h: +k.h, l: +k.l, c: +k.c });
        };
        ws.onerror = () => {
          ws?.close();
          simulate();
        };
      })
      .catch(simulate);

    return () => {
      dead = true;
      ws?.close();
      clearInterval(sim);
    };
  }, [sym]);

  return { candles, last, first, live };
}

const fmt = (v: number, d: number) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

/** Full-width candlestick chart drawn on canvas, with smooth rescaling and a crosshair under the cursor. */
function ChartCanvas({ candles, digits }: { candles: { current: Candle[] }; digits: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mouse = { x: -1, y: -1, on: false };
    const view = { lo: 0, hi: 0 };
    let w = 0;
    let h = 0;
    let raf = 0;
    let visible = true;
    let tick = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = canvas.getBoundingClientRect();
      w = r.width;
      h = r.height;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      tick++;
      ctx.clearRect(0, 0, w, h);
      const all = candles.current;
      const axis = w < 640 ? 0 : 84;
      // end the chart at the page's content edge, leaving the corner free for the chat button
      const edge = w < 640 ? w : Math.min(w - 96, (w + 1152) / 2 - 32);
      const plotW = edge - axis;
      const step = Math.max(7, Math.min(16, plotW / 90));
      const data = all.slice(-Math.floor(plotW / step));
      if (data.length > 1) {
        const lo = Math.min(...data.map((c) => c.l));
        const hi = Math.max(...data.map((c) => c.h));
        const pad = (hi - lo) * 0.18 || hi * 0.001;
        const k = view.hi === 0 || still ? 1 : 0.08;
        view.lo += (lo - pad - view.lo) * k;
        view.hi += (hi + pad - view.hi) * k;
        const top = 24;
        const bottom = h - 34;
        const y = (v: number) => bottom - ((v - view.lo) / (view.hi - view.lo)) * (bottom - top);
        const x0 = plotW - data.length * step;
        const xc = (i: number) => x0 + i * step + step / 2;

        // grid + axis labels
        ctx.font = "11px 'Montserrat Variable', system-ui, sans-serif";
        ctx.textBaseline = "middle";
        for (let g = 0; g <= 4; g++) {
          const v = view.lo + ((view.hi - view.lo) * g) / 4;
          const gy = y(v);
          ctx.strokeStyle = "rgba(56,169,255,0.07)";
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(plotW, gy);
          ctx.stroke();
          if (axis) {
            ctx.fillStyle = "rgba(142,166,199,0.7)";
            ctx.fillText(fmt(v, digits), plotW + 10, gy);
          }
        }

        // area under the close line
        const grad = ctx.createLinearGradient(0, top, 0, bottom);
        grad.addColorStop(0, "rgba(8,155,251,0.22)");
        grad.addColorStop(1, "rgba(8,155,251,0)");
        ctx.beginPath();
        data.forEach((c, i) => (i ? ctx.lineTo(xc(i), y(c.c)) : ctx.moveTo(xc(i), y(c.c))));
        ctx.lineTo(xc(data.length - 1), bottom);
        ctx.lineTo(xc(0), bottom);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        // candles
        const body = Math.max(3, step * 0.58);
        data.forEach((c, i) => {
          const up = c.c >= c.o;
          const x = xc(i);
          ctx.strokeStyle = up ? "rgba(52,211,153,0.75)" : "rgba(251,113,133,0.75)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, y(c.h));
          ctx.lineTo(x, y(c.l));
          ctx.stroke();
          ctx.fillStyle = up ? UP : DOWN;
          ctx.globalAlpha = i === data.length - 1 ? 1 : 0.85;
          const by = y(Math.max(c.o, c.c));
          ctx.fillRect(x - body / 2, by, body, Math.max(1.5, y(Math.min(c.o, c.c)) - by));
          ctx.globalAlpha = 1;
        });

        // glowing close line
        ctx.save();
        ctx.shadowColor = "#089bfb";
        ctx.shadowBlur = 14;
        ctx.strokeStyle = "rgba(119,199,250,0.9)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        data.forEach((c, i) => (i ? ctx.lineTo(xc(i), y(c.c)) : ctx.moveTo(xc(i), y(c.c))));
        ctx.stroke();
        ctx.restore();

        // last price line, pulse and tag
        const lastC = data[data.length - 1];
        const ly = y(lastC.c);
        const lastUp = lastC.c >= lastC.o;
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = lastUp ? "rgba(52,211,153,0.6)" : "rgba(251,113,133,0.6)";
        ctx.beginPath();
        ctx.moveTo(0, ly);
        ctx.lineTo(plotW, ly);
        ctx.stroke();
        ctx.setLineDash([]);
        const pulse = (tick % 90) / 90;
        ctx.fillStyle = `rgba(119,199,250,${0.5 * (1 - pulse)})`;
        ctx.beginPath();
        ctx.arc(xc(data.length - 1), ly, 4 + pulse * 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#c8f0ff";
        ctx.beginPath();
        ctx.arc(xc(data.length - 1), ly, 3.5, 0, Math.PI * 2);
        ctx.fill();
        if (axis) {
          ctx.fillStyle = lastUp ? UP : DOWN;
          ctx.beginPath();
          ctx.roundRect(plotW + 4, ly - 11, axis - 8, 22, 6);
          ctx.fill();
          ctx.fillStyle = "#04111f";
          ctx.font = "bold 11px 'Montserrat Variable', system-ui, sans-serif";
          ctx.fillText(fmt(lastC.c, digits), plotW + 10, ly + 0.5);
        }

        // crosshair
        if (mouse.on && mouse.x < plotW && mouse.x > x0) {
          const i = Math.min(data.length - 1, Math.max(0, Math.floor((mouse.x - x0) / step)));
          const c = data[i];
          const cx = xc(i);
          ctx.setLineDash([3, 4]);
          ctx.strokeStyle = "rgba(200,240,255,0.45)";
          ctx.beginPath();
          ctx.moveTo(cx, top);
          ctx.lineTo(cx, bottom);
          ctx.moveTo(0, mouse.y);
          ctx.lineTo(plotW, mouse.y);
          ctx.stroke();
          ctx.setLineDash([]);
          const price = view.hi - ((mouse.y - top) / (bottom - top)) * (view.hi - view.lo);
          if (axis) {
            ctx.fillStyle = "#1b3456";
            ctx.beginPath();
            ctx.roundRect(plotW + 4, mouse.y - 11, axis - 8, 22, 6);
            ctx.fill();
            ctx.fillStyle = "#fff";
            ctx.font = "11px 'Montserrat Variable', system-ui, sans-serif";
            ctx.fillText(fmt(price, digits), plotW + 10, mouse.y + 0.5);
          }
          // OHLC card
          const time = new Date(c.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          const rows: [string, number][] = [["O", c.o], ["H", c.h], ["L", c.l], ["C", c.c]];
          const bw = 150;
          const bh = 104;
          const bx = cx + 16 + bw > plotW ? cx - 16 - bw : cx + 16;
          const byy = Math.min(Math.max(top, mouse.y - bh / 2), bottom - bh);
          ctx.fillStyle = "rgba(8,31,59,0.92)";
          ctx.strokeStyle = "rgba(76,184,255,0.45)";
          ctx.beginPath();
          ctx.roundRect(bx, byy, bw, bh, 10);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "rgba(142,166,199,0.9)";
          ctx.font = "11px 'Montserrat Variable', system-ui, sans-serif";
          ctx.fillText(time, bx + 12, byy + 16);
          rows.forEach(([k2, v], r) => {
            ctx.fillStyle = "rgba(142,166,199,0.9)";
            ctx.fillText(k2, bx + 12, byy + 38 + r * 18);
            ctx.fillStyle = c.c >= c.o ? UP : DOWN;
            ctx.fillText(fmt(v, digits), bx + 32, byy + 38 + r * 18);
          });
        }
      }
      if (!still && visible) raf = requestAnimationFrame(draw);
    };

    const start = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(draw);
    };
    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
      mouse.on = true;
      if (still) draw();
    };
    const onLeave = () => {
      mouse.on = false;
      if (still) draw();
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting && !document.hidden;
      if (visible) start();
    });
    const onVis = () => {
      visible = !document.hidden;
      if (visible) start();
    };
    const stillTimer = still ? window.setInterval(draw, 1000) : 0;

    resize();
    start();
    io.observe(canvas);
    window.addEventListener("resize", resize);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(stillTimer);
      io.disconnect();
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [candles, digits]);

  return <canvas ref={ref} className="absolute inset-0 h-full w-full cursor-crosshair touch-pan-y" aria-label="Live price chart" role="img" />;
}

/** Big price that flashes green or red on every tick. */
function TickingPrice({ value, digits }: { value: number; digits: number }) {
  const prev = useRef(value);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  useEffect(() => {
    if (value === prev.current) return;
    setFlash(value > prev.current ? "up" : "down");
    prev.current = value;
    const id = setTimeout(() => setFlash(null), 450);
    return () => clearTimeout(id);
  }, [value]);
  return (
    <span className={`block font-mono text-4xl font-bold tabular-nums tracking-tight transition-colors duration-300 sm:text-5xl ${flash === "up" ? "text-emerald-300" : flash === "down" ? "text-rose-300" : "text-white"}`}>
      {fmt(value, digits)}
    </span>
  );
}

function PricePanel({ sym, setSym, last, first, live }: { sym: Sym; setSym: (s: Sym) => void; last: Candle | null; first: number; live: boolean }) {
  const { t } = useI18n();
  const change = last && first ? ((last.c - first) / first) * 100 : 0;
  const up = change >= 0;
  return (
    <div className="pointer-events-auto w-full max-w-sm rounded-2xl border border-ink-line bg-ink-2/75 p-4 backdrop-blur-xl" dir="ltr">
      <div className="mb-4 flex gap-1 rounded-xl border border-ink-line bg-ink/60 p-1">
        {SYMBOLS.map((s) => (
          <button key={s.id} onClick={() => setSym(s)} className={`relative flex-1 rounded-lg px-3 py-2.5 text-xs font-bold transition ${s.id === sym.id ? "text-white" : "text-mute hover:text-white"}`}>
            {s.id === sym.id && <motion.span layoutId="sym-pill" className="absolute inset-0 rounded-lg bg-aq/25 ring-1 ring-aq/50" />}
            <span className="relative">{s.id}</span>
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between text-xs text-mute">
        <span className="font-semibold">{sym.label}</span>
        <span className="inline-flex items-center gap-1.5 font-bold">
          <span className={`h-1.5 w-1.5 rounded-full ${live ? "animate-pulse bg-emerald-400" : "bg-amber-400"}`} />
          {live ? "LIVE" : t(l("SIMULATED", "محاكاة"))}
        </span>
      </div>
      <div className="mt-1 h-[52px]">
        <AnimatePresence mode="wait">
          {last ? (
            <motion.div key={sym.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <TickingPrice value={last.c} digits={sym.digits} />
            </motion.div>
          ) : (
            <div className="mt-2 h-10 w-48 animate-pulse rounded-lg bg-ink-3" />
          )}
        </AnimatePresence>
      </div>
      <div className={`mt-1 inline-flex items-center gap-1 text-sm font-bold ${up ? "text-emerald-400" : "text-rose-400"}`}>
        {up ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
        {up ? "+" : ""}
        {change.toFixed(2)}% <span className="font-semibold text-mute">· 2h</span>
      </div>
    </div>
  );
}

export function MarketHero({ badge }: { badge?: ReactNode }) {
  const { t } = useI18n();
  const [sym, setSym] = useState(SYMBOLS[0]);
  const { candles, last, first, live } = useCandles(sym);

  return (
    <section className="relative flex min-h-[100svh] flex-col overflow-hidden pt-28">
      <div className="grid-bg pointer-events-none absolute inset-0" />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-aq/20 blur-[120px]" />

      <div className="wrap relative z-10 grid gap-8 pb-6 lg:grid-cols-[1.4fr_1fr] lg:items-end">
        <div>
          <motion.span initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="chip mb-6">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> {t(l("Live prices", "أسعار مباشرة"))}
          </motion.span>
          <SplitWords text={t(l("Practice on live prices. *Trade when you're ready.*", "تمرّن على أسعار حقيقية. *وتداول لما تكون جاهز.*"))} className="h-display mb-5 max-w-3xl" delay={0.1} />
          <GlowText as="p" className="lead mb-7 max-w-xl" delay={0.9} text={t(
              l(
                "That chart is live. Hover it, switch markets, then practice with real prices before you trade with our partner Orbex.",
                "هالشارت مباشر. مرّق عليه، بدّل السوق، وبعدين جرّب بأسعار حقيقية قبل ما تتداول مع شريكنا Orbex.",
              ),
            )} />
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.65 }} className="flex flex-wrap gap-3">
            <Magnetic>
              <Link to="/practice" className="btn-primary px-6 py-3.5">
                <RollText text={t(l("Try 4 free trades", "جرّب 4 صفقات ببلاش"))} /> <ArrowRight size={17} className="rtl:rotate-180" />
              </Link>
            </Magnetic>
            <a href={orbexHref("trading", "/home-hero")} className="btn-ghost px-6 py-3.5">
              <RollText text={t(l("Open your Orbex account", "افتح حسابك على Orbex"))} />
            </a>
          </motion.div>
          {badge && <div className="mt-6">{badge}</div>}
        </div>
        <motion.div initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5, duration: 0.8, ease: [0.22, 1, 0.36, 1] }} className="flex lg:justify-end">
          <PricePanel sym={sym} setSym={setSym} last={last} first={first} live={live} />
        </motion.div>
      </div>

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3, duration: 1.2 }} className="relative min-h-[300px] flex-1" dir="ltr">
        <ChartCanvas candles={candles} digits={sym.digits} />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-ink to-transparent" />
      </motion.div>
    </section>
  );
}
