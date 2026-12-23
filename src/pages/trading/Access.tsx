import { Gift, KeyRound, Lock, MessageCircle } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useConfig } from "../../lib/config";
import { l, useI18n } from "../../lib/i18n";
import { orbexLink, track } from "../../lib/track";
import { Dialog } from "./bits";
import type { Opportunity } from "./Opportunities";

// The free trial. Every visitor gets the whole site for a few days; after that the open opportunities show the market,
// the direction and the reasons, and the entry, stop and target wait for an access code from the team.

/** An opportunity with its entry, stop and target: they are null once the visitor's free days are over. */
export type WithLevels = Opportunity & { entry: number; stop: number; target: number };
export const hasLevels = (o: Opportunity): o is WithLevels => o.entry != null && o.stop != null && o.target != null;

export type Access = { full: boolean; trial: boolean; unlocked: boolean; endsAt: string | null; daysLeft: number | null };

let cached: Access | null = null;
let pending: Promise<Access | null> | null = null;
const listeners = new Set<(a: Access) => void>();
const share = (a: Access) => {
  cached = a;
  listeners.forEach((f) => f(a));
};

/** This visitor's access, loaded once per page view and shared by every part that needs it. */
export function useAccess() {
  const [a, setA] = useState<Access | null>(cached);
  useEffect(() => {
    listeners.add(setA);
    if (!cached)
      pending ??= fetch("/api/my/access")
        .then((r) => (r.ok ? r.json() : null))
        .then((j: Access | null) => (j && share(j), j))
        .catch(() => null)
        .finally(() => (pending = null));
    return () => void listeners.delete(setA);
  }, []);
  return a;
}

/** WhatsApp link with the message already written, so asking for a code is one tap. */
function useAskLink() {
  const { whatsapp } = useConfig();
  const { t } = useI18n();
  const text = t(l("Hi, I opened my Orbex account and I'd like my AlgoQuant access code. My Orbex account number: ", "مرحبا، فتحت حسابي على Orbex وبدي كود التفعيل تبع AlgoQuant. رقم حسابي على Orbex: "));
  const digits = (whatsapp || "").replace(/\D/g, "");
  return digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : "";
}

export function UnlockDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const ask = useAskLink();
  const [code, setCode] = useState("");
  const [state, setState] = useState<"" | "busy" | "bad" | "done" | "error">("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setState("busy");
    const r = await fetch("/api/my/unlock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) }).catch(() => null);
    track("trading", "access_unlock", location.pathname, { ok: Boolean(r?.ok) });
    if (r?.ok) {
      setState("done");
      share(await r.json());
      setTimeout(() => location.reload(), 900);
    } else setState(r && r.status < 500 && r.status !== 429 ? "bad" : "error");
  };
  return (
    <Dialog title={t(l("Enter your access code", "دخّل كود التفعيل"))} onClose={onClose}>
      {state === "done" ? (
        <p className="text-sm leading-relaxed text-emerald-300">{t(l("Done. Everything is open on this browser.", "تمام. كل شي صار مفتوح على هالمتصفح."))}</p>
      ) : (
        <form onSubmit={submit}>
          <p className="text-sm leading-relaxed text-[#c4d4ea]">{t(l("Open your account on Orbex through us, then ask our team on WhatsApp for your code. One code opens one browser.", "افتح حسابك على Orbex عن طريقنا، وبعدها اطلب الكود من فريقنا على واتساب. كل كود بيفتح متصفح واحد."))}</p>
          <input
            className="input mt-4 text-center font-mono tracking-widest"
            dir="ltr"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="AQ-XXXX-XXXX"
            autoComplete="off"
            maxLength={20}
            aria-label={t(l("Access code", "كود التفعيل"))}
          />
          {(state === "bad" || state === "error") && (
            <p role="alert" className="mt-2 text-sm text-rose-300">
              {t(state === "bad" ? l("This code isn't right, or it was used already.", "هالكود مو صحيح، أو انستعمل قبل.") : l("Couldn't check it right now. Try again in a moment.", "ما قدرنا نتأكد منه هلق. جرّب كمان شوي."))}
            </p>
          )}
          <button type="submit" disabled={state === "busy" || code.replace(/[^A-Z0-9]/gi, "").length < 8} className="btn-primary mt-4 w-full"><KeyRound size={16} /> {t(l("Unlock", "فعّل"))}</button>
          {ask && <a href={ask} target="_blank" rel="noreferrer" className="btn-ghost mt-2 w-full"><MessageCircle size={16} /> {t(l("Ask for a code on WhatsApp", "اطلب كود على واتساب"))}</a>}
        </form>
      )}
    </Dialog>
  );
}

