import { AnimatePresence, motion, useScroll } from "framer-motion";
import { ArrowRight, Check, CheckCircle2, MessageCircle } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { Shell, type NavItem } from "../../components/Shell";
import { Aurora, CountUp, HorizontalScroll, Magnetic, Parallax, ScrollLine, ScrollMarquee, ScrollText, SplitWords, SpotCard, ZoomReveal } from "../../components/motion";
import { PageHero, PriceTag, Reveal, SectionHead } from "../../components/ui";
import { agents, core, launch, reach, serviceGroups, socialPoints, steps, type Item } from "../../content/ai";
import { useConfig } from "../../lib/config";
import { l, useI18n } from "../../lib/i18n";
import { track } from "../../lib/track";

const nav: NavItem[] = [
  { to: "/", label: l("Home", "الرئيسية") },
  {
    to: "#services",
    label: l("Services", "الخدمات"),
    children: serviceGroups.map((g) => ({ to: g.to, label: g.label, desc: g.desc })),
  },
  { to: "/contact", label: l("Contact", "تواصل") },
];

function ItemCard({ item, i }: { item: Item; i: number }) {
  const { t } = useI18n();
  const Icon = item.icon;
  return (
    <Reveal delay={(i % 3) * 0.08} className="h-full">
      <SpotCard className="flex h-full flex-col">
        <div className="mb-5 grid h-12 w-12 place-items-center rounded-xl border border-aq/40 bg-gradient-to-br from-aq/25 to-aq/5 text-aq-light transition duration-500 group-hover/spot:rotate-[-8deg] group-hover/spot:scale-110">
          <Icon size={22} />
        </div>
        {item.tag && <span className="chip mb-3 self-start">{t(item.tag)}</span>}
        <h3 className="mb-2 text-lg font-bold">{t(item.name)}</h3>
        <p className="mb-5 text-sm leading-relaxed text-mute">{t(item.desc)}</p>
        <PriceTag k={item.key} />
      </SpotCard>
    </Reveal>
  );
}

