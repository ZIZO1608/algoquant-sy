import { useEffect, useRef, useState } from "react";
import { candlePct, DIMMED, dimStep, enterAt, ENTER_MS, fmtPct, reducedMotion } from "../../lib/chartMotion";
import { introPlaying } from "../../lib/intro";
import { l, useI18n, type L } from "../../lib/i18n";
import { candles as allCandles, fmtPrice, useMarket, type Candle, type Status } from "../../lib/market";
const UP = "#34d399";
const DOWN = "#fb7185";
const fmt = fmtPrice;

/** Full-width candlestick chart drawn on canvas, with smooth rescaling and a crosshair under the cursor. */
export function ChartCanvas({ candles, digits }: { candles: { current: Candle[] }; digits: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const still = reducedMotion();
    const mouse = { x: -1, y: -1, on: false };
    const view = { lo: 0, hi: 0 };
    let w = 0;
    let h = 0;
    let raf = 0;
    let visible = true;
    let tick = 0;
    let opened = 0; // when this market's candles were first drawn
    let dim = 0; // 0 to 1: how far the candles that aren't under the cursor have stepped back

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
        // the candles wait for the opening screen, or nobody would see them grow
        if (!opened || introPlaying()) opened = performance.now();
        const elapsed = still ? ENTER_MS : performance.now() - opened;
        const picked = mouse.on && mouse.x < plotW && mouse.x > x0 ? Math.min(data.length - 1, Math.floor((mouse.x - x0) / step)) : -1;
        dim = still ? (picked >= 0 ? 1 : 0) : dimStep(dim, picked >= 0 ? 1 : 0);
        const others = 1 - (1 - DIMMED) * dim;
        // the line and the area under it are uncovered from left to right, together with the candles
        const uncover = () => {
          ctx.beginPath();
          ctx.rect(0, 0, x0 + data.length * step * Math.min(1, elapsed / ENTER_MS), h);
          ctx.clip();
        };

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
        ctx.save();
        uncover();
        ctx.beginPath();
        data.forEach((c, i) => (i ? ctx.lineTo(xc(i), y(c.c)) : ctx.moveTo(xc(i), y(c.c))));
        ctx.lineTo(xc(data.length - 1), bottom);
        ctx.lineTo(xc(0), bottom);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();

        // candles
        const body = Math.max(3, step * 0.58);
        data.forEach((c, i) => {
          const up = c.c >= c.o;
          const x = xc(i);
          const grown = enterAt(elapsed, i, data.length);
          const mid = y((c.o + c.c) / 2);
          const gy = (v: number) => mid + (y(v) - mid) * grown;
          const shade = grown * (picked < 0 || i !== picked ? others : 1);
          ctx.globalAlpha = shade;
          ctx.strokeStyle = up ? "rgba(52,211,153,0.75)" : "rgba(251,113,133,0.75)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, gy(c.h));
          ctx.lineTo(x, gy(c.l));
          ctx.stroke();
          ctx.fillStyle = up ? UP : DOWN;
          ctx.globalAlpha = shade * (i === data.length - 1 || i === picked ? 1 : 0.85);
          const by = gy(Math.max(c.o, c.c));
          ctx.fillRect(x - body / 2, by, body, Math.max(1.5, gy(Math.min(c.o, c.c)) - by));
          ctx.globalAlpha = 1;
        });

        // glowing close line
        ctx.save();
        uncover();
        ctx.globalAlpha = others;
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
        if (picked >= 0) {
          const i = picked;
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
          // a dot on the candle's close
          ctx.fillStyle = c.c >= c.o ? UP : DOWN;
          ctx.strokeStyle = "#050b18";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cx, y(c.c), 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.lineWidth = 1;
          // OHLC card, with the candle's own change
          const time = new Date(c.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          const rows: [string, string][] = [["O", fmt(c.o, digits)], ["H", fmt(c.h, digits)], ["L", fmt(c.l, digits)], ["C", fmt(c.c, digits)], ["%", fmtPct(candlePct(c.o, c.c))]];
          const bw = 150;
          const bh = 122;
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
            ctx.fillText(v, bx + 32, byy + 38 + r * 18);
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
export function TickingPrice({ value, digits }: { value: number; digits: number }) {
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

/** Gold and silver charts are recorded by our server; right after launch, or while the market is shut, there is little to draw. */
export function ChartEmptyNote({ pair }: { pair: string }) {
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
