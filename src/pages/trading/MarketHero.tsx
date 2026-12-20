import { AnimatePresence, motion } from "framer-motion";
import { RollText } from "../../components/RollText";
import { ArrowRight, TrendingDown, TrendingUp } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Magnetic } from "../../components/motion";
import { SearchBar } from "../../components/Search";
import { Words } from "../../components/ui";
import { l, useI18n, type L } from "../../lib/i18n";
import { GlowText } from "../../components/GlowText";
import { orbexLink } from "../../lib/track";
import { candles as allCandles, changePct, fmtCompact, fmtPrice, MARKETS, useMarket, type Candle, type Market, type Status } from "../../lib/market";

const UP = "#34d399";
const DOWN = "#fb7185";
const fmt = fmtPrice;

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
        ctx.font = "11px 'IBM Plex Mono', ui-monospace, monospace";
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
          ctx.font = "bold 11px 'IBM Plex Mono', ui-monospace, monospace";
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
            ctx.font = "11px 'IBM Plex Mono', ui-monospace, monospace";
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
          ctx.font = "11px 'IBM Plex Mono', ui-monospace, monospace";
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

export const STATUS: Record<Status, { dot: string; text: L }> = {
  live: { dot: "animate-pulse bg-emerald-400", text: l("LIVE", "مباشر") },
  loading: { dot: "bg-mute", text: l("CONNECTING", "جاري الاتصال") },
  reconnecting: { dot: "bg-amber-400", text: l("RECONNECTING", "إعادة الاتصال") },
  down: { dot: "bg-rose-400", text: l("OFFLINE", "غير متصل") },
};

/** 24h change, green or red; a dash while it is unknown (gold and silver in their first day of recording). */
export function Change({ v, className = "" }: { v: number | null; className?: string }) {
  if (v === null) return <span className={`num text-mute ${className}`}>–</span>;
  const up = v >= 0;
  return (
    <span className={`num ${up ? "text-emerald-400" : "text-rose-400"} ${className}`}>
      {up ? "+" : ""}
      {v.toFixed(2)}%
    </span>
  );
}

