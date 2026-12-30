import { AnimatePresence, motion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, CheckCircle2, Minus, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { num } from "./lib";
import { tr } from "./tr";

// ---------------- toasts ----------------
type Toast = { id: number; msg: string; kind: "ok" | "error" };
const ToastCtx = createContext<(msg: string, kind?: Toast["kind"]) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((msg: string, kind: Toast["kind"] = "ok") => {
    const id = Date.now() + Math.random();
    setItems((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setItems((t) => t.filter((x) => x.id !== id)), kind === "error" ? 4500 : 2600);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex flex-col items-center gap-2 px-4">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8 }}
              className={`pointer-events-auto inline-flex max-w-md items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-semibold shadow-2xl backdrop-blur-xl ${
                t.kind === "error" ? "border-rose-400/50 bg-rose-950/90 text-rose-100" : "border-aq/50 bg-ink-2/95"
              }`}
            >
              {t.kind === "error" ? <TriangleAlert size={16} className="shrink-0 text-rose-300" /> : <CheckCircle2 size={16} className="shrink-0 text-emerald-300" />}
              {t.msg}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

/** Runs an async action, shows its error as a toast, and reports busy state. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <T,>(fn: () => Promise<T>, ok?: string): Promise<T | undefined> => {
      setBusy(true);
      try {
        const r = await fn();
        if (ok) toast(ok);
        return r;
      } catch (e) {
        toast(e instanceof Error ? e.message : tr("Something went wrong"), "error");
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return { run, busy };
}

// ---------------- layout bits ----------------
export function Panel({ title, action, children, className = "", pad = true, tour }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean; tour?: string }) {
  return (
    <section data-tour={tour} className={`min-w-0 rounded-2xl border border-ink-line bg-ink-3/80 ${className}`}>
      {(title || action) && (
        <header className="flex items-center gap-3 border-b border-ink-line/70 px-5 py-3.5">
          <h2 className="flex-1 text-sm font-bold">{title}</h2>
          {action}
        </header>
      )}
      <div className={pad ? "p-5" : ""}>{children}</div>
    </section>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-mute">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs leading-relaxed text-mute">{hint}</span>}
    </label>
  );
}

export function Empty({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-2xl border border-ink-line bg-ink-2 text-aq-light">
        <Icon size={22} />
      </span>
      <p className="font-bold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-mute">{text}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-white/[0.06] ${className}`} />;
}

export function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: { id: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-xl border border-ink-line bg-ink p-1">
      {options.map((o) => (
        <button
          key={String(o.id)}
          onClick={() => onChange(o.id)}
          className={`min-h-10 min-w-11 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition sm:min-h-0 sm:min-w-0 ${value === o.id ? "bg-aq-strong text-white shadow" : "text-mute hover:text-white"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  const id = useId();
  return (
    <div className="flex items-start gap-4">
      <div className="flex-1">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {hint && <p className="mt-0.5 text-xs text-mute">{hint}</p>}
      </div>
      <button
        id={id}
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full border transition before:absolute before:-inset-2.5 before:content-[''] ${checked ? "border-aq bg-aq" : "border-ink-line bg-ink"}`}
      >
        <span className={`absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow transition-all ${checked ? "start-[22px]" : "start-0.5"}`} />
      </button>
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 30, opacity: 0 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            onMouseDown={(e) => e.stopPropagation()}
            className={`max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border border-ink-line bg-ink-2 shadow-2xl sm:rounded-3xl ${wide ? "sm:max-w-3xl" : "sm:max-w-lg"}`}
          >
            <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-ink-line bg-ink-2/95 px-5 py-4 backdrop-blur">
              <h2 className="flex-1 font-bold">{title}</h2>
              <button onClick={onClose} className="grid h-10 w-10 place-items-center rounded-lg text-mute sm:h-8 sm:w-8 hover:bg-white/5 hover:text-white" aria-label={tr("Close")}>
                <X size={18} />
              </button>
            </header>
            <div className="p-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------------- numbers & charts ----------------
export function Delta({ value }: { value: number | null }) {
  if (value === null) return <span className="text-[12px] sm:text-[11px] font-bold text-emerald-300">{tr("new")}</span>;
  if (Math.abs(value) < 0.5)
    return (
      <span className="inline-flex items-center gap-0.5 text-[12px] sm:text-[11px] font-bold text-mute">
        <Minus size={12} /> 0%
      </span>
    );
  const up = value > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span dir="ltr" className={`inline-flex items-center gap-0.5 text-[12px] sm:text-[11px] font-bold ${up ? "text-emerald-300" : "text-rose-300"}`}>
      <Icon size={12} />
      {Math.abs(value) >= 1000 ? "999+" : Math.round(Math.abs(value))}%
    </span>
  );
}

export function Sparkline({ values, className = "" }: { values: number[]; className?: string }) {
  const id = useId().replace(/:/g, "");
  if (values.length < 2) return null;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 100, 28 - (v / max) * 26]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={`h-8 w-full ${className}`} aria-hidden>
      <defs>
        <linearGradient id={`sp${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="rgb(var(--aq))" stopOpacity=".35" />
          <stop offset="1" stopColor="rgb(var(--aq))" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L100,30 L0,30 Z`} fill={`url(#sp${id})`} />
      <path d={line} fill="none" stroke="rgb(var(--aq-light))" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function StatCard({ label, value, change, icon: Icon, spark, hint }: { label: string; value: number | string; change?: number | null; icon: LucideIcon; spark?: number[]; hint?: string }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-ink-line bg-ink-3/80 p-4 transition hover:border-aq/50">
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-aq/10 text-aq-light">
          <Icon size={16} />
        </span>
        <p className="min-w-0 flex-1 text-xs font-semibold leading-tight text-mute">{label}</p>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p className="text-2xl font-extrabold tabular-nums tracking-tight">{typeof value === "number" ? num(value) : value}</p>
        {change !== undefined && <Delta value={change} />}
      </div>
      {hint && <p className="text-[12px] sm:text-[11px] text-mute">{hint}</p>}
      {spark && <Sparkline values={spark} className="mt-2 opacity-80 transition group-hover:opacity-100" />}
    </div>
  );
}

type Series = { key: string; label: string; color: string; values: number[] };

/** Line/area chart with a hover readout. Plain SVG, no chart library. */
export function AreaChart({ labels, series, height = 220 }: { labels: string[]; series: Series[]; height?: number }) {
  const id = useId().replace(/:/g, "");
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const n = labels.length;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const nice = (() => {
    const p = Math.pow(10, Math.floor(Math.log10(max)));
    const m = max / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
  })();
  const W = 1000;
  const H = height;
  const pad = { t: 10, b: 24 };
  const x = (i: number) => (n <= 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v: number) => pad.t + (1 - v / nice) * (H - pad.t - pad.b);
  const move = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left) / r.width) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };
  const step = Math.max(1, Math.ceil(n / 7));
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-4">
        {series.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5 text-xs text-mute">
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} /> {s.label}
          </span>
        ))}
      </div>
      <div ref={box} dir="ltr" className="relative touch-none" onPointerMove={move} onPointerLeave={() => setHover(null)} onPointerDown={move}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full" style={{ height: H }}>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`g${id}${s.key}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={s.color} stopOpacity=".28" />
                <stop offset="1" stopColor={s.color} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <line key={f} x1="0" x2={W} y1={y(nice * f)} y2={y(nice * f)} stroke="rgb(var(--ink-line))" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />
          ))}
          {series.map((s) => {
            const d = s.values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join(" ");
            return (
              <g key={s.key}>
                <path d={`${d} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#g${id}${s.key})`} />
                <path d={d} fill="none" stroke={s.color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
              </g>
            );
          })}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="rgb(var(--aq-light))" strokeOpacity=".5" vectorEffect="non-scaling-stroke" />}
        </svg>
        {/* y-axis max label */}
        <span className="pointer-events-none absolute start-0 top-0 text-[12px] sm:text-[10px] text-mute">{num(nice)}</span>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-between text-[12px] sm:text-[10px] text-mute">
          {labels.map((lb, i) => (i % step === 0 || i === n - 1 ? <span key={i} className={`whitespace-nowrap ${i % (2 * step) === 0 ? "" : "max-sm:hidden"}`}>{lb}</span> : null)).filter(Boolean)}
        </div>
        {hover !== null && (
          <div
            className="pointer-events-none absolute top-2 z-10 min-w-36 -translate-x-1/2 rounded-xl border border-ink-line bg-ink/95 px-3 py-2 text-xs shadow-xl"
            style={{ left: `${Math.min(88, Math.max(12, (x(hover) / W) * 100))}%` }}
          >
            <p className="mb-1 font-bold">{labels[hover]}</p>
            {series.map((s) => (
              <p key={s.key} className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-1.5 text-mute">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.color }} /> {s.label}
                </span>
                <b className="tabular-nums">{num(s.values[hover])}</b>
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Ranked list with a bar behind each row. */
export function BarList({ rows, empty = tr("No data yet.") }: { rows: { label: ReactNode; value: number; key?: string }[]; empty?: string }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-mute">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-1.5">
      {rows.map((r, i) => (
        <li key={r.key ?? i} className="relative overflow-hidden rounded-lg px-3 py-2 text-sm">
          <span className="absolute inset-y-0 start-0 rounded-lg bg-aq/10" style={{ width: `${(r.value / max) * 100}%` }} />
          <span className="relative flex items-center justify-between gap-4">
            <span className="truncate text-[#c9d7ea]">{r.label}</span>
            <b className="tabular-nums">{num(r.value)}</b>
          </span>
        </li>
      ))}
    </ul>
  );
}
