import { Bell, BellOff, BellRing, Check, Share, SquarePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { l, useI18n } from "../lib/i18n";
import { currentSubscription, deviceLabel, pushState, subscribe, type PushState } from "../lib/push";
import type { Site } from "../lib/site";
import { TOPICS } from "../lib/topics";
import { track } from "../lib/track";
import { linkPush } from "../lib/my";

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

const TOPICS_KEY = "aq_push_topics";
const savedTopics = (all: string[]) => {
  try {
    const v = JSON.parse(localStorage.getItem(TOPICS_KEY) || "null");
    return Array.isArray(v) ? all.filter((t) => v.includes(t)) : all;
  } catch {
    return all;
  }
};
const saveTopics = (v: string[]) => {
  try {
    localStorage.setItem(TOPICS_KEY, JSON.stringify(v));
  } catch {
    /* storage blocked */
  }
};
const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** Bell in the site header: visitors opt in to push notifications from AlgoQuant and pick what they want to hear about. */
export function NotifyButton({ site }: { site: Site }) {
  const { t, lang } = useI18n();
  const topicList = TOPICS[site === "trading" ? "trading" : "ai"];
  const allIds = topicList.map((x) => x.id);
  const [topics, setTopics] = useState<string[]>(() => savedTopics(allIds));
  const [state, setState] = useState<PushState | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    pushState(() => flag()).then(setState);
  }, []);

  // when the menu opens, read what the server has for this browser (topics can differ after a reinstall)
  useEffect(() => {
    if (!open || state !== "on") return;
    currentSubscription()
      .then((sub) => sub && post("/api/push/me", { endpoint: sub.endpoint }).then((r) => r.json()))
      .then((me) => {
        if (!me) return;
        if (!me.subscribed) {
          setFlag(false);
          setState("off");
          return;
        }
        const list = me.topics === "all" ? allIds : allIds.filter((id) => String(me.topics).split(",").includes(id));
        setTopics(list);
        saveTopics(list);
      })
      .catch(() => null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, state]);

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
      const chosen = topics.length ? topics : allIds;
      const res = await post("/api/push/subscribe", { subscription: sub.toJSON(), site, lang, device: deviceLabel().slice(0, 16), topics: chosen });
      if (!res.ok) throw new Error("server");
      setTopics(chosen);
      saveTopics(chosen);
      setFlag(true);
      setState("on");
      track(site, "push_optin");
      // personal alerts from the desk reach this device too
      if (site === "trading") void linkPush();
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
      await post("/api/push/unsubscribe", { endpoint: sub.endpoint }).catch(() => null);
    }
    setFlag(false);
    setTopics(allIds);
    saveTopics(allIds);
    setState("off");
    setBusy(false);
  };

  const toggleTopic = async (id: string) => {
    const next = topics.includes(id) ? topics.filter((x) => x !== id) : [...topics, id];
    // nothing left to follow means notifications are off
    if (!next.length) return turnOff();
    const prev = topics;
    setTopics(next);
    saveTopics(next);
    setErr("");
    try {
      const sub = await currentSubscription();
      if (!sub) throw new Error("no subscription");
      const res = await post("/api/push/topics", { endpoint: sub.endpoint, topics: next });
      if (!res.ok) throw new Error("server");
    } catch {
      setTopics(prev);
      saveTopics(prev);
      setErr(t(l("Couldn't save that. Try again.", "ما انحفظ التغيير. جرّب كمان مرة.")));
    }
  };

  const topicPicker = (
    <ul className="mt-3 space-y-1.5">
      {topicList.map((x) => {
        const on = topics.includes(x.id);
        return (
          <li key={x.id}>
            <button
              type="button"
              role="checkbox"
              aria-checked={on}
              disabled={busy}
              onClick={() => (state === "on" ? toggleTopic(x.id) : setTopics(on ? topics.filter((y) => y !== x.id) : [...topics, x.id]))}
              className={`flex w-full items-start gap-2.5 rounded-[10px] border px-3 py-2 text-start transition-colors duration-150 ${on ? "border-[#2a4a73] bg-ink-3" : "border-ink-line hover:border-[#2a4a73]"}`}
            >
              <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border ${on ? "border-aq-strong bg-aq-strong text-white" : "border-ink-line"}`}>
                {on && <Check size={12} strokeWidth={3} />}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium">{t(x.label)}</span>
                <span className="block text-xs text-mute">{t(x.hint)}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );

  const Icon = state === "on" ? BellRing : state === "denied" ? BellOff : Bell;
  const pitch =
    site === "trading"
      ? l("Get an alert when new bots land in the Bot Vault, plus market updates and offers.", "خليك أول من يعرف لما ينزل بوت جديد بالـ Bot Vault، مع تحديثات السوق والعروض.")
      : l("Get news on new AI agents, launches and special offers. No spam.", "وصلك جديد وكلاء الذكاء الاصطناعي والإطلاقات والعروض الخاصة. بدون إزعاج.");

  return (
    <div className="relative" ref={box}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-[#c4d4ea] hover:text-white"
        aria-expanded={open}
      >
        <Icon size={16} className="text-mute" />
        {state === "on" ? t(l("Updates on", "الإشعارات شغّالة")) : t(l("Get updates", "وصّلني الجديد"))}
      </button>
      {open && (
          <div
            className="animate-fade-in absolute bottom-full start-0 z-50 mb-2 w-[min(20rem,calc(100vw-2.5rem))] rounded-[14px] border border-ink-line bg-ink-2 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
          >
            <div className="mb-2 flex items-center gap-2">
              <img src="/app/icon-192.png" alt="" className="h-8 w-8 rounded-lg" />
              <p className="flex-1 text-sm font-semibold">{t(l("AlgoQuant notifications", "إشعارات AlgoQuant"))}</p>
              <button onClick={() => setOpen(false)} className="-my-1 -me-2 grid h-10 w-10 place-items-center sm:m-0 sm:h-8 sm:w-8 text-mute hover:text-white" aria-label={t(l("Close", "سكّر"))}>
                <X size={16} />
              </button>
            </div>

            {state === "needs-install" && (
              <div className="space-y-2 text-sm text-[#c9d7ea]">
                <p>{t(l("On iPhone, notifications work from the AlgoQuant app on your Home Screen:", "عالآيفون، الإشعارات بتشتغل من تطبيق AlgoQuant على الشاشة الرئيسية:"))}</p>
                <ol className="space-y-1.5">
                  <li className="flex items-center gap-2">
                    <Share size={15} className="shrink-0 text-mute" /> {t(l("Tap Share in Safari", "اضغط زر المشاركة بـ Safari"))}
                  </li>
                  <li className="flex items-center gap-2">
                    <SquarePlus size={15} className="shrink-0 text-mute" /> {t(l("Choose “Add to Home Screen”", "اختار «إضافة إلى الشاشة الرئيسية»"))}
                  </li>
                  <li className="flex items-center gap-2">
                    <Bell size={15} className="shrink-0 text-mute" /> {t(l("Open AlgoQuant from the Home Screen and tap “Get updates” at the bottom of the page", "افتح AlgoQuant من الشاشة الرئيسية واضغط «وصّلني الجديد» بأسفل الصفحة"))}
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
                {topicPicker}
                <button onClick={turnOn} disabled={busy || !topics.length} className="btn-primary mt-3 w-full py-2.5 text-xs">
                  <BellRing size={15} /> {busy ? "…" : t(l("Turn on notifications", "فعّل الإشعارات"))}
                </button>
              </>
            )}

            {state === "on" && (
              <>
                <p className="text-sm text-[#c9d7ea]">{t(l("You're in. Choose what you want to hear about:", "تمام، اختار شو بدك يوصلك:"))}</p>
                {topicPicker}
                <button onClick={turnOff} disabled={busy} className="btn-ghost mt-3 w-full py-2.5 text-xs">
                  <BellOff size={15} /> {t(l("Turn off", "إيقاف الإشعارات"))}
                </button>
              </>
            )}
            {err && <p className="mt-2 text-xs text-amber-300">{err}</p>}
          </div>
      )}
    </div>
  );
}
