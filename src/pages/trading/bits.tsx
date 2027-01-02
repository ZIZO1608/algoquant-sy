import { ArrowDown, ArrowDownUp, ArrowUp, Bell, BellRing, Check, ChevronDown, X, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { MarketIcon } from "../../components/MarketIcon";
import { IndicatorIcon } from "../../components/IndicatorIcon";
import { Select } from "../../components/Select";
import { FORMULA, INDICATORS, INSTRUMENTS, TF_LABEL, type IndicatorId, type Tf } from "../../content/indicators";
import { riskLine } from "../../content/trading";
import { useConfig } from "../../lib/config";
import { l, useI18n, type Lang, type L } from "../../lib/i18n";
import { useAccount } from "../../lib/account";
import { CHART, STYLE_NAME, STYLE_TFS, useStyle } from "../../lib/style";
import { addAlert, askSignIn, removeAlert, useDesk } from "../../lib/my";

// Small pieces shared by the newer trading pages (opportunities, market view, desk, submissions, MetaTrader link).

/** Loads JSON and, when `every` is set, refreshes it while the tab is visible. */
export function useApi<T>(url: string, every = 0) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const wanted = useRef(url);
  wanted.current = url;
  const load = useCallback(
    () =>
      fetch(url)
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        // the address changed meanwhile (another market or style): a late answer to the old one is dropped
        .then((j: T) => wanted.current === url && (setData(j), setFailed(false)))
        .catch(() => wanted.current === url && setFailed(true)),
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

/** A closed part of the page. `force` opens it, for a link that points inside. */
export function Fold({ id, title, note, force, tour, children }: { id: string; title: L; note?: ReactNode; force: boolean; tour?: string; children: ReactNode }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(force);
  useEffect(() => {
    if (force) setOpen(true);
  }, [force]);
  return (
    <section id={id} data-tour={tour} className="scroll-mt-24 rounded-[14px] border border-ink-line">
      <h2>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3 text-start sm:px-5">
          <span><b className="block">{t(title)}</b>{note && <span className="block text-sm font-normal text-mute">{note}</span>}</span>
          <ChevronDown size={18} className={`shrink-0 text-mute transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </h2>
      {open && <div className="animate-fade-in border-t border-ink-line p-3 sm:p-5">{children}</div>}
    </section>
  );
}

/** A centred window; Escape and a press outside close it, and the focus goes back where it was. */
export function Dialog({ title, onClose, wide = false, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    (box.current?.querySelector<HTMLElement>("input, select, textarea, [role=combobox]") ?? box.current)?.focus();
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
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`animate-pop-in w-full ${wide ? "max-w-2xl" : "max-w-md"} rounded-2xl border border-ink-line bg-ink-2 p-5 shadow-2xl outline-none sm:p-6`}>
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

/** Which way an indicator has to turn before we send a message. */
export type AlertSide = "buy" | "sell" | "any";
const SIDES: { id: AlertSide; name: L; note: L; icon: LucideIcon; c: string }[] = [
  { id: "buy", name: l("Goes up", "يطلع"), note: l("It gives a buy signal", "يعطي إشارة شراء"), icon: ArrowUp, c: "text-emerald-300" },
  { id: "sell", name: l("Goes down", "ينزل"), note: l("It gives a sell signal", "يعطي إشارة بيع"), icon: ArrowDown, c: "text-rose-300" },
  { id: "any", name: l("Both", "التنين"), note: l("Every change", "كل تغيير"), icon: ArrowDownUp, c: "text-aq-light" },
];
export const sideText = (side?: string): L => (side === "buy" ? l("goes up (buy signal)", "يطلع (إشارة شراء)") : side === "sell" ? l("goes down (sell signal)", "ينزل (إشارة بيع)") : l("changes its signal", "يغيّر إشارته"));

function SidePicker({ value, onChange }: { value: AlertSide; onChange: (s: AlertSide) => void }) {
  const { t } = useI18n();
  return (
    <div role="radiogroup" aria-label={t(l("When it", "لما"))} className="grid grid-cols-3 gap-1.5">
      {SIDES.map((s) => (
        <button key={s.id} type="button" role="radio" aria-checked={value === s.id} title={t(s.note)} onClick={() => onChange(s.id)} className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-1.5 text-sm font-semibold transition-colors ${value === s.id ? "border-aq bg-aq/15 text-white" : "border-ink-line text-mute hover:text-white"}`}>
          <s.icon size={15} className={s.c} aria-hidden /> {t(s.name)}
        </button>
      ))}
    </div>
  );
}

