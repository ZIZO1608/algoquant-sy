import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellOff, BellRing, Share, SquarePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { l, useI18n } from "../lib/i18n";
import { currentSubscription, deviceLabel, pushState, subscribe, type PushState } from "../lib/push";
import type { Site } from "../lib/site";
import { track } from "../lib/track";

const FLAG = "aq_push_visitor";
const flag = () => {
  try {
    return localStorage.getItem(FLAG) === "1";
  } catch {
    return false;
  }
};
const setFlag = (on: boolean) => {
  try {
    if (on) localStorage.setItem(FLAG, "1");
    else localStorage.removeItem(FLAG);
  } catch {
    /* storage blocked */
  }
};

/** Bell in the site header: visitors opt in to push notifications from AlgoQuant. */
export function NotifyButton({ site }: { site: Site }) {
  const { t, lang } = useI18n();
  const [state, setState] = useState<PushState | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    pushState(() => flag()).then(setState);
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  if (!state || state === "unsupported") return null;

  const turnOn = async () => {
    setBusy(true);
    setErr("");
    try {
      const { publicKey } = await fetch("/api/push/key").then((r) => r.json());
      const sub = await subscribe(publicKey);
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON(), site, lang, device: deviceLabel().slice(0, 16) }),
      });
      if (!res.ok) throw new Error("server");
      setFlag(true);
      setState("on");
      track(site, "push_optin");
    } catch {
      setErr(t(l("Couldn't turn on notifications. Check your browser settings and try again.", "ما زبط تفعيل الإشعارات. شيك على إعدادات المتصفح وجرّب كمان مرة.")));
      setState(await pushState(() => flag()));
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    const sub = await currentSubscription().catch(() => null);
    if (sub) {
      await fetch("/api/push/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => null);
    }
    setFlag(false);
    setState("off");
    setBusy(false);
  };

  const Icon = state === "on" ? BellRing : state === "denied" ? BellOff : Bell;
  const pitch =
    site === "trading"
      ? l("Get an alert when new bots land in the Bot Vault, plus market updates and offers.", "خليك أول من يعرف لما ينزل بوت جديد بالـ Bot Vault، مع تحديثات السوق والعروض.")
      : l("Get news on new AI agents, launches and special offers. No spam.", "وصلك جديد وكلاء الذكاء الاصطناعي والإطلاقات والعروض الخاصة. بدون إزعاج.");

  return (
    <div className="relative" ref={box}>
      <button
        onClick={() => setOpen((o) => !o)}
        className={`relative grid h-10 w-10 place-items-center rounded-xl border bg-white/5 transition hover:border-aq/60 ${state === "on" ? "border-aq/50 text-aq-light" : "border-ink-line"}`}
        aria-label={t(l("Notifications", "الإشعارات"))}
        aria-expanded={open}
      >
        <Icon size={17} />
        {state === "off" && <span className="absolute end-2 top-2 h-2 w-2 animate-pulse rounded-full bg-aq" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="absolute end-0 top-full z-50 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-ink-line bg-ink-2/95 p-4 shadow-2xl backdrop-blur-xl"
          >
            <div className="mb-2 flex items-center gap-2">
              <img src="/app/icon-192.png" alt="" className="h-8 w-8 rounded-lg" />
              <p className="flex-1 text-sm font-bold">{t(l("AlgoQuant notifications", "إشعارات AlgoQuant"))}</p>
              <button onClick={() => setOpen(false)} className="text-mute hover:text-white" aria-label="Close">
                <X size={16} />
              </button>
            </div>

            {state === "needs-install" && (
              <div className="space-y-2 text-sm text-[#c9d7ea]">
                <p>{t(l("On iPhone, notifications work from the AlgoQuant app on your Home Screen:", "عالآيفون، الإشعارات بتشتغل من تطبيق AlgoQuant على الشاشة الرئيسية:"))}</p>
                <ol className="space-y-1.5">
                  <li className="flex items-center gap-2">
                    <Share size={15} className="shrink-0 text-aq-light" /> {t(l("Tap Share in Safari", "اضغط زر المشاركة بـ Safari"))}
                  </li>
                  <li className="flex items-center gap-2">
                    <SquarePlus size={15} className="shrink-0 text-aq-light" /> {t(l("Choose “Add to Home Screen”", "اختار «إضافة إلى الشاشة الرئيسية»"))}
                  </li>
                  <li className="flex items-center gap-2">
                    <Bell size={15} className="shrink-0 text-aq-light" /> {t(l("Open AlgoQuant from the Home Screen and tap the bell", "افتح AlgoQuant من الشاشة الرئيسية واضغط الجرس"))}
                  </li>
                </ol>
              </div>
            )}

            {state === "denied" && (
              <p className="text-sm text-[#c9d7ea]">
                {t(l("Notifications are blocked for this site. Allow them in your browser's site settings, then come back.", "الإشعارات محظورة لهالموقع. اسمح فيها من إعدادات الموقع بالمتصفح وارجع."))}
              </p>
            )}

            {state === "off" && (
              <>
                <p className="text-sm text-[#c9d7ea]">{t(pitch)}</p>
                <button onClick={turnOn} disabled={busy} className="btn-primary mt-3 w-full py-2.5 text-xs">
                  <BellRing size={15} /> {busy ? "…" : t(l("Turn on notifications", "فعّل الإشعارات"))}
                </button>
              </>
            )}

            {state === "on" && (
              <>
                <p className="text-sm text-[#c9d7ea]">{t(l("You're in. We'll only send things worth knowing.", "تمام، رح نبعتلك بس الأشياء المهمة."))}</p>
                <button onClick={turnOff} disabled={busy} className="btn-ghost mt-3 w-full py-2.5 text-xs">
                  <BellOff size={15} /> {t(l("Turn off", "إيقاف الإشعارات"))}
                </button>
              </>
            )}
            {err && <p className="mt-2 text-xs text-amber-300">{err}</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
