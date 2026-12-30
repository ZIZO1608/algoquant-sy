import { ArrowRight, Compass, KeyRound, MessageCircle, Send, X } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { l, useI18n } from "../lib/i18n";
import { siteHref, type Site } from "../lib/site";
import { getConsent, orbexLink, track } from "../lib/track";
import { useConfig } from "../lib/config";
import { useQuota } from "../lib/quota";
import { getStyle } from "../lib/style";

const UnlockDialog = lazy(() => import("../pages/trading/Access").then((m) => ({ default: m.UnlockDialog })));

type Msg = { role: "user" | "assistant"; content: string };
const STORE = "aq_chat";
const TOUR = /\[\[tour:([a-z-]+)\|([^\]]+)\]\]/g;
const TOKEN = /\[\[go:(ai|trading|hub):([^|\]]+)\|([^\]]+)\]\]/g;

function loadMsgs(): Msg[] {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) || "[]");
  } catch {
    return [];
  }
}
/** Starts a fresh conversation on the server too (it keeps each session's history). */
function newSession() {
  try {
    sessionStorage.removeItem("aq_chat_sid");
  } catch {
    /* storage blocked */
  }
}
function sessionId() {
  try {
    let id = sessionStorage.getItem("aq_chat_sid");
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem("aq_chat_sid", id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

/** Three dots while a reply is on its way. */
export function TypingDots() {
  return (
    <span className="inline-flex gap-1 py-1" aria-label="…">
      {[0, 150, 300].map((d) => (
        <span key={d} className="h-1.5 w-1.5 animate-typing rounded-full bg-mute" style={{ animationDelay: `${d}ms` }} />
      ))}
    </span>
  );
}

/** The model sometimes leaves a button's text as "...": give it a real name then. */
const named = (label: string, fallback: string) => (/[\p{L}\p{N}]/u.test(label) ? label.trim() : fallback);

/** Renders an assistant message: [[go:site:/path|Label]] becomes a link button, [[tour:id|Label]] starts that guided tour. */
function Rich({ text, site, onGo, onTour }: { text: string; site: Site; onGo: (s: Site, p: string) => void; onTour: (id: string) => void }) {
  const { t } = useI18n();
  const links: { s: Site; p: string; label: string }[] = [];
  const tours: { id: string; label: string }[] = [];
  const plain = text.replace(TOUR, (_m, id, label) => {
    // only tours of this site
    if (id.startsWith(site === "trading" ? "trading-" : "ai-")) tours.push({ id, label: named(label, t(l("Start the tour", "ابدأ الجولة"))) });
    return "";
  });
  const body = plain.replace(TOKEN, (_m, s, p, label) => {
    // the trading site keeps to itself: no buttons to the AI site
    if (!(site === "trading" && s !== "trading")) links.push({ s: s as Site, p: p.trim(), label: named(label, t(l("Open the page", "افتح الصفحة"))) });
    return "";
  });
  return (
    <>
      <p className="whitespace-pre-wrap">{body.replace(/\*\*/g, "").replace(/\n{3,}/g, "\n\n").trim()}</p>
      {links.length + tours.length > 0 && (
        <div className="mt-3 flex flex-col gap-1.5">
          {tours.map((k) => (
            <button key={k.id} onClick={() => onTour(k.id)} className="inline-flex min-h-[40px] items-center justify-between gap-2 rounded-[10px] bg-aq-strong px-3 py-2 text-start text-xs font-bold text-white transition-opacity duration-150 hover:opacity-90">
              {k.label}
              <Compass size={14} aria-hidden />
            </button>
          ))}
          {links.map((k, i) => (
            <button
              key={i}
              onClick={() => onGo(k.s, k.p)}
              className="inline-flex min-h-[40px] items-center justify-between gap-2 rounded-[10px] border border-ink-line px-3 py-2 text-start text-xs font-medium text-aq transition-colors duration-150 hover:bg-white/5"
            >
              {k.label}
              <ArrowRight size={14} className="rtl:rotate-180" />
            </button>
          ))}
          {links.some((k) => k.s !== site) && <span className="sr-only">Opens another AlgoQuant site</span>}
        </div>
      )}
    </>
  );
}

export function AlgoChat({ site }: { site: Site }) {
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>(loadMsgs);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const cfg = useConfig();
  // the visitor's message limit (set in the admin); never shown as a count, only what to do once it is reached
  const [unlock, setUnlock] = useState(false);
  const quota = useQuota(open ? ["algo"] : [], site);
  const left = quota.left.algo ?? null;
  const used = left === 0;
  const scroller = useRef<HTMLDivElement>(null);
  // Wait until the cookie bar is answered so the two never sit on top of each other.
  const [ready, setReady] = useState(() => getConsent() !== null);
  useEffect(() => {
    const on = () => setReady(true);
    window.addEventListener("aq:consent", on);
    return () => window.removeEventListener("aq:consent", on);
  }, []);
  // other parts of the page can open the chat (the market view has an "Ask Algo" button)
  useEffect(() => {
    const show = () => {
      setReady(true);
      setOpen(true);
    };
    window.addEventListener("aq:chat", show);
    return () => window.removeEventListener("aq:chat", show);
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-30)));
    } catch {
      /* storage blocked */
    }
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [msgs]);


  const go = (s: Site, p: string) => {
    track(site, "algo_link", p, { target: s });
    if (s === site) {
      nav(p);
      if (window.innerWidth < 640) setOpen(false);
    } else window.location.href = siteHref(s, p, site);
  };

  // the tour opens the page itself; the chat closes so it doesn't cover what is being shown
  const startTour = (id: string) => {
    track(site, "algo_tour", id);
    if (window.SiteTour?.start(id)) setOpen(false);
  };

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy || used) return;
    const next: Msg[] = [...msgs, { role: "user", content }];
    setMsgs([...next, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    track(site, "algo_message");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next, site, lang, sessionId: sessionId(), ...(site === "trading" && { style: getStyle() }) }),
      });
      if (quota.fromResponse("algo", res)) track(site, "algo_limit");
      if (!res.body) throw new Error("no body");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setMsgs([...next, { role: "assistant", content: acc }]);
      }
      if (!acc) setMsgs([...next, { role: "assistant", content: t(l("No reply, please try again.", "ما وصل رد، جرّب مرة تانية.")) }]);
    } catch {
      setMsgs([...next, { role: "assistant", content: t(l("Connection problem, please try again.", "في مشكلة بالاتصال، جرّب مرة تانية.")) }]);
    } finally {
      setBusy(false);
    }
  }

  const quick =
    site === "trading"
      ? [l("Give me a tour of the trading site", "خدني بجولة على موقع التداول"), l("How do the bots work?", "كيف بتشتغل البوتات؟"), l("How do I open an Orbex account?", "كيف بفتح حساب على Orbex؟")]
      : site === "ai"
        ? [l("Give me a tour of the site", "خدني بجولة على الموقع"), l("Which AI agent fits my restaurant?", "أي وكيل بيناسب مطعمي؟"), l("I need a CRM for my company", "بدي CRM لشركتي")]
        : [l("What is AlgoQuant?", "شو هي AlgoQuant؟"), l("Show me the AI services", "فرجيني خدمات الذكاء الاصطناعي"), l("Show me the trading tools", "فرجيني أدوات التداول")];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    send(input);
  };

  if (!ready) return null;

  return (
    <>
      <button
        data-tour="algo-chat"
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-4 end-4 z-40 grid h-14 w-14 place-items-center rounded-[14px] border border-ink-line bg-ink-2 transition-colors duration-150 hover:border-[#2a4a73] sm:bottom-5 sm:end-5 sm:h-16 sm:w-16"
        aria-label={open ? t(l("Close Algo", "سكّر Algo")) : t(l("Open Algo assistant", "افتح المساعد Algo"))}
        aria-expanded={open}
      >
        {open ? <X /> : <img src="/brand/algoquant-icon-192.png" alt="" className="h-9 w-9" />}
        {!open && <span className="absolute -end-1 -top-1 h-3 w-3 rounded-full border-2 border-ink bg-emerald-400" />}
      </button>

      {open && (
          <section
            className="animate-fade-in fixed bottom-20 end-3 z-50 flex h-[min(600px,calc(100dvh-152px))] sm:h-[min(600px,calc(100dvh-110px))] w-[calc(100vw-24px)] max-w-[390px] flex-col overflow-hidden rounded-[14px] border border-ink-line bg-ink-2 shadow-[0_12px_32px_rgba(0,0,0,0.45)] sm:bottom-24 sm:end-5"
            aria-label={t(l("Algo assistant", "المساعد Algo"))}
          >
            <header className="flex items-center gap-3 border-b border-ink-line px-5 py-4">
              <img src="/brand/algoquant-icon-192.png" alt="" className="h-9 w-9" />
              <div className="flex-1">
                <p className="font-semibold">Algo</p>
                <p className="text-xs text-mute">{t(l("Your AlgoQuant guide", "دليلك بـ AlgoQuant"))}</p>
              </div>
              {msgs.length > 0 && (
                <button
                  onClick={() => {
                    setMsgs([]);
                    newSession();
                  }}
                  className="min-h-[40px] text-xs text-mute hover:text-white"
                >
                  {t(l("New chat", "محادثة جديدة"))}
                </button>
              )}
            </header>

            <div ref={scroller} className="flex-1 space-y-3 overflow-y-auto px-4 py-4 text-sm leading-relaxed">
              {msgs.length === 0 && (
                <div className="space-y-3">
                  <div className="rounded-[14px] rounded-ss-sm bg-ink-3 p-4">
                    {t(
                      l(
                        "Hi! I'm Algo. I can show you around, explain our services and trading tools, or help you choose. What are you looking for?",
                        "أهلين! أنا Algo. فيني فرجيك الموقع، اشرحلك خدماتنا وأدوات التداول، أو ساعدك تختار. شو عم تدوّر؟",
                      ),
                    )}
                  </div>
                  <div className="flex flex-col gap-2">
                    {quick.map((q) => (
                      <button key={q.en} onClick={() => send(t(q))} className="min-h-[40px] rounded-[10px] border border-ink-line px-3 py-2.5 text-start text-xs font-medium transition-colors duration-150 hover:bg-white/5">
                        {t(q)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {msgs.map((m, i) => (
                <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
                  <div className={m.role === "user" ? "max-w-[85%] rounded-[14px] rounded-se-sm bg-aq-strong px-4 py-2.5 text-white" : "max-w-[92%] rounded-[14px] rounded-ss-sm bg-ink-3 px-4 py-3"}>
                    {m.role === "assistant" ? (
                      m.content ? (
                        <Rich text={m.content} site={site} onGo={go} onTour={startTour} />
                      ) : (
                        <TypingDots />
                      )
                    ) : (
                      m.content
                    )}
                  </div>
                </div>
              ))}
            </div>

            {used && site === "trading" ? (
              <div className="space-y-3 border-t border-ink-line p-4 text-center">
                <p className="text-sm font-semibold leading-relaxed">{t(l("Open your account with Orbex and keep using all our services for free.", "افتح حسابك مع Orbex وتابع استخدام خدماتنا كلها مجاناً."))}</p>
                <a {...orbexLink("trading", "/algo-limit")} className="btn-primary h-11 w-full px-4 text-sm">{t(l("Open an Orbex account", "افتح حساب Orbex"))}</a>
                <button type="button" onClick={() => setUnlock(true)} className="btn-ghost h-10 w-full px-4 text-xs"><KeyRound size={15} /> {t(l("I have a code", "عندي كود"))}</button>
              </div>
            ) : used ? (
              <div className="flex flex-wrap items-center justify-center gap-2 border-t border-ink-line p-3">
                {cfg.whatsapp && (
                  <a
                    href={`https://wa.me/${cfg.whatsapp.replace(/\D/g, "")}`}
                    onClick={() => track(site, "whatsapp_click", undefined, { from: "algo_limit" })}
                    className="btn h-10 bg-emerald-700 px-4 text-xs text-white hover:bg-emerald-600"
                  >
                    <MessageCircle size={15} /> {t(l("Chat with us on WhatsApp", "احكينا عالواتساب"))}
                  </a>
                )}
                {site !== "trading" && (
                  <button type="button" onClick={() => go("ai", "/contact")} className="btn-ghost h-10 px-4 text-xs">
                    {t(l("Send us a message", "ابعتلنا رسالة"))}
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={submit} className="flex items-center gap-2 border-t border-ink-line p-3">
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={t(l("Ask Algo anything…", "اسأل Algo أي شي…"))}
                  className="input min-w-0 flex-1 py-2.5"
                  maxLength={1000}
                />
                <button type="submit" disabled={busy || !input.trim()} className="btn-primary h-11 w-11 shrink-0 p-0" aria-label={t(l("Send", "إرسال"))}>
                  <Send size={16} className="rtl:-scale-x-100" />
                </button>
              </form>
            )}
            {site === "trading" && (
              <p className="px-4 pb-3 text-[12px] sm:text-[10px] text-mute/80">{t(l("Algo gives information, not financial advice.", "Algo بيعطي معلومات، مو نصيحة مالية."))}</p>
            )}
          </section>
      )}
      {unlock && (
        <Suspense fallback={null}>
          <UnlockDialog onClose={() => setUnlock(false)} />
        </Suspense>
      )}
    </>
  );
}