/** Animated agent conversation for the hero. */
function ChatDemo() {
  const { lang } = useI18n();
  const script =
    lang === "ar"
      ? [
          { me: false, text: "مرحبا! بدي اطلب شاورما لشخصين 🌯" },
          { me: true, text: "أكيد! بدك عادي ولا سبايسي؟ والتوصيل لوين؟" },
          { me: false, text: "سبايسي، عالعزيزية" },
          { me: true, text: "تم ✅ طلبك جاهز خلال 25 دقيقة. المجموع 85,000 ل.س" },
        ]
      : [
          { me: false, text: "Hi! Can I book a table for 4 tonight? 🍽️" },
          { me: true, text: "Of course! What time works for you, 8:00 or 9:30?" },
          { me: false, text: "8:00 please" },
          { me: true, text: "Done ✅ Table for 4 at 8:00. See you tonight!" },
        ];
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    const id = setInterval(() => setN((x) => (x >= script.length + 2 ? 0 : x + 1)), 1400);
    return () => clearInterval(id);
  }, [lang, script.length]);
  return (
    <div className="relative mx-auto w-full max-w-sm">
      <div className="absolute -inset-10 rounded-full bg-aq/20 blur-3xl" />
      <div className="relative rounded-[28px] border border-ink-line bg-ink-2/90 p-4 shadow-2xl backdrop-blur">
        <div className="mb-4 flex items-center gap-3 border-b border-ink-line pb-3">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-aq/20 text-lg">🍴</span>
          <div className="flex-1">
            <p className="text-sm font-bold">Dine Agent</p>
            <p className="flex items-center gap-1 text-xs text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> online 24/7
            </p>
          </div>
          <MessageCircle size={18} className="text-mute" />
        </div>
        <div className="flex h-[260px] flex-col gap-2.5 overflow-hidden">
          <AnimatePresence initial={false}>
            {script.slice(0, Math.min(n, script.length)).map((m, i) => (
              <motion.div
                key={`${lang}-${i}`}
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm ${m.me ? "self-end rounded-ee-sm bg-aq text-white" : "self-start rounded-es-sm bg-ink-3"}`}
              >
                {m.text}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function CtaBand() {
  const { t } = useI18n();
  return (
    <section className="wrap mt-24">
      <ZoomReveal className="relative border border-aq/40 bg-gradient-to-br from-aq/25 via-ink-2 to-ink-2 p-8 sm:p-12">
        <div className="grid-bg absolute inset-0 opacity-60" />
        <div className="relative flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="h-section mb-3">{t(l("Ready to put AI to work?", "جاهز تشغّل الذكاء الاصطناعي عندك؟"))}</h2>
            <p className="lead max-w-xl">{t(l("Tell us about your business. We reply with a clear plan and price.", "احكيلنا عن شغلك، ومنرجعلك بخطة وسعر واضحين."))}</p>
          </div>
          <Magnetic>
            <Link to="/contact" className="btn-primary px-7 py-4 text-base">
              {t(l("Get a quote", "اطلب عرض سعر"))} <ArrowRight size={18} className="rtl:rotate-180" />
            </Link>
          </Magnetic>
        </div>
      </ZoomReveal>
    </section>
  );
}

function Process() {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 75%", "end 55%"] });
  return (
    <section className="wrap mt-28 grid gap-12 lg:grid-cols-[1fr_1.2fr]">
      <div className="lg:sticky lg:top-32 lg:self-start">
        <SectionHead kicker={l("How we work", "كيف منشتغل")} title={l("From first call to launch", "من أول اتصال للإطلاق")} lead={l("Five clear steps. You always know what happens next.", "خمس خطوات واضحة. دايماً بتعرف شو الخطوة الجاية.")} />
      </div>
      <div ref={ref} className="relative space-y-6 ps-14">
        <ScrollLine progress={scrollYProgress} />
        {steps.map((s, i) => (
          <Reveal key={i} delay={0.05} className="relative">
            <span className="absolute -start-14 top-5 grid h-10 w-10 place-items-center rounded-full border border-aq/60 bg-ink text-sm font-extrabold text-aq-light shadow-[0_0_20px_rgba(8,155,251,.35)]">
              0{i + 1}
            </span>
            <SpotCard tilt={false}>
              <h3 className="mb-1.5 text-lg font-bold">{t(s.name)}</h3>
              <p className="text-sm leading-relaxed text-mute">{t(s.desc)}</p>
            </SpotCard>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function Stats() {
  const { t } = useI18n();
  const items = [
    { v: "24/7", k: l("Always answering your customers", "دايماً عم يرد على زباينك") },
    { v: "6", k: l("Ready AI agents by industry", "وكلاء جاهزين حسب القطاع") },
    { v: "2", k: l("Languages: Arabic & English", "لغتين: عربي وإنكليزي") },
    { v: "100%", k: l("Built on your brand", "مبني على هوية علامتك") },
  ];
  return (
    <section className="wrap mt-24">
      <div className="grid overflow-hidden rounded-3xl border border-ink-line bg-ink-2/50 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((x, i) => (
          <Reveal key={i} delay={i * 0.08} className="border-ink-line p-8 [&:not(:last-child)]:border-b sm:[&:nth-child(odd)]:border-e lg:border-b-0 lg:[&:not(:last-child)]:border-e">
            <CountUp value={x.v} className="block text-5xl font-extrabold text-gradient" />
            <p className="mt-3 text-sm text-mute">{t(x.k)}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function AgentShowcase() {
  const { t } = useI18n();
  return (
    <section className="mt-28">
      <HorizontalScroll
        header={<SectionHead kicker={l("Algo Agents", "الوكلاء")} title={l("Meet your new *team*", "تعرّف على *فريقك الجديد*")} lead={l("Six AI agents, each trained for one kind of business.", "ستة وكلاء، كل واحد مدرّب لنوع شغل.")} />}
      >
        {agents.map((a, i) => {
          const Icon = a.icon;
          return (
            <SpotCard key={a.key} tilt={false} className="flex shrink-0 flex-col p-7 lg:h-[380px] lg:w-[360px]">
              <div className="mb-8 flex items-start justify-between">
                <span className="grid h-16 w-16 place-items-center rounded-2xl border border-aq/40 bg-gradient-to-br from-aq/30 to-transparent text-aq-light">
                  <Icon size={30} />
                </span>
                <span className="text-5xl font-extrabold text-ink-line" dir="ltr">0{i + 1}</span>
              </div>
              {a.tag && <span className="chip mb-3 self-start">{t(a.tag)}</span>}
              <h3 className="mb-2 text-2xl font-extrabold">{t(a.name)}</h3>
              <p className="mb-6 text-sm leading-relaxed text-mute">{t(a.desc)}</p>
              <Link to="/agents" className="mt-auto inline-flex items-center gap-1.5 text-sm font-bold text-aq-light">
                {t(l("See details", "التفاصيل"))} <ArrowRight size={15} className="rtl:rotate-180" />
              </Link>
            </SpotCard>
          );
        })}
      </HorizontalScroll>
    </section>
  );
}

function Manifesto() {
  const { t } = useI18n();
  return (
    <section className="wrap mt-28 max-w-4xl">
      <p className="kicker mb-6">{t(l("Why AlgoQuant", "ليش AlgoQuant"))}</p>
      <ScrollText
        className="text-2xl font-bold leading-snug sm:text-4xl"
        text={t(
          l(
            "Your customers write at midnight. Your stock changes every hour. Your team can't be everywhere. We build the AI, the systems and the websites that carry the load, in Arabic and English, so you can focus on growing.",
            "زباينك بيكتبوا نص الليل. مخزونك بيتغيّر كل ساعة. وفريقك ما فيه يكون بكل مكان. نحنا منبني الذكاء الاصطناعي والأنظمة والمواقع اللي بتحمل الحمل عنك، بالعربي والإنكليزي، لتركّز إنت على النمو.",
          ),
        )}
      />
    </section>
  );
}

function Home() {
  const { t } = useI18n();
  return (
    <>
      <section className="relative overflow-hidden pb-20 pt-32 sm:pt-40">
        <Aurora />
        <div className="grid-bg pointer-events-none absolute inset-0" />
        <div className="wrap relative grid items-center gap-14 lg:grid-cols-[1.15fr_1fr]">
          <div>
            <motion.span initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="chip mb-6">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-aq-light" /> ai.algoquant-sy.com
            </motion.span>
            <SplitWords text={t(l("AI that works for your business, *24/7.*", "ذكاء اصطناعي بيشتغل لشغلك، *24/7.*"))} className="h-display mb-6" delay={0.1} />
            <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }} className="lead mb-8 max-w-xl">
              {t(
                l(
                  "AI agents that talk to your customers, systems that run your operations, and websites that sell. Built for you in Arabic and English.",
                  "وكلاء ذكاء اصطناعي بيحكوا مع زباينك، أنظمة بتدير شغلك، ومواقع بتبيع. مبنية إلك بالعربي والإنكليزي.",
                ),
              )}
            </motion.p>
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.65 }} className="flex flex-wrap gap-3">
              <Magnetic>
                <Link to="/agents" className="btn-primary px-6 py-3.5">
                  {t(l("Explore AI agents", "شوف الوكلاء"))} <ArrowRight size={17} className="rtl:rotate-180" />
                </Link>
              </Magnetic>
              <Link to="/contact" className="btn-ghost px-6 py-3.5">
                {t(l("Talk to us", "احكي معنا"))}
              </Link>
            </motion.div>
          </div>
          <motion.div initial={{ opacity: 0, scale: 0.9, rotate: -2 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ delay: 0.4, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}>
            <Parallax speed={-0.2}>
              <ChatDemo />
            </Parallax>
          </motion.div>
        </div>
      </section>

      <section className="space-y-3 border-y border-ink-line bg-ink-2/30 py-8">
        <ScrollMarquee speed={420}>
          {Array.from({ length: 3 }).flatMap((_, k) =>
            ["AI AGENTS", "CRM", "ERP", "POS", "WEBSITES", "AUTOMATIONS"].map((w, i) => (
              <span key={`${k}-${i}`} className="stroke-text whitespace-nowrap text-5xl font-extrabold tracking-tight sm:text-7xl">
                {w} <span className="text-aq">✦</span>
              </span>
            )),
          )}
        </ScrollMarquee>
        <div className="flex justify-end">
          <ScrollMarquee speed={-260}>
            {[...agents, ...core, ...launch, ...agents, ...core, ...launch].map((a, i) => {
              const Icon = a.icon;
              return (
                <span key={i} className="inline-flex items-center gap-2.5 whitespace-nowrap text-lg font-bold text-[#c9d7ea]">
                  <Icon size={20} className="text-aq" /> {a.name.en}
                </span>
              );
            })}
          </ScrollMarquee>
        </div>
      </section>

      <Manifesto />

      <section id="services" className="wrap mt-28">
        <SectionHead kicker={l("What we build", "شو منبني")} title={l("Four ways to grow with *AlgoQuant*", "أربع طرق لتكبر مع *AlgoQuant*")} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {serviceGroups.map((g, i) => {
            const Icon = g.icon;
            return (
              <Reveal key={g.to} delay={i * 0.08} className="h-full">
                <SpotCard className="h-full p-0">
                  <Link to={g.to} className="flex h-full flex-col p-6">
                    <span className="mb-10 grid h-14 w-14 place-items-center rounded-2xl border border-aq/40 bg-gradient-to-br from-aq/25 to-transparent text-aq-light transition duration-500 group-hover/spot:scale-110">
                      <Icon size={26} />
                    </span>
                    <span className="mb-1 text-xs font-bold text-aq-light/70">0{i + 1}</span>
                    <h3 className="mb-1.5 text-lg font-bold">{t(g.label)}</h3>
                    <p className="mb-6 text-sm text-mute">{t(g.desc)}</p>
                    <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-bold text-aq-light">
                      {t(l("Explore", "اكتشف"))} <ArrowRight size={15} className="transition group-hover/spot:translate-x-1 rtl:rotate-180 rtl:group-hover/spot:-translate-x-1" />
                    </span>
                  </Link>
                </SpotCard>
              </Reveal>
            );
          })}
        </div>
      </section>

      <Stats />
      <AgentShowcase />
      <Process />
      <CtaBand />
    </>
  );
}

function Agents() {
  return (
    <>
      <PageHero
        kicker={l("ai.algoquant-sy.com · Algo Agents", "ai.algoquant-sy.com · الوكلاء")}
        title={l("An AI agent for every business", "وكيل ذكاء اصطناعي لكل شغل")}
        lead={l(
          "Agents that answer customers, take orders and book appointments 24/7 on your website, WhatsApp, Instagram and Facebook.",
          "وكلاء بيردّوا على الزباين، بياخدوا الطلبات وبيحجزوا المواعيد 24/7 على موقعك وواتساب وإنستغرام وفيسبوك.",
        )}
      />
      <section className="wrap grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {agents.map((a, i) => (
          <ItemCard key={a.key} item={a} i={i} />
        ))}
      </section>
      <IncludedStrip
        items={[l("Your brand voice", "أسلوب علامتك"), l("Arabic & English", "عربي وإنكليزي"), l("Lead capture", "جمع العملاء"), l("Conversation dashboard", "لوحة المحادثات")]}
        title={l("Every agent includes", "كل وكيل بيتضمّن")}
      />
      <CtaBand />
    </>
  );
}

function IncludedStrip({ title, items }: { title: ReturnType<typeof l>; items: ReturnType<typeof l>[] }) {
  const { t } = useI18n();
  return (
    <section className="wrap mt-10">
      <Reveal className="flex flex-wrap items-center gap-3 rounded-2xl border border-ink-line bg-ink-2/50 p-5">
        <span className="me-2 font-bold">{t(title)}</span>
        {items.map((x) => (
          <span key={x.en} className="inline-flex items-center gap-1.5 text-sm text-[#c9d7ea]">
            <CheckCircle2 size={16} className="text-aq" /> {t(x)}
          </span>
        ))}
      </Reveal>
    </section>
  );
}

function DashboardMock() {
  const bars = [42, 58, 51, 70, 64, 82, 76, 90];
  return (
    <Reveal className="card mt-10 overflow-hidden p-0" dir="ltr">
      <div className="flex items-center gap-2 border-b border-ink-line px-5 py-3">
        {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
          <span key={c} className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />
        ))}
        <span className="ms-3 text-xs text-mute">core.algoquant · dashboard</span>
      </div>
      <div className="grid gap-4 p-5 md:grid-cols-[180px_1fr]">
        <div className="hidden space-y-2 md:block">
          {["Dashboard", "Customers", "Sales", "Inventory", "Invoices", "Reports"].map((x, i) => (
            <div key={x} className={`rounded-lg px-3 py-2 text-sm ${i === 0 ? "bg-aq/15 font-bold text-aq-light" : "text-mute"}`}>
              {x}
            </div>
          ))}
        </div>
        <div>
          <div className="mb-4 grid grid-cols-3 gap-3">
            {[["Sales", "$48.2k"], ["Orders", "1,284"], ["Customers", "3,910"]].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-ink-line bg-ink p-3">
                <p className="text-xs text-mute">{k}</p>
                <p className="text-lg font-extrabold">{v}</p>
              </div>
            ))}
          </div>
          <div className="flex h-40 items-end gap-2 rounded-xl border border-ink-line bg-ink p-4">
            {bars.map((h, i) => (
              <motion.div
                key={i}
                className="flex-1 rounded-t-md bg-gradient-to-t from-aq-deep to-aq-light"
                initial={{ height: 0 }}
                whileInView={{ height: `${h}%` }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.06, duration: 0.6 }}
              />
            ))}
          </div>
        </div>
      </div>
    </Reveal>
  );
}

function Systems() {
  return (
    <>
      <PageHero
        kicker={l("ai.algoquant-sy.com · AlgoQuant Core", "ai.algoquant-sy.com · AlgoQuant Core")}
        title={l("Run your whole business from one dashboard", "دير كل شغلك من لوحة تحكم وحدة")}
        lead={l("CRM, ERP and POS systems built around how your team actually works.", "أنظمة CRM و ERP و POS مبنية على طريقة شغل فريقك الحقيقية.")}
      />
      <section className="wrap">
        <div className="grid gap-4 md:grid-cols-3">
          {core.map((c, i) => (
            <ItemCard key={c.key} item={c} i={i} />
          ))}
        </div>
        <DashboardMock />
      </section>
      <CtaBand />
    </>
  );
}

function Websites() {
  return (
    <>
      <PageHero
        kicker={l("ai.algoquant-sy.com · AlgoQuant Launch", "ai.algoquant-sy.com · AlgoQuant Launch")}
        title={l("Websites that load fast and sell", "مواقع سريعة وبتبيع")}
        lead={l("From a one-page campaign to a full online store, designed for your brand.", "من صفحة حملة وحدة لمتجر إلكتروني كامل، مصمّمة على هوية علامتك.")}
      />
      <section className="wrap grid gap-4 sm:grid-cols-2">
        {launch.map((c, i) => (
          <ItemCard key={c.key} item={c} i={i} />
        ))}
      </section>
      <CtaBand />
    </>
  );
}

function Automations() {
  const { t } = useI18n();
  return (
    <>
      <PageHero
        kicker={l("ai.algoquant-sy.com · Reach & Social Agent", "ai.algoquant-sy.com · Reach و Social Agent")}
        title={l("Reply to every message, instantly", "ردّ على كل رسالة، فوراً")}
        lead={l("Automations that react the moment someone engages, and an AI that runs your inbox.", "أتمتة بتتفاعل بنفس اللحظة، وذكاء اصطناعي بيدير رسائلك.")}
      />
      <section className="wrap">
        <SectionHead kicker={l("AlgoQuant Reach", "AlgoQuant Reach")} title={l("Rule-based automations", "أتمتة بقواعد ثابتة")} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {reach.map((c, i) => (
            <ItemCard key={c.key} item={c} i={i} />
          ))}
        </div>
      </section>
      <section className="wrap mt-20">
        <Reveal className="grid gap-8 rounded-3xl border border-aq/40 bg-gradient-to-br from-aq/15 to-ink-2 p-8 md:grid-cols-[1.3fr_1fr] sm:p-10">
          <div>
            <p className="kicker mb-3">Social Agent</p>
            <h2 className="h-section mb-4">{t(l("An AI that runs your Instagram & Facebook inbox", "ذكاء اصطناعي بيدير رسائل إنستغرام وفيسبوك"))}</h2>
            <ul className="space-y-3">
              {socialPoints.map((p) => (
                <li key={p.en} className="flex gap-3 text-[#c9d7ea]">
                  <Check size={18} className="mt-0.5 shrink-0 text-aq" /> {t(p)}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-xs text-mute">{t(l("Built on the official Meta integration to keep your pages safe.", "مبني على الربط الرسمي مع Meta ليحافظ على أمان صفحاتك."))}</p>
          </div>
          <div className="card flex flex-col justify-end">
            <span className="chip mb-3 self-start">{t(l("Monthly plan", "اشتراك شهري"))}</span>
            <PriceTag k="social_agent" />
          </div>
        </Reveal>
      </section>
      <CtaBand />
    </>
  );
}

function Contact() {
  const { t, lang } = useI18n();
  const cfg = useConfig();
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const services = [l("AI Agent", "وكيل ذكاء اصطناعي"), l("CRM / ERP / POS", "CRM / ERP / POS"), l("Website", "موقع"), l("Automations / Social Agent", "أتمتة / Social Agent"), l("Not sure yet", "لسا مو متأكد")];

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState("sending");
    const res = await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: f.get("name"), contact: f.get("contact"), service: f.get("service"), message: f.get("message"), lang }),
    }).catch(() => null);
    if (res?.ok) {
      setState("done");
      track("ai", "lead_submitted");
    } else setState("error");
  }

  return (
    <>
      <PageHero
        kicker={l("Contact", "تواصل")}
        title={l("Tell us what you need", "احكيلنا شو بدك")}
        lead={l("We reply within one working day with a plan and a clear price.", "منرد خلال يوم عمل بخطة وسعر واضحين.")}
      />
      <section className="wrap grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Reveal className="card">
          {state === "done" ? (
            <div className="flex flex-col items-start gap-4 py-10">
              <CheckCircle2 size={44} className="text-emerald-400" />
              <h2 className="text-2xl font-extrabold">{t(l("Thanks! We got your message.", "شكراً! وصلتنا رسالتك."))}</h2>
              <p className="text-mute">{t(l("We'll get back to you very soon.", "رح نرجعلك بأقرب وقت."))}</p>
            </div>
          ) : (
            <form onSubmit={submit} className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <input name="name" required maxLength={120} className="input" placeholder={t(l("Your name", "اسمك"))} />
                <input name="contact" required maxLength={160} className="input" placeholder={t(l("WhatsApp or email", "واتساب أو إيميل"))} />
              </div>
              <select name="service" className="input" defaultValue="">
                <option value="" disabled>
                  {t(l("What do you need?", "شو بتحتاج؟"))}
                </option>
                {services.map((s) => (
                  <option key={s.en} value={s.en}>
                    {t(s)}
                  </option>
                ))}
              </select>
              <textarea name="message" rows={5} maxLength={2000} className="input" placeholder={t(l("Tell us about your business", "احكيلنا عن شغلك"))} />
              <button disabled={state === "sending"} className="btn-primary justify-self-start px-7">
                {state === "sending" ? t(l("Sending…", "عم نبعت…")) : t(l("Send", "ابعت"))}
              </button>
              {state === "error" && <p className="text-sm text-amber-300">{t(l("Couldn't send. Please try WhatsApp.", "ما زبط الإرسال. جرّب واتساب."))}</p>}
            </form>
          )}
        </Reveal>
        <Reveal delay={0.1} className="card flex flex-col gap-4">
          <h3 className="text-lg font-bold">{t(l("Prefer to chat?", "بتفضّل تحكي مباشرة؟"))}</h3>
          {cfg.whatsapp && (
            <a href={`https://wa.me/${cfg.whatsapp.replace(/\D/g, "")}`} className="btn-primary bg-emerald-500 hover:bg-emerald-400" onClick={() => track("ai", "whatsapp_click")}>
              WhatsApp
            </a>
          )}
          {cfg.email && (
            <a href={`mailto:${cfg.email}`} className="btn-ghost" dir="ltr">
              {cfg.email}
            </a>
          )}
          <p className="text-sm text-mute">{t(l("Or ask Algo, our assistant, in the corner of the screen.", "أو اسأل Algo، مساعدنا، بزاوية الشاشة."))}</p>
        </Reveal>
      </section>
    </>
  );
}

export default function AiSite() {
  const { t } = useI18n();
  const location = useLocation();
  return (
    <Shell
      site="ai"
      nav={nav}
      cta={
        <Link to="/contact" className="btn-primary h-10 py-0">
          {t(l("Get a quote", "اطلب عرض سعر"))}
        </Link>
      }
    >
      <Routes location={location}>
        <Route path="/" element={<Home />} />
        <Route path="/agents" element={<Agents />} />
        <Route path="/systems" element={<Systems />} />
        <Route path="/websites" element={<Websites />} />
        <Route path="/automations" element={<Automations />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </Shell>
  );
}
