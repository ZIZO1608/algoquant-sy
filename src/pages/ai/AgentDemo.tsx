import { ArrowRight, Building2, ChefHat, HeartPulse, MessageCircle, RotateCcw, Send, ShoppingBag, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { TypingDots } from "../../components/AlgoChat";
import { reducedMotion } from "../../lib/chartMotion";
import { afterIntro } from "../../lib/intro";
import { l, useI18n, type L } from "../../lib/i18n";
import { track } from "../../lib/track";
import { useConfig } from "../../lib/config";
import { useQuota } from "../../lib/quota";

type Msg = { role: "user" | "assistant"; content: string };
type DemoAgent = { key: string; service: string; icon: LucideIcon; tab: L; name: string; business: L; hello: L; starters: L[] };

/** The made-up businesses match server/demo.mjs. */
const demoAgents: DemoAgent[] = [
  {
    key: "dine",
    service: "agent_dine",
    icon: ChefHat,
    tab: l("Restaurant", "مطعم"),
    name: "Dine Agent",
    business: l("Zaytouna Kitchen · Damascus", "مطبخ زيتونة · دمشق"),
    hello: l("Hi! Welcome to Zaytouna Kitchen 👋 Want to order, book a table or see the menu?", "أهلين بمطبخ زيتونة 👋 بدك تطلب، تحجز طاولة، ولا تشوف المنيو؟"),
    starters: [l("Send me the menu", "ابعتلي المنيو"), l("2 spicy shawarma to Mazzeh", "2 شاورما سبايسي عالمزة"), l("Table for 4 tonight?", "في طاولة لـ 4 الليلة؟")],
  },
  {
    key: "care",
    service: "agent_care",
    icon: HeartPulse,
    tab: l("Clinic", "عيادة"),
    name: "Care Agent",
    business: l("Shifa Dental & Skin · Damascus", "عيادة شفاء للأسنان والجلدية · دمشق"),
    hello: l("Hello, this is Shifa Clinic 🦷 How can I help you today?", "مرحبا، معك عيادة شفاء 🦷 كيف فيني ساعدك اليوم؟"),
    starters: [l("How much is teeth whitening?", "قديش سعر تبييض الأسنان؟"), l("Book me a check-up tomorrow", "احجزلي فحص بكرا"), l("Are you open on Friday?", "فاتحين يوم الجمعة؟")],
  },
  {
    key: "retail",
    service: "agent_retail",
    icon: ShoppingBag,
    tab: l("Shop", "متجر"),
    name: "Retail Agent",
    business: l("Nova Store · Aleppo", "نوفا ستور · حلب"),
    hello: l("Hey! Nova Store here 📱 Looking for a phone or accessories?", "هلا! معك نوفا ستور 📱 عم تدوّر على موبايل ولا إكسسوارات؟"),
    starters: [l("Best phone under 3.5 million?", "أحسن موبايل تحت 3.5 مليون؟"), l("Do you have iPhone 15?", "عندكن آيفون 15؟"), l("Do you deliver to Homs?", "بتوصلوا لحمص؟")],
  },
  {
    key: "stay",
    service: "agent_stay",
    icon: Building2,
    tab: l("Hotel", "فندق"),
    name: "Stay Agent",
    business: l("Al Bahr Hotel · Latakia", "فندق البحر · اللاذقية"),
    hello: l("Welcome to Al Bahr Hotel 🌊 Planning a stay with us?", "أهلا بفندق البحر 🌊 ناوي تقضي كم يوم عنا؟"),
    starters: [l("Room for 2 this weekend?", "في غرفة لشخصين هالويكند؟"), l("Is breakfast included?", "الفطور مشمول؟"), l("Family suite price for 3 nights", "سعر الجناح العائلي لـ 3 ليالي")],
  },
];

const MAX_TURNS = 8;
/** How long the agent "types" before its first hello when the page opens. */
const HELLO_MS = 1300;

/** A real chat with a demo agent. The visitor picks a business and writes anything. */
export function AgentDemo() {
  const { t, lang } = useI18n();
  const [active, setActive] = useState(demoAgents[0]);
  // one conversation per agent, so switching tabs and back keeps what was said
  const [threads, setThreads] = useState<Record<string, Msg[]>>({});
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const [greeted, setGreeted] = useState(reducedMotion);
  useEffect(() => {
    let id = 0;
    const cancel = afterIntro(() => (id = window.setTimeout(() => setGreeted(true), HELLO_MS)));
    return () => {
      cancel();
      clearTimeout(id);
    };
  }, []);
  const cfg = useConfig();
  const quota = useQuota(demoAgents.map((a) => a.key));
  // free questions left with this agent (null = no limit); 0 shows the "get it for your business" box
  const left = quota.left[active.key] ?? null;
  const used = left === 0;
  const msgs = threads[active.key] ?? [];
  const turns = msgs.filter((m) => m.role === "user").length;
  const Icon = active.icon;

  // scroll the chat itself, never the page
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [msgs]);

  const setMsgs = (key: string, m: Msg[]) => setThreads((all) => ({ ...all, [key]: m }));

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy || turns >= MAX_TURNS || used) return;
    const agent = active;
    const next: Msg[] = [...msgs, { role: "user", content }];
    setMsgs(agent.key, [...next, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    if (turns === 0) track("ai", "demo_start", undefined, { agent: agent.key });
    try {
      const res = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agent: agent.key, messages: next, lang }),
      });
      const limit = quota.fromResponse(agent.key, res);
      if (limit) {
        setMsgs(agent.key, [...next, { role: "assistant", content: await res.text() }]);
        track("ai", "demo_limit", undefined, { agent: agent.key });
        return;
      }
      if (!res.ok || !res.body) {
        const why = res.status === 429 || res.status === 503 ? await res.text() : "";
        throw new Error(why);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setMsgs(agent.key, [...next, { role: "assistant", content: acc }]);
      }
      if (!acc) throw new Error("");
    } catch (err) {
      const why = err instanceof Error && err.message;
      setMsgs(agent.key, [...next, { role: "assistant", content: why || t(l("Connection problem, please try again.", "في مشكلة بالاتصال، جرّب مرة تانية.")) }]);
    } finally {
      setBusy(false);
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    send(input);
  };

  return (
    <div className="mx-auto w-full max-w-md">
      {/* business tabs */}
      <div className="mb-3 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label={t(l("Pick a business", "اختار نوع الشغل"))}>
        {demoAgents.map((a) => {
          const TabIcon = a.icon;
          const on = a.key === active.key;
          return (
            <button
              key={a.key}
              type="button"
              role="tab"
              aria-selected={on}
              disabled={busy}
              onClick={() => setActive(a)}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors duration-150 ${
                on ? "border-[#2a4a73] bg-ink-3 text-white" : "border-ink-line text-mute hover:text-white"
              }`}
            >
              <TabIcon size={14} />
              {t(a.tab)}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col rounded-[14px] border border-ink-line bg-ink-2 p-4">
        <div className="mb-3 flex items-center gap-3 border-b border-ink-line pb-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink-3 text-mute">
            <Icon size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{active.name}</p>
            <p className="truncate text-xs text-mute">{t(active.business)}</p>
          </div>
          <span className="flex items-center gap-1.5 text-xs text-mute">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> {t(l("live", "مباشر"))}
          </span>
          {msgs.length > 0 && (
            <button type="button" disabled={busy} onClick={() => setMsgs(active.key, [])} className="grid h-9 w-9 place-items-center text-mute hover:text-white" aria-label={t(l("Start over", "من جديد"))}>
              <RotateCcw size={15} />
            </button>
          )}
        </div>

        <div ref={scroller} className="flex h-[300px] flex-col gap-2.5 overflow-y-auto overscroll-contain pe-1 text-sm" aria-live="polite">
          <div key={`${active.key}-${greeted}`} className="animate-msg-in max-w-[85%] self-start rounded-[14px] rounded-es-sm bg-ink-3 px-3.5 py-2.5">{greeted || msgs.length > 0 ? t(active.hello) : <TypingDots />}</div>
          {msgs.map((m, i) => (
            <div
              key={`${active.key}-${i}`}
              className={`animate-msg-in max-w-[85%] whitespace-pre-wrap rounded-[14px] px-3.5 py-2.5 ${m.role === "user" ? "self-end rounded-ee-sm bg-aq-strong text-white" : "self-start rounded-es-sm bg-ink-3"}`}
            >
              {m.content || <TypingDots />}
            </div>
          ))}
          {msgs.length === 0 && (
            <div className="mt-auto flex flex-wrap gap-2">
              {active.starters.map((s) => (
                <button
                  key={s.en}
                  type="button"
                  onClick={() => send(t(s))}
                  className="min-h-[40px] rounded-full border border-ink-line px-3 py-1.5 text-xs font-medium transition-colors duration-150 hover:bg-white/5"
                >
                  {t(s)}
                </button>
              ))}
            </div>
          )}
        </div>

        {used ? (
          <div className="mt-3 rounded-[10px] border border-aq/40 bg-aq/10 p-3 text-center">
            <p className="text-xs text-[#c4d4ea]">
              {t(l(`Want ${active.name} answering your own customers?`, `بدك ${active.name} يرد على زباينك إنت؟`))}
            </p>
            <div className="mt-2.5 flex flex-wrap justify-center gap-2">
              <Link to={`/contact?service=${active.service}`} onClick={() => track("ai", "demo_quote", undefined, { agent: active.key, from: "limit" })} className="btn-primary h-10 px-4 text-xs">
                {t(l("Get a quote", "اطلب عرض سعر"))}
              </Link>
              {cfg.whatsapp && (
                <a
                  href={`https://wa.me/${cfg.whatsapp.replace(/\D/g, "")}`}
                  onClick={() => track("ai", "whatsapp_click", undefined, { from: "demo_limit" })}
                  className="btn h-10 bg-emerald-700 px-4 text-xs text-white hover:bg-emerald-600"
                >
                  <MessageCircle size={15} /> WhatsApp
                </a>
              )}
            </div>
          </div>
        ) : turns >= MAX_TURNS ? (
          <p className="mt-3 rounded-[10px] border border-ink-line bg-ink-3 px-3 py-2.5 text-center text-xs text-[#c4d4ea]">
            {t(l("That's the end of the demo. Want one like this for your business?", "هون بتخلص التجربة. بدك واحد متله لشغلك؟"))}
          </p>
        ) : (
          <form onSubmit={submit} className="mt-3 flex items-center gap-2">
            <label className="sr-only" htmlFor="demo-input">
              {t(l("Your message", "رسالتك"))}
            </label>
            <input
              id="demo-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t(l("Write like a customer…", "اكتب متل الزبون…"))}
              className="input min-w-0 flex-1 py-2.5"
              maxLength={300}
              enterKeyHint="send"
            />
            <button type="submit" disabled={busy || !input.trim()} className="btn-primary h-11 w-11 shrink-0 p-0" aria-label={t(l("Send", "إرسال"))}>
              <Send size={16} className="rtl:-scale-x-100" />
            </button>
          </form>
        )}
        {left !== null && !used && (
          <p className="mt-2 text-center text-xs text-mute" aria-live="polite">
            {lang === "ar"
              ? left === 1
                ? "باقيلك سؤال واحد مجاني مع هالوكيل"
                : `باقيلك ${left} أسئلة مجانية مع هالوكيل`
              : `${left} free question${left === 1 ? "" : "s"} left with this agent`}
          </p>
        )}
      </div>

      <Link
        to={`/contact?service=${active.service}`}
        onClick={() => track("ai", "demo_quote", undefined, { agent: active.key })}
        className="mt-4 flex min-h-[44px] items-center justify-center gap-1.5 text-sm font-medium text-aq hover:underline"
      >
        {t(l(`Get ${active.name} for your business`, `بدي ${active.name} لشغلي`))}
        <ArrowRight size={15} className="nudge rtl:rotate-180" />
      </Link>
      <p className="mt-1 text-center text-xs text-mute">{t(l("Demo business. Real AI replies. Nothing is actually booked.", "شغل تجريبي. الردود ذكاء اصطناعي حقيقي. ما في حجز فعلي."))}</p>
    </div>
  );
}