type SignalOf = { symbol: string; tf: Tf; ind: IndicatorId; label: string } & ({ k: number; p?: undefined; src?: undefined } | { p: number[]; src: string; k?: undefined });
/** Bell on one setting of an indicator: choose up, down or both, change it, or turn it off. */
export function SignalAlert({ wide = false, ...s }: SignalOf & { wide?: boolean }) {
  const { t } = useI18n();
  const on = useDesk().alerts.find((a) => a.kind === "signal" && a.active && a.symbol === s.symbol && a.spec.tf === s.tf && a.spec.ind === s.ind && (s.p ? String(a.spec.p) === String(s.p) && a.spec.src === s.src : a.spec.k === s.k));
  const guest = useAccount()?.signedIn === false;
  const [open, setOpenRaw] = useState(false);
  const setOpen = (v: boolean) => (v && guest && !on ? askSignIn() : setOpenRaw(v));
  const [bad, setBad] = useState(false);
  const text = on ? t(l(`Alert on: ${s.label} ${sideText(on.spec.side).en}`, `التنبيه شغّال: لما ${s.label} ${sideText(on.spec.side).ar}`)) : t(l(`Tell me when ${s.label} goes up or down`, `خبرني لما ${s.label} يطلع أو ينزل`));
  const run = (p: Promise<unknown>) => {
    setBad(false);
    p.then(() => setOpen(false)).catch(() => setBad(true));
  };
  const Icon = on ? BellRing : Bell;
  return (
    <>
      {wide ? (
        <button type="button" onClick={() => setOpen(true)} className="btn-primary px-4 text-sm"><Icon size={16} /> {on ? t(l("Alert is on", "التنبيه شغّال")) : t(l("Alert me", "نبّهني"))}</button>
      ) : (
        <button type="button" aria-pressed={!!on} aria-label={text} title={text} onClick={() => setOpen(true)} className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg transition-colors hover:bg-white/5 ${on ? "text-aq-light" : "text-mute hover:text-white"}`}>
          <Icon size={18} />
        </button>
      )}
      {open && (
        <Dialog title={t(l("When should we alert you?", "إيمتى ننبّهك؟"))} onClose={() => setOpen(false)}>
          <p className="mb-4 text-sm text-mute">
            <b className="text-white">{t(marketName(s.symbol))}</b> · <bdi dir="ltr" className="text-white">{s.label}</bdi> · {t(TF_LABEL[s.tf])}
          </p>
          <div className="space-y-2">
            {SIDES.map((x) => {
              const now = on && (on.spec.side ?? "any") === x.id;
              return (
                <button key={x.id} type="button" aria-pressed={!!now} onClick={() => run(addAlert({ kind: "signal", symbol: s.symbol, tf: s.tf, ind: s.ind, k: s.k, p: s.p, src: s.src, side: x.id }))} className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl border px-4 text-start transition-colors ${now ? "border-aq bg-aq/15" : "border-ink-line hover:bg-white/5"}`}>
                  <x.icon size={20} className={x.c} aria-hidden />
                  <span className="flex-1"><b className="block">{t(x.name)}</b><span className="text-xs text-mute">{t(x.note)}</span></span>
                  {now && <Check size={18} className="text-aq-light" aria-hidden />}
                </button>
              );
            })}
          </div>
          {bad && <p role="alert" className="mt-3 text-sm text-rose-300">{t(l("Couldn't save it. Try again in a moment.", "ما انحفظ. جرّب كمان شوي."))}</p>}
          {on && <button type="button" onClick={() => run(removeAlert(on.id))} className="btn-ghost mt-3 w-full">{t(l("Turn the alert off", "طفّي التنبيه"))}</button>}
        </Dialog>
      )}
    </>
  );
}