/** In place of the entry, stop and target once the free days are over. */
export function LockedLevels({ compact }: { compact?: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const cells = [l("Entry", "الدخول"), l("Stop", "الوقف"), l("Target", "الهدف")];
  return (
    <div className="relative overflow-hidden rounded-xl border border-aq/30 bg-aq/[0.06] p-3.5">
      <div className="grid grid-cols-3 gap-2" aria-hidden>
        {cells.map((k) => (
          <div key={k.en} className="rounded-lg border border-ink-line bg-ink/60 px-2.5 py-1.5">
            <p className="text-[11px] text-mute">{t(k)}</p>
            <p dir="ltr" className="num select-none font-bold text-white/70 blur-[5px] rtl:text-right">8,888.88</p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-start gap-2.5">
        <Lock size={18} className="mt-0.5 shrink-0 text-aq-light" />
        <p className="text-sm leading-relaxed text-[#c4d4ea]">
          <b className="text-white">{t(l("Your free days are over.", "خلصت أيامك المجانية."))}</b>{" "}
          {t(compact ? l("Open an Orbex account to see the levels.", "افتح حساب على Orbex لتشوف الأسعار.") : l("You still see the market, the direction and why. Open your account on Orbex through us and get a code to see the entry, stop and target again.", "لسا بتشوف السوق والاتجاه وليش. افتح حسابك على Orbex عن طريقنا وخود كود لترجع تشوف الدخول والوقف والهدف."))}
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <a {...orbexLink("trading", "/locked")} className="btn-primary min-h-[40px] flex-1 px-3 text-sm">{t(l("Open an Orbex account", "افتح حساب Orbex"))}</a>
        <button type="button" onClick={() => setOpen(true)} className="btn-ghost min-h-[40px] px-3 text-sm"><KeyRound size={15} /> {t(l("I have a code", "عندي كود"))}</button>
      </div>
      {open && <UnlockDialog onClose={() => setOpen(false)} />}
    </div>
  );
}

/** A slim line over the board: the days left while the trial runs, the way back in once it's over. */
export function TrialBar({ className = "mb-5" }: { className?: string }) {
  const { t } = useI18n();
  const a = useAccess();
  const [open, setOpen] = useState(false);
  if (!a || !a.trial || a.unlocked) return null;
  const left = a.daysLeft ?? 0;
  return (
    <div className={`${className} flex flex-col gap-3 rounded-2xl border px-4 py-3 text-sm sm:flex-row sm:items-center sm:gap-4 ${a.full ? "border-emerald-400/25 bg-emerald-400/[0.06]" : "border-amber-400/30 bg-amber-400/[0.07]"}`}>
      <span className="flex min-w-0 flex-1 items-center gap-2.5">
        {a.full ? <Gift size={18} className="shrink-0 text-emerald-300" /> : <Lock size={18} className="shrink-0 text-amber-300" />}
        <span className="leading-relaxed">
          {a.full ? (
            <>
              <b className="text-white">{t(l("Free trial: everything is open.", "تجربة مجانية: كل شي مفتوح."))}</b>{" "}
              <span className="text-[#c4d4ea]">{left <= 1 ? t(l("Last day.", "آخر يوم.")) : t(l(`${left} days left.`, `باقيلك ${left} أيام.`))}</span>
            </>
          ) : (
            <>
              <b className="text-white">{t(l("Free trial over.", "خلصت التجربة المجانية."))}</b>{" "}
              <span className="text-[#c4d4ea]">{t(l("The entry, stop and target are locked.", "الدخول والوقف والهدف صاروا مقفولين."))}</span>
            </>
          )}
        </span>
      </span>
      <span className="flex shrink-0 gap-2">
        {!a.full && <a {...orbexLink("trading", "/trial")} className="btn-primary min-h-[38px] px-3 text-xs">{t(l("Open an Orbex account", "افتح حساب Orbex"))}</a>}
        <button type="button" onClick={() => setOpen(true)} className="btn-ghost min-h-[38px] px-3 text-xs"><KeyRound size={14} /> {t(l("I have a code", "عندي كود"))}</button>
      </span>
      {open && <UnlockDialog onClose={() => setOpen(false)} />}
    </div>
  );
}