/** Selected market in big numbers with its real 24h figures, and the board to switch markets. */
function PricePanel({ sym, setSym }: { sym: Market; setSym: (s: Market) => void }) {
  const { t } = useI18n();
  const { status, tickers } = useMarket();
  const tk = tickers[sym.pair];
  const ch = changePct(tk);
  const st = STATUS[status];
  const stats: [string, string][] = [
    [t(l("24h high", "أعلى 24س")), tk?.h != null ? fmtPrice(tk.h, sym.digits) : "–"],
    [t(l("24h low", "أدنى 24س")), tk?.l != null ? fmtPrice(tk.l, sym.digits) : "–"],
    [t(l("24h volume", "حجم 24س")), tk?.qv != null ? `$${fmtCompact(tk.qv)}` : "–"],
  ];
  return (
    <div data-tour="trade-price-panel" className="pointer-events-auto w-full max-w-sm rounded-2xl border border-ink-line bg-ink-2/80 p-4 backdrop-blur-xl" dir="ltr">
      <div className="flex items-center justify-between text-xs text-mute">
        <span className="font-semibold">
          {sym.id} / USD <span className="font-normal text-mute">· {sym.name}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold" aria-live="polite">
          <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
          {t(st.text)}
        </span>
      </div>
      <div className="mt-1 h-[52px]">
        <AnimatePresence mode="wait">
          {tk ? (
            <motion.div key={sym.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <TickingPrice value={tk.p} digits={sym.digits} />
            </motion.div>
          ) : (
            <div className="mt-2 h-10 w-48 animate-pulse rounded-lg bg-ink-3" />
          )}
        </AnimatePresence>
      </div>
      <div className="mt-1 flex items-center gap-2 text-sm font-semibold">
        {ch === null ? null : ch >= 0 ? <TrendingUp size={15} className="text-emerald-400" /> : <TrendingDown size={15} className="text-rose-400" />}
        <Change v={ch} /> <span className="font-normal text-mute">24h</span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 border-y border-ink-line py-3 text-xs">
        {stats.map(([k, v]) => (
          <div key={k}>
            <dt className="text-mute">{k}</dt>
            <dd className="num mt-0.5 text-white">{v}</dd>
          </div>
        ))}
      </dl>
      <ul className="-mx-1 mt-2 flex gap-1 overflow-x-auto pb-1 sm:grid sm:overflow-visible sm:pb-0" aria-label={t(l("Markets", "الأسواق"))}>
        {MARKETS.map((m) => {
          const x = tickers[m.pair];
          const on = m.pair === sym.pair;
          return (
            <li key={m.pair} className="shrink-0">
              <button
                type="button"
                onClick={() => setSym(m)}
                aria-pressed={on}
                className={`flex min-h-[40px] w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-xs sm:min-h-0 transition-colors duration-150 ${on ? "bg-aq/15 text-white ring-1 ring-aq/40" : "text-[#c4d4ea] hover:bg-white/5"}`}
              >
                <span className="w-10 text-start font-semibold">{m.id}</span>
                <span className="num hidden flex-1 text-end sm:block">{x ? fmtPrice(x.p, m.digits) : "–"}</span>
                <Change v={changePct(x)} className="w-16 text-end" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Gold and silver charts are recorded by our server; right after launch, or while the market is shut, there is little to draw. */
function ChartEmptyNote({ pair }: { pair: string }) {
  const { t } = useI18n();
  useMarket(); // re-check as candles arrive
  if ((allCandles.get(pair)?.length ?? 0) >= 2) return null;
  return (
    <p className="pointer-events-none absolute inset-x-0 top-1/3 mx-auto max-w-sm px-6 text-center text-sm text-mute">
      {t(
        l(
          "Recording live prices for this market. The chart fills in minute by minute while the market is open.",
          "عم نسجّل الأسعار المباشرة لهالسوق. الشارت بيتعبّى دقيقة بدقيقة طول ما السوق مفتوح.",
        ),
      )}
    </p>
  );
}

export function MarketHero({ badge }: { badge?: ReactNode }) {
  const { t } = useI18n();
  const [sym, setSym] = useState<Market>(MARKETS.find((m) => m.id === "BTC")!);
  // the chart reads the candles every frame, straight from the live store
  const candles = useMemo(() => ({ get current(): Candle[] { return allCandles.get(sym.pair) ?? []; } }), [sym]);

  return (
    <section className="relative flex min-h-[100svh] flex-col overflow-hidden pt-28">
      <div className="grid-bg pointer-events-none absolute inset-0" />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-aq/20 blur-[120px]" />

      <div className="wrap relative z-10 grid grid-cols-[minmax(0,1fr)] gap-8 pb-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-end">
        <div>
          <motion.span initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="chip mb-6">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> {t(l("Live prices", "أسعار مباشرة"))}
          </motion.span>
          <h1 className="h-display mb-5 max-w-3xl"><Words load delay={80} text={t(l("Watch live prices. Trade when you're ready.", "تابع الأسعار مباشرة. وتداول لما تكون جاهز."))} /></h1>
          <GlowText as="p" className="lead mb-7 max-w-xl" delay={0.9} text={t(
              l(
                "That chart is live. Hover it, switch markets, then trade with our partner Orbex when you're ready.",
                "هالشارت مباشر. مرّق عليه، بدّل السوق، وتداول مع شريكنا Orbex لما تكون جاهز.",
              ),
            )} />
          <div className="rise pointer-events-auto mb-5 max-w-xl" style={{ "--i": 5 } as CSSProperties}><SearchBar /></div>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.65 }} className="flex flex-wrap gap-3">
            <Magnetic>
              <Link to="/markets" className="btn-primary px-6 py-3.5">
                <RollText text={t(l("Explore the markets", "تصفّح الأسواق"))} /> <ArrowRight size={17} className="rtl:rotate-180" />
              </Link>
            </Magnetic>
            <a {...orbexLink("trading", "/home-hero")} className="btn-ghost px-6 py-3.5">
              <RollText text={t(l("Open your Orbex account", "افتح حسابك على Orbex"))} />
            </a>
          </motion.div>
          {badge && <div className="mt-6">{badge}</div>}
        </div>
        <motion.div initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5, duration: 0.8, ease: [0.22, 1, 0.36, 1] }} className="flex lg:justify-end">
          <PricePanel sym={sym} setSym={setSym} />
        </motion.div>
      </div>

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3, duration: 1.2 }} className="relative min-h-[300px] flex-1" dir="ltr">
        <ChartCanvas candles={candles} digits={sym.digits} />
        <ChartEmptyNote pair={sym.pair} />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-ink to-transparent" />
      </motion.div>
    </section>
  );
}