type AlertKind = "signal" | "opportunity" | "price";
/** The alert form: an indicator going up or down, a new opportunity, or a price. In a window, and in the home hero. */
export function AlertForm({ symbol, last, kind: first = "price", fixed = false, onSaved }: { symbol?: string; last?: number | null; kind?: AlertKind; /** the market is chosen elsewhere on the page */ fixed?: boolean; onSaved: () => void }) {
  const { t } = useI18n();
  const { features } = useConfig();
  const [kind, setKind] = useState<AlertKind>(first);
  const [picked, setSym] = useState(symbol ?? "XAUUSD");
  const sym = fixed && symbol ? symbol : picked;
  const [dir, setDir] = useState<"above" | "below">("above");
  const [price, setPrice] = useState("");
  const [ind, setInd] = useState<IndicatorId>("rsi");
  const style = useStyle();
  const [ownTf, setTf] = useState<Tf | null>(null);
  // indicator alerts are checked once an hour, so the hourly chart is the fastest they can follow
  const tfs: Tf[] = style === "scalp" ? ["H1"] : STYLE_TFS[style];
  const tf = ownTf && tfs.includes(ownTf) ? ownTf : tfs.at(-1)!;
  const [side, setSide] = useState<AlertSide>("any");
  const [state, setState] = useState<"" | "busy" | "error">("");
  const std = FORMULA[ind].vars.map((v) => v.std);
  const guest = useAccount()?.signedIn === false;
  const save = async () => {
    if (guest) return askSignIn();
    setState("busy");
    try {
      await addAlert(kind === "price" ? { kind, symbol: sym, price: Number(price), dir } : kind === "signal" ? { kind, symbol: sym, ind, tf, p: std, src: "close", side } : { kind, symbol: sym, style });
      setState("");
      onSaved();
    } catch (e) {
      setState((e as Error).message === "sign_in" ? "" : "error");
    }
  };
  const kinds: [AlertKind, L][] = [["signal", l("Indicator", "مؤشر")], ...(features.opportunities ? ([["opportunity", l("Opportunity", "فرصة")]] as [AlertKind, L][]) : []), ["price", l("Price", "سعر")]];
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="flex rounded-xl border border-ink-line bg-ink p-1">
        {kinds.map(([k, name]) => (
          <button key={k} type="button" aria-pressed={kind === k} className={`min-h-[40px] flex-1 rounded-lg px-2 text-sm font-semibold ${kind === k ? "bg-aq/20 text-white" : "text-mute hover:text-white"}`} onClick={() => setKind(k)}>{t(name)}</button>
        ))}
      </div>
      {!fixed && (
        <Field label={t(l("Market", "السوق"))}>
          <Select withIcon value={sym} onChange={setSym} options={INSTRUMENTS.map((i) => ({ value: i.id, label: t(i.name), icon: <MarketIcon id={i.id} /> }))} />
        </Field>
      )}
      {kind === "signal" && (
        <>
          <div className="grid grid-cols-[1.4fr_1fr] gap-2">
            <Select aria-label={t(l("Indicator", "المؤشر"))} value={ind} onChange={setInd} options={INDICATORS.map((i) => ({ value: i.id, label: t(i.name), icon: <IndicatorIcon id={i.id} size={28} className="shrink-0" /> }))} />
            <Select aria-label={t(l("Timeframe", "الفريم"))} value={tf} onChange={setTf} options={tfs.map((x) => ({ value: x, label: t(CHART[x]) }))} />
          </div>
          <SidePicker value={side} onChange={setSide} />
          <p className="text-xs text-mute">
            {t(l("Usual numbers:", "الأرقام المعتادة:"))} <bdi dir="ltr" className="text-[#c4d4ea]">{INDICATORS.find((i) => i.id === ind)!.label(std)}</bdi> ·{" "}
            <Link to={`/indicators/${ind}?s=${sym}&tf=${tf}`} className="font-semibold text-aq-light">{t(l("find better ones", "لاقي أرقام أحسن"))}</Link>
          </p>
        </>
      )}
      {kind === "opportunity" && <p className="text-sm leading-relaxed text-mute">{t(l(`We'll write to you when a new ${{ scalp: "scalping", day: "day-trading", swing: "long-term" }[style]} opportunity on ${marketName(sym).en} passes our checks.`, `منبعتلك أول ما تنزل فرصة جديدة على ${marketName(sym).ar} (${STYLE_NAME[style].ar}) ناجحة بفحوصاتنا.`))}</p>}
      {kind === "price" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label={t(l("When it goes", "لما يصير"))}>
            <Select withIcon value={dir} onChange={setDir} options={[{ value: "above", label: t(l("Above", "أعلى من")), icon: <ArrowUp size={16} className="my-1.5 text-emerald-300" aria-hidden /> }, { value: "below", label: t(l("Below", "أدنى من")), icon: <ArrowDown size={16} className="my-1.5 text-rose-300" aria-hidden /> }]} />
          </Field>
          <Field label={t(l("Price", "السعر"))} hint={last && sym === symbol ? `${t(l("Now", "هلق"))} ${fmtPx(last)}` : undefined}>
            <input className="input num" dir="ltr" inputMode="decimal" required value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} />
          </Field>
        </div>
      )}
      {state === "error" && <p role="alert" className="text-sm text-rose-300">{t(kind === "price" ? l("Couldn't save it. Check the price and try again.", "ما انحفظ. تأكّد من السعر وجرّب مرة تانية.") : l("Couldn't save it. Try again in a moment.", "ما انحفظ. جرّب كمان شوي."))}</p>}
      <button className="btn-primary w-full" disabled={state === "busy" || (kind === "price" && !(Number(price) > 0))}>
        <Bell size={16} /> {t(l("Save the alert", "احفظ التنبيه"))}
      </button>
      {guest && <p className="text-center text-xs text-mute">{t(l("Alerts need a free account.", "التنبيهات بدها حساب مجاني."))}</p>}
    </form>
  );
}

