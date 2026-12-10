import { play } from "../lib/sound";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Send, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { l, useI18n } from "../lib/i18n";
import { siteHref, type Site } from "../lib/site";
import { getConsent, track } from "../lib/track";

type Msg = { role: "user" | "assistant"; content: string };
const STORE = "aq_chat";
const TOKEN = /\[\[go:(ai|trading|hub):([^|\]]+)\|([^\]]+)\]\]/g;

function loadMsgs(): Msg[] {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) || "[]");
  } catch {
    return [];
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

/** Renders an assistant message, turning [[go:site:/path|Label]] tokens into buttons. */
function Rich({ text, site, onGo }: { text: string; site: Site; onGo: (s: Site, p: string) => void }) {
  const links: { s: Site; p: string; label: string }[] = [];
  const body = text.replace(TOKEN, (_m, s, p, label) => {
    links.push({ s: s as Site, p: p.trim(), label: label.trim() });
    return "";
  });
  return (
    <>
      <p className="whitespace-pre-wrap">{body.replace(/\n{3,}/g, "\n\n").trim()}</p>
      {links.length > 0 && (
        <div className="mt-3 flex flex-col gap-1.5">
          {links.map((k, i) => (
            <button
              key={i}
              onClick={() => onGo(k.s, k.p)}
              className="group inline-flex items-center justify-between gap-2 rounded-lg border border-aq/40 bg-aq/10 px-3 py-2 text-start text-xs font-bold text-aq-light hover:bg-aq/20"
            >
              {k.label}
              <ArrowRight size={14} className="transition group-hover:translate-x-0.5 rtl:rotate-180" />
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
  const [hint, setHint] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  // Wait until the cookie bar is answered so the two never sit on top of each other.
  const [ready, setReady] = useState(() => getConsent() !== null);
  useEffect(() => {
    const on = () => setReady(true);
    window.addEventListener("aq:consent", on);
    return () => window.removeEventListener("aq:consent", on);
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-30)));
    } catch {
      /* storage blocked */
    }
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [msgs]);

  useEffect(() => {
    if (!ready || window.innerWidth < 768) return;
    const id = setTimeout(() => setHint(true), 6000);
    return () => clearTimeout(id);
  }, [ready]);

  const go = (s: Site, p: string) => {
    track(site, "algo_link", p, { target: s });
    if (s === site) {
      nav(p);
      if (window.innerWidth < 640) setOpen(false);
    } else window.location.href = siteHref(s, p, site);
  };

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content }];
    setMsgs([...next, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    play("send");
    track(site, "algo_message");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next, site, lang, sessionId: sessionId() }),
      });
      if (!res.body) throw new Error("no body");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!acc) play("receive");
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
      <AnimatePresence>
        {!open && hint && msgs.length === 0 && (
          <motion.button
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            onClick={() => setOpen(true)}
            className="fixed bottom-24 end-5 z-40 max-w-[230px] rounded-2xl rounded-ee-sm border border-ink-line bg-ink-2/95 px-4 py-3 text-start text-sm shadow-2xl backdrop-blur"
          >
            {t(l("Hi, I'm Algo 👋 Want a quick tour?", "أهلين، أنا Algo 👋 بدك جولة سريعة؟"))}
          </motion.button>
        )}
      </AnimatePresence>

      <motion.button
        onClick={() => {
          setOpen((o) => !o);
          setHint(false);
        }}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        className="fixed bottom-4 end-4 z-40 grid h-14 w-14 place-items-center rounded-2xl sm:bottom-5 sm:end-5 sm:h-16 sm:w-16 border border-aq/50 bg-ink-2 shadow-[0_10px_40px_-8px_rgba(8,155,251,.7)]"
        aria-label={open ? "Close Algo" : "Open Algo assistant"}
      >
        {open ? <X /> : <img src="/brand/algoquant-icon-192.png" alt="" className="h-9 w-9" />}
        {!open && <span className="absolute -end-1 -top-1 h-3.5 w-3.5 rounded-full border-2 border-ink bg-emerald-400" />}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.section
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: "spring", damping: 26, stiffness: 320 }}
            className="fixed bottom-20 end-3 z-50 flex h-[min(600px,calc(100dvh-110px))] sm:bottom-24 w-[calc(100vw-24px)] max-w-[390px] flex-col overflow-hidden rounded-3xl border border-ink-line bg-ink-2/95 shadow-2xl backdrop-blur-xl sm:end-5"
            aria-label="Algo assistant"
          >
            <header className="flex items-center gap-3 border-b border-ink-line bg-gradient-to-r from-aq/20 to-transparent px-5 py-4">
              <img src="/brand/algoquant-icon-192.png" alt="" className="h-9 w-9" />
              <div className="flex-1">
                <p className="font-extrabold">Algo</p>
                <p className="text-xs text-mute">{t(l("Your AlgoQuant guide", "دليلك بـ AlgoQuant"))}</p>
              </div>
              {msgs.length > 0 && (
                <button onClick={() => setMsgs([])} className="text-xs text-mute hover:text-white">
                  {t(l("New chat", "محادثة جديدة"))}
                </button>
              )}
            </header>

            <div ref={scroller} className="flex-1 space-y-3 overflow-y-auto px-4 py-4 text-sm leading-relaxed">
              {msgs.length === 0 && (
                <div className="space-y-3">
                  <div className="rounded-2xl rounded-ss-sm bg-ink-3 p-4">
                    {t(
                      l(
                        "Hi! I'm Algo. I can show you around, explain our services and trading tools, or help you choose. What are you looking for?",
                        "أهلين! أنا Algo. فيني فرجيك الموقع، اشرحلك خدماتنا وأدوات التداول، أو ساعدك تختار. شو عم تدوّر؟",
                      ),
                    )}
                  </div>
                  <div className="flex flex-col gap-2">
                    {quick.map((q) => (
                      <button key={q.en} onClick={() => send(t(q))} className="inline-flex items-center gap-2 rounded-xl border border-ink-line px-3 py-2.5 text-start text-xs font-semibold hover:border-aq/60 hover:bg-aq/10">
                        <Sparkles size={14} className="shrink-0 text-aq-light" />
                        {t(q)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {msgs.map((m, i) => (
                <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
                  <div className={m.role === "user" ? "max-w-[85%] rounded-2xl rounded-se-sm bg-aq px-4 py-2.5 text-white" : "max-w-[92%] rounded-2xl rounded-ss-sm bg-ink-3 px-4 py-3"}>
                    {m.role === "assistant" ? (
                      m.content ? (
                        <Rich text={m.content} site={site} onGo={go} />
                      ) : (
                        <span className="inline-flex gap-1">
                          {[0, 1, 2].map((d) => (
                            <motion.span key={d} className="h-1.5 w-1.5 rounded-full bg-aq-light" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ duration: 1, repeat: Infinity, delay: d * 0.15 }} />
                          ))}
                        </span>
                      )
                    ) : (
                      m.content
                    )}
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={submit} className="flex items-center gap-2 border-t border-ink-line p-3">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t(l("Ask Algo anything…", "اسأل Algo أي شي…"))}
                className="input flex-1 py-2.5"
                maxLength={1000}
              />
              <button type="submit" data-sound="none" disabled={busy || !input.trim()} className="btn-primary h-11 w-11 p-0" aria-label="Send">
                <Send size={16} className="rtl:-scale-x-100" />
              </button>
            </form>
            {site === "trading" && (
              <p className="px-4 pb-3 text-[10px] text-mute/80">{t(l("Algo gives information, not financial advice.", "Algo بيعطي معلومات، مو نصيحة مالية."))}</p>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
