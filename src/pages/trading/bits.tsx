import { Bell, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { INSTRUMENTS } from "../../content/indicators";
import { riskLine } from "../../content/trading";
import { l, useI18n, type Lang, type L } from "../../lib/i18n";
import { addAlert, useDesk } from "../../lib/my";

// Small pieces shared by the newer trading pages (opportunities, market view, desk, submissions, MetaTrader link).

/** Loads JSON and, when `every` is set, refreshes it while the tab is visible. */
export function useApi<T>(url: string, every = 0) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(
    () =>
      fetch(url)
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((j: T) => (setData(j), setFailed(false)))
        .catch(() => setFailed(true)),
    [url],
  );
  useEffect(() => {
    void load();
    if (!every) return;
    const id = window.setInterval(() => document.visibilityState === "visible" && void load(), every);
    return () => clearInterval(id);
  }, [load, every]);
  return { data, failed, reload: load, setData };
}

export const marketName = (symbol: string): L => INSTRUMENTS.find((i) => i.id === symbol)?.name ?? l(symbol, symbol);
export const fmtPx = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: v < 10 ? 4 : 2, maximumFractionDigits: v < 10 ? 5 : 2 });
export const pct = (v: number, d = 2) => `${v > 0 ? "+" : ""}${v.toFixed(d)}%`;
export const tone = (v: number) => (v > 0 ? "text-emerald-300" : v < 0 ? "text-rose-300" : "text-white");
export const fmtWhen = (iso: string, lang: Lang) => new Intl.DateTimeFormat(lang === "ar" ? "ar-u-nu-latn" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export function Risk() {
  const { t } = useI18n();
  return <p className="mt-6 text-xs leading-relaxed text-mute/80">{t(riskLine)}</p>;
}
export const Loading = () => (
  <div className="space-y-3" aria-busy>
    {[0, 1, 2].map((i) => (
      <div key={i} className="h-36 animate-pulse rounded-[14px] border border-ink-line bg-ink-2" />
    ))}
  </div>
);
export function Empty({ title, text, children }: { title: L; text?: L; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="card flex flex-col items-center py-14 text-center">
      <h2 className="mb-2 text-xl font-bold">{t(title)}</h2>
      {text && <p className="max-w-md text-sm text-mute">{t(text)}</p>}
      {children && <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div>}
    </div>
  );
}
export const LOAD_FAILED = l("Couldn't load this right now. Try again in a moment.", "ما قدرنا نحمّل هالقسم هلق. جرّب كمان شوي.");

export function Side({ side }: { side: 1 | -1 }) {
  const { t } = useI18n();
  return <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${side === 1 ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"}`}>{side === 1 ? t(l("BUY", "شراء")) : t(l("SELL", "بيع"))}</span>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-[#c4d4ea]">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-mute">{hint}</span>}
    </label>
  );
}

/** A centred window; Escape and a press outside close it, and the focus goes back where it was. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    (box.current?.querySelector<HTMLElement>("input, select, textarea") ?? box.current)?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab" || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input, select, textarea")];
      if (!all.length) return;
      const edge = e.shiftKey ? all[0] : all[all.length - 1];
      if (document.activeElement === edge || !box.current.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? all[all.length - 1] : all[0]).focus();
      }
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", key);
      back?.focus?.();
    };
  }, []);
  return createPortal(
    <div className="animate-fade-in fixed inset-0 z-[80] grid place-items-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="animate-pop-in w-full max-w-md rounded-2xl border border-ink-line bg-ink-2 p-5 shadow-2xl outline-none sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label={t(l("Close", "إغلاق"))} className="-me-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-mute hover:bg-white/5 hover:text-white">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** "Tell me when…": a price level, or the next opportunity on a market. */
export function AlertDialog({ symbol, last, onClose }: { symbol?: string; last?: number | null; onClose: () => void }) {
  const { t } = useI18n();
  const [kind, setKind] = useState<"price" | "opportunity">("price");
  const [sym, setSym] = useState(symbol ?? "XAUUSD");
  const [dir, setDir] = useState<"above" | "below">("above");
  const [price, setPrice] = useState("");
  const [state, setState] = useState<"" | "busy" | "done" | "error">("");
  const push = useDesk().push;
  const save = async () => {
    setState("busy");
    try {
      await addAlert(kind === "price" ? { kind, symbol: sym, price: Number(price), dir } : { kind, symbol: sym });
      setState("done");
    } catch {
      setState("error");
    }
  };
  const tab = (on: boolean) => `min-h-[44px] flex-1 rounded-lg px-3 text-sm font-semibold ${on ? "bg-aq/20 text-white" : "text-mute hover:text-white"}`;
  if (state === "done")
    return (
      <Dialog title={t(l("Alert saved", "انحفظ التنبيه"))} onClose={onClose}>
        <p className="text-sm leading-relaxed text-[#c4d4ea]">
          {push
            ? t(l("We'll notify this device, and the message will also be on your desk.", "رح يوصلك إشعار على هالجهاز، والرسالة بتضل كمان بمساحتك."))
            : t(l("The message will wait on your desk. To get it on your phone too, press “Get updates” at the bottom of the page.", "الرسالة رح تستناك بمساحتك. وإذا بدك ياها توصل لموبايلك، اضغط «وصّلني الجديد» بأسفل الصفحة."))}
        </p>
        <div className="mt-5 flex gap-2">
          <Link to="/my" onClick={onClose} className="btn-primary flex-1">{t(l("Open my desk", "افتح مساحتي"))}</Link>
          <button type="button" className="btn-ghost flex-1" onClick={onClose}>{t(l("Done", "تمام"))}</button>
        </div>
      </Dialog>
    );
  return (
    <Dialog title={t(l("Tell me when…", "خبرني لما…"))} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="flex rounded-xl border border-ink-line bg-ink p-1">
          <button type="button" aria-pressed={kind === "price"} className={tab(kind === "price")} onClick={() => setKind("price")}>{t(l("A price is reached", "السعر يوصل لرقم"))}</button>
          <button type="button" aria-pressed={kind === "opportunity"} className={tab(kind === "opportunity")} onClick={() => setKind("opportunity")}>{t(l("A new opportunity", "تنزل فرصة جديدة"))}</button>
        </div>
        <Field label={t(l("Market", "السوق"))}>
          <select className="input" value={sym} onChange={(e) => setSym(e.target.value)}>
            {INSTRUMENTS.map((i) => <option key={i.id} value={i.id}>{t(i.name)}</option>)}
          </select>
        </Field>
        {kind === "price" && (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t(l("When it goes", "لما يصير"))}>
              <select className="input" value={dir} onChange={(e) => setDir(e.target.value as "above" | "below")}>
                <option value="above">{t(l("Above", "أعلى من"))}</option>
                <option value="below">{t(l("Below", "أدنى من"))}</option>
              </select>
            </Field>
            <Field label={t(l("Price", "السعر"))} hint={last && sym === symbol ? `${t(l("Now", "هلق"))} ${fmtPx(last)}` : undefined}>
              <input className="input num" dir="ltr" inputMode="decimal" required value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} />
            </Field>
          </div>
        )}
        {state === "error" && <p role="alert" className="text-sm text-rose-300">{t(l("Couldn't save it. Check the price and try again.", "ما انحفظ. تأكّد من السعر وجرّب مرة تانية."))}</p>}
        <button className="btn-primary w-full" disabled={state === "busy" || (kind === "price" && !(Number(price) > 0))}>
          <Bell size={16} /> {t(l("Save the alert", "احفظ التنبيه"))}
        </button>
      </form>
    </Dialog>
  );
}