export function AlertSaved() {
  const { t } = useI18n();
  const push = useDesk().push;
  return (
    <p className="text-sm leading-relaxed text-[#c4d4ea]">
      {push
        ? t(l("We'll notify this device, and the message will also be on your desk.", "رح يوصلك إشعار على هالجهاز، والرسالة بتضل كمان بمساحتك."))
        : t(l("The message will wait on your desk. To get it on your phone too, press “Get updates” at the bottom of the page.", "الرسالة رح تستناك بمساحتك. وإذا بدك ياها توصل لموبايلك، اضغط «وصّلني الجديد» بأسفل الصفحة."))}
    </p>
  );
}

/** "Tell me when…" in a window. */
export function AlertDialog({ symbol, last, kind, onClose }: { symbol?: string; last?: number | null; kind?: AlertKind; onClose: () => void }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  if (!done)
    return (
      <Dialog title={t(l("Tell me when…", "خبرني لما…"))} onClose={onClose}>
        <AlertForm symbol={symbol} last={last} kind={kind} onSaved={() => setDone(true)} />
      </Dialog>
    );
  return (
    <Dialog title={t(l("Alert saved", "انحفظ التنبيه"))} onClose={onClose}>
      <AlertSaved />
      <div className="mt-5 flex gap-2">
        <Link to="/my" onClick={onClose} className="btn-primary flex-1">{t(l("Open my desk", "افتح مساحتي"))}</Link>
        <button type="button" className="btn-ghost flex-1" onClick={onClose}>{t(l("Done", "تمام"))}</button>
      </div>
    </Dialog>
  );
}
