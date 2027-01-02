import { Maximize2, Minimize2, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { GlideThumb } from "../../components/GlideThumb";
import { candlePct, DIMMED, dimStep, enterAt, ENTER_MS, fmtPct, reducedMotion } from "../../lib/chartMotion";
import { l, useI18n } from "../../lib/i18n";
import { useStyle } from "../../lib/style";
import { ClosedTag } from "./LiveBoard";
import { candles as liveCandles, fmtPrice, useMarket, type Candle, type Market } from "../../lib/market";

const TF_MS = { M1: 6e4, M5: 3e5, M15: 9e5, H1: 36e5, H4: 144e5, D1: 864e5 };
type Tf = keyof typeof TF_MS;
const TFS: { id: Tf; label: string }[] = [
  { id: "M1", label: "1m" }, { id: "M5", label: "5m" }, { id: "M15", label: "15m" }, { id: "H1", label: "1h" }, { id: "H4", label: "4h" }, { id: "D1", label: "1D" },
];
type Raw = [number, number, number, number, number];
type Reply = { source: string; live: boolean; candles: Raw[] };
const UP = "#34d399";
const DOWN = "#fb7185";
const AVERAGES = [{ n: 20, color: "#fbbf24" }, { n: 50, color: "#a78bfa" }];
const AXIS_H = 26;
const FONT = "11px 'IBM Plex Mono', ui-monospace, monospace";

function ema(bars: Candle[], n: number) {
  const k = 2 / (n + 1);
  let v = 0;
  return bars.map((b, i) => (v = i ? b.c * k + v * (1 - k) : b.c));
}

/** A round step (1, 2 or 5 times a power of ten) that puts about `n` price lines on the chart. */
function niceStep(range: number, n: number) {
  const raw = range / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

/** Puts the live price on the last bar, or opens the next one when its time has come. True when something changed. */
function applyLive(bars: Candle[], pair: string, tf: Tf, price: number) {
  const last = bars.at(-1);
  const minute = liveCandles.get(pair)?.at(-1);
  if (!last || !minute) return false;
  const step = TF_MS[tf];
  // a new bar needs a new price minute: a closed market must not draw flat bars. Days start at the broker's hour,
  // so a new daily bar comes with the next reload.
  if (tf !== "D1" && minute.t >= last.t + step) {
    const t = last.t + Math.floor((minute.t - last.t) / step) * step;
    bars.push({ t, o: minute.o, h: Math.max(minute.h, price), l: Math.min(minute.l, price), c: price });
    return true;
  }
  if (last.c === price) return false;
  last.c = price;
  last.h = Math.max(last.h, price);
  last.l = Math.min(last.l, price);
  return true;
}

/** The big chart: our own drawing of the prices from Orbex. Drag to go back in time, zoom with the buttons, a pinch or Ctrl + wheel; drag the prices to stretch them. */
export function MarketChart({ market }: { market: Market }) {
  const { t, lang } = useI18n();
  const { tickers, feed, closed } = useMarket();
  const style = useStyle();
  const [ownTf, setTf] = useState<Tf | null>(null);
  const tf = ownTf ?? ({ scalp: "M5", day: "H1", swing: "D1" } as const)[style];
  const [line, setLine] = useState(false);
  const [avg, setAvg] = useState(true);
  const [full, setFull] = useState(false);
  const [info, setInfo] = useState<{ source: string; live: boolean } | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "failed">("loading");
  const [shown, setShown] = useState<Candle | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bars = useRef<Candle[]>([]);
  /** `off`: how many bars the right edge is behind the newest; `step`: pixels per bar; `tall`: the price range, 1 = fits the candles */
  const view = useRef({ off: 0, step: 9, tall: 1 });
  /** `at`: when these candles were first drawn; `dim`: 0 to 1, how far the bars that aren't picked have stepped back */
  const anim = useRef({ at: 0, dim: 0 });
  const prices = useRef<HTMLDivElement>(null);
  const stretch = useRef<{ y: number; tall: number } | null>(null);
  const mouse = useRef<{ x: number; y: number } | null>(null);
  const raf = useRef(0);
  const { pair, digits } = market;
  const price = tickers[pair]?.p;
  const orbex = feed.includes(pair);

  useEffect(() => {
    if (!full) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [full]);

  const draw = useCallback(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const all = bars.current;
    if (all.length < 2) return setShown(null);
    ctx.font = FONT;
    ctx.textBaseline = "middle";
    const { step } = view.current;
    const axisW = Math.ceil(ctx.measureText(fmtPrice(all[all.length - 1].h, digits)).width) + 18;
    const plotW = w - axisW;
    if (prices.current) prices.current.style.width = `${axisW}px`;
    const bottom = h - AXIS_H;
    const gap = 3; // empty bars on the right, so the newest candle doesn't touch the axis
    const fits = plotW / step;
    view.current.off = Math.max(0, Math.min(view.current.off, Math.max(0, all.length - fits + gap)));
    const right = all.length - 1 + gap - view.current.off; // the (fractional) bar at the right edge
    const x = (i: number) => plotW - (right - i) * step - step / 2;
    const from = Math.max(0, Math.floor(right - fits));
    const to = Math.min(all.length - 1, Math.ceil(right));
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = from; i <= to; i++) {
      lo = Math.min(lo, all[i].l);
      hi = Math.max(hi, all[i].h);
    }
    const pad = (hi - lo) * 0.08 || hi * 0.001;
    const mid = (lo + hi) / 2;
    const half = ((hi - lo) / 2 + pad) * view.current.tall;
    lo = mid - half;
    hi = mid + half;
    const top = 10;
    const y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);

    const m = mouse.current;
    const at = m && m.x < plotW && m.y < bottom ? Math.max(from, Math.min(to, Math.round(right - (plotW - step / 2 - m.x) / step))) : -1;
    const still = reducedMotion();
    const a = anim.current;
    a.at ||= performance.now();
    const elapsed = still ? ENTER_MS : performance.now() - a.at;
    const dimTo = at >= 0 ? 1 : 0;
    a.dim = still ? dimTo : dimStep(a.dim, dimTo);
    const others = 1 - (1 - DIMMED) * a.dim;

    // price lines
    const gridStep = niceStep(hi - lo, Math.max(3, Math.floor((bottom - top) / 60)));
    for (let v = Math.ceil(lo / gridStep) * gridStep; v < hi; v += gridStep) {
      ctx.strokeStyle = "rgba(119,166,220,0.09)";
      ctx.beginPath();
      ctx.moveTo(0, y(v));
      ctx.lineTo(plotW, y(v));
      ctx.stroke();
      ctx.fillStyle = "#8ea6c7";
      ctx.fillText(fmtPrice(v, digits), plotW + 8, y(v));
    }

    // times: the hour, or the date where a new day starts. A daily bar is the broker's date, not a moment.
    const locale = lang === "ar" ? "ar-u-nu-latn" : "en-GB";
    const zone = tf === "D1" ? { timeZone: "UTC" } : {};
    const date = (ms: number) => new Date(ms).toLocaleDateString(locale, { day: "numeric", month: "short", ...zone });
    const clock = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const every = Math.max(1, Math.ceil(84 / step));
    let day = "";
    ctx.textAlign = "center";
    for (let i = Math.ceil(from / every) * every; i <= to; i += every) {
      if (x(i) < 24 || x(i) > plotW - 24) continue;
      const d = date(all[i].t);
      ctx.strokeStyle = "rgba(119,166,220,0.05)";
      ctx.beginPath();
      ctx.moveTo(x(i), top);
      ctx.lineTo(x(i), bottom);
      ctx.stroke();
      ctx.fillStyle = "#8ea6c7";
      ctx.fillText(tf === "D1" || d !== day ? d : clock(all[i].t), x(i), bottom + AXIS_H / 2);
      day = d;
    }
    ctx.textAlign = "start";

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, plotW, bottom);
    ctx.clip();
    const path = (value: (i: number) => number) => {
      ctx.beginPath();
      for (let i = from; i <= to; i++) i === from ? ctx.moveTo(x(i), y(value(i))) : ctx.lineTo(x(i), y(value(i)));
    };
    // the lines are uncovered from left to right, together with the candles
    const uncover = () => {
      ctx.beginPath();
      ctx.rect(0, 0, plotW * Math.min(1, elapsed / ENTER_MS), bottom);
      ctx.clip();
    };
    if (line) {
      uncover();
      path((i) => all[i].c);
      ctx.strokeStyle = "#4cb8ff";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.lineTo(x(to), bottom);
      ctx.lineTo(x(from), bottom);
      const fill = ctx.createLinearGradient(0, top, 0, bottom);
      fill.addColorStop(0, "rgba(8,155,251,0.22)");
      fill.addColorStop(1, "rgba(8,155,251,0)");
      ctx.fillStyle = fill;
      ctx.fill();
    } else {
      const body = Math.max(1, Math.floor(step * 0.7));
      for (let i = from; i <= to; i++) {
        const b = all[i];
        ctx.fillStyle = b.c >= b.o ? UP : DOWN;
        const grown = enterAt(elapsed, i - from, to - from + 1);
        const center = y((b.o + b.c) / 2);
        const gy = (v: number) => center + (y(v) - center) * grown;
        ctx.globalAlpha = grown * (i === at ? 1 : others);
        ctx.fillRect(Math.round(x(i)), gy(b.h), 1, Math.max(1, gy(b.l) - gy(b.h)));
        const edge = gy(Math.max(b.o, b.c));
        ctx.fillRect(Math.round(x(i) - body / 2 + 0.5), edge, body, Math.max(1, gy(Math.min(b.o, b.c)) - edge));
      }
      ctx.globalAlpha = 1;
      uncover();
    }
    if (avg)
      for (const av of AVERAGES) {
        const v = ema(all, av.n);
        path((i) => v[i]);
        ctx.strokeStyle = av.color;
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
    ctx.restore();
    ctx.lineWidth = 1;

    const tag = (v: number, bg: string, fg: string) => {
      const ty = Math.max(top, Math.min(bottom, y(v)));
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(plotW + 2, ty - 10, axisW - 4, 20, 4);
      ctx.fill();
      ctx.fillStyle = fg;
      ctx.fillText(fmtPrice(v, digits), plotW + 8, ty + 0.5);
    };
    const last = all[all.length - 1];
    const color = last.c >= last.o ? UP : DOWN;
    if (last.c > lo && last.c < hi) {
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, y(last.c));
      ctx.lineTo(plotW, y(last.c));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    tag(last.c, color, "#04111f");

    let picked = last;
    if (m && at >= 0) {
      const i = at;
      picked = all[i];
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = "rgba(200,240,255,0.45)";
      ctx.beginPath();
      ctx.moveTo(x(i), top);
      ctx.lineTo(x(i), bottom);
      ctx.moveTo(0, m.y);
      ctx.lineTo(plotW, m.y);
      ctx.stroke();
      ctx.setLineDash([]);
      // a dot on the bar's close
      if (picked.c > lo && picked.c < hi) {
        ctx.fillStyle = picked.c >= picked.o ? UP : DOWN;
        ctx.strokeStyle = "#081f3b";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x(i), y(picked.c), 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.lineWidth = 1;
      }
      tag(lo + ((bottom - m.y) / (bottom - top)) * (hi - lo), "#1b3456", "#fff");
      const text = tf === "D1" ? date(picked.t) : `${date(picked.t)} ${clock(picked.t)}`;
      const tw = ctx.measureText(text).width + 14;
      const tx = Math.max(0, Math.min(plotW - tw, x(i) - tw / 2));
      ctx.fillStyle = "#1b3456";
      ctx.beginPath();
      ctx.roundRect(tx, bottom + 3, tw, 20, 4);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillText(text, tx + 7, bottom + 13.5);
    }
    // a copy: the live price changes the bar itself
    setShown((s) => (s && s.t === picked.t && s.c === picked.c && s.h === picked.h && s.l === picked.l && s.o === picked.o ? s : { ...picked }));
    // keep drawing only while something is still moving
    if (elapsed < ENTER_MS || a.dim !== dimTo) {
      cancelAnimationFrame(raf.current);
      raf.current = requestAnimationFrame(draw);
    }
  }, [avg, digits, lang, line, tf]);

  const redraw = useCallback(() => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(draw);
  }, [draw]);

  // load, then again every minute; also when the market moves to or from Orbex
  useEffect(() => {
    let off = false;
    bars.current = [];
    view.current.off = 0;
    view.current.tall = 1;
    anim.current = { at: 0, dim: 0 };
    mouse.current = null;
    setState("loading");
    setInfo(null);
    const load = () =>
      fetch(`/api/chart/${pair}?tf=${tf}`, { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<Reply>) : Promise.reject(new Error(String(r.status)))))
        .then((j) => {
          if (off) return;
          const before = bars.current.at(-1)?.t;
          bars.current = j.candles.map(([time, o, h, low, c]) => ({ t: time, o, h, l: low, c }));
          // someone looking at the past stays there when new bars arrive
          if (before && view.current.off > 0) view.current.off += bars.current.filter((b) => b.t > before).length;
          setInfo({ source: j.source, live: j.live });
          setState(j.candles.length > 1 ? "ok" : "failed");
        })
        .catch(() => !off && !bars.current.length && setState("failed"));
    void load();
    const id = window.setInterval(() => document.visibilityState === "visible" && void load(), 60_000);
    return () => {
      off = true;
      clearInterval(id);
    };
  }, [pair, tf, orbex]);

  useEffect(() => {
    // the chart and the live price have to come from the same place
    if (price && info?.live && (info.source === "Orbex") === orbex) {
      const n = bars.current.length;
      if (applyLive(bars.current, pair, tf, price) && bars.current.length > n && view.current.off > 0) view.current.off += 1;
    }
    redraw();
  }, [price, info, orbex, pair, tf, redraw, state]);

  const zoom = useCallback((by: number) => {
    view.current.step = Math.max(2.5, Math.min(40, view.current.step * by));
    redraw();
  }, [redraw]);

  useEffect(() => {
    const el = canvas.current!;
    const fingers = new Map<number, { x: number; y: number }>();
    const at = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const spread = () => {
      const [a, b] = [...fingers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, at(e));
      mouse.current = at(e);
      redraw();
    };
    const move = (e: PointerEvent) => {
      const p = at(e);
      const was = fingers.get(e.pointerId);
      if (was && fingers.size === 2) {
        const before = spread();
        fingers.set(e.pointerId, p);
        mouse.current = null;
        return zoom(spread() / (before || 1));
      }
      if (was) {
        view.current.off += (p.x - was.x) / view.current.step;
        fingers.set(e.pointerId, p);
      }
      mouse.current = p;
      redraw();
    };
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      if (e.pointerType !== "mouse") mouse.current = null;
      redraw();
    };
    const leave = () => {
      if (fingers.size) return;
      mouse.current = null;
      redraw();
    };
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || full) {
        e.preventDefault();
        zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12);
      } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        view.current.off -= e.deltaX / view.current.step;
        redraw();
      }
    };
    const size = new ResizeObserver(redraw);
    size.observe(el);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", leave);
    // on the frame, so it also works over the prices
    const frame = el.parentElement!;
    frame.addEventListener("wheel", wheel, { passive: false });
    return () => {
      size.disconnect();
      cancelAnimationFrame(raf.current);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", leave);
      frame.removeEventListener("wheel", wheel);
    };
  }, [redraw, zoom, full]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") view.current.off += 5;
    else if (e.key === "ArrowRight") view.current.off -= 5;
    else if (e.key === "+" || e.key === "=") view.current.step = Math.min(40, view.current.step * 1.2);
    else if (e.key === "-") view.current.step = Math.max(2.5, view.current.step / 1.2);
    else return;
    e.preventDefault();
    redraw();
  };

  // drag the prices down to see a wider range, up for a closer one; a double click fits the candles again
  const setTall = (v: number) => {
    view.current.tall = Math.max(0.3, Math.min(3, v));
    redraw();
  };

  const tfPill = (on: boolean) => `relative h-10 shrink-0 rounded-lg px-3 text-xs font-semibold transition-colors ${on ? "text-white" : "text-mute hover:text-white"}`;
  const pill = (on: boolean) => `h-10 shrink-0 rounded-lg px-3 text-xs font-semibold transition-colors ${on ? "bg-aq/20 text-white" : "text-mute hover:bg-white/5 hover:text-white"}`;
  const icon = "btn-ghost grid h-10 w-10 shrink-0 place-items-center p-0";
  const fullLabel = full ? t(l("Exit full screen", "إغلاق ملء الشاشة")) : t(l("Full screen", "ملء الشاشة"));
  return (
    <div data-tour="markets-chart" className={full ? "fixed inset-0 z-[70] flex flex-col bg-ink p-2 pt-[max(0.5rem,env(safe-area-inset-top))]" : "card overflow-hidden p-2"}>
      <div className="flex items-center justify-between gap-2 px-2 pb-1">
        <p className="min-w-0 text-sm font-medium text-[#c4d4ea]">
          <bdi className="text-base font-bold text-white">{market.label}</bdi>
          {info && <span className="ms-2 text-xs text-mute">{t(l("Prices:", "الأسعار:"))} <bdi>{info.source}</bdi></span>}
          {closed.includes(market.pair) && <span className="ms-2"><ClosedTag /></span>}
        </p>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => zoom(1 / 1.3)} className={icon} aria-label={t(l("Zoom out", "تصغير"))}><Minus size={15} aria-hidden /></button>
          <button type="button" onClick={() => zoom(1.3)} className={icon} aria-label={t(l("Zoom in", "تكبير"))}><Plus size={15} aria-hidden /></button>
          <button type="button" onClick={() => setFull((f) => !f)} className={icon} aria-pressed={full} aria-label={fullLabel} title={fullLabel}>
            {full ? <Minimize2 size={15} aria-hidden /> : <Maximize2 size={15} aria-hidden />}
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 px-1">
        <div dir="ltr" role="group" aria-label={t(l("Timeframe", "الفريم"))} className="relative flex">
          <GlideThumb on={tf} />
          {TFS.map((x) => <button key={x.id} type="button" aria-pressed={tf === x.id} onClick={() => setTf(x.id)} className={tfPill(tf === x.id)}>{x.label}</button>)}
        </div>
        <div className="flex">
          <button type="button" aria-pressed={line} onClick={() => setLine((v) => !v)} className={pill(line)}>{t(l("Line", "خط"))}</button>
          <button type="button" aria-pressed={avg} onClick={() => setAvg((v) => !v)} className={pill(avg)}>
            <span dir="ltr">EMA <span style={{ color: AVERAGES[0].color }}>20</span> <span style={{ color: AVERAGES[1].color }}>50</span></span>
          </button>
        </div>
      </div>
      <p dir="ltr" className="num flex min-h-[40px] flex-wrap content-start gap-x-3 leading-5 sm:min-h-[20px] px-2 pb-1 text-[11px] text-mute sm:text-xs">
        {shown && ([["O", shown.o], ["H", shown.h], ["L", shown.l], ["C", shown.c]] as const).map(([k, v]) => (
          <span key={k}>{k} <span className={shown.c >= shown.o ? "text-emerald-300" : "text-rose-300"}>{fmtPrice(v, digits)}</span></span>
        ))}
        {shown && <span className={shown.c >= shown.o ? "text-emerald-300" : "text-rose-300"}>{fmtPct(candlePct(shown.o, shown.c))}</span>}
      </p>
      <div dir="ltr" className={`relative ${full ? "min-h-0 flex-1" : "h-[min(64vh,500px)] min-h-[340px] lg:h-[min(72vh,640px)]"}`}>
        <canvas
          ref={canvas}
          tabIndex={0}
          role="img"
          aria-label={`${market.label}, ${tf}. ${t(l("Arrow keys move, plus and minus zoom.", "الأسهم للتحريك، و+ و- للتكبير والتصغير."))}`}
          onKeyDown={onKey}
          className={`absolute inset-0 h-full w-full cursor-crosshair ${full ? "touch-none" : "touch-pan-y"}`}
        />
        <div
          ref={prices}
          aria-hidden
          title={t(l("Drag to stretch, double-click to reset", "اسحب لتكبّر أو تصغّر الأسعار، ودوس مرتين لترجع"))}
          className="absolute right-0 top-0 cursor-ns-resize touch-none select-none"
          style={{ bottom: AXIS_H }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            stretch.current = { y: e.clientY, tall: view.current.tall };
          }}
          onPointerMove={(e) => stretch.current && setTall(stretch.current.tall * Math.exp(((e.clientY - stretch.current.y) / e.currentTarget.clientHeight) * 2.2))}
          onPointerUp={() => (stretch.current = null)}
          onPointerCancel={() => (stretch.current = null)}
          onDoubleClick={() => setTall(1)}
        />
        {state !== "ok" && (
          <p dir="auto" className="pointer-events-none absolute inset-0 grid place-items-center px-6 text-center text-sm text-mute">
            {state === "loading" ? t(l("Loading the chart…", "عم يحمّل الشارت…")) : t(l("This chart isn't available right now. Try another timeframe, or come back in a minute.", "هالشارت مو متوفر هلق. جرّب فريم تاني، أو ارجع بعد دقيقة."))}
          </p>
        )}
      </div>
    </div>
  );
}
