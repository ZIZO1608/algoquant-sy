import { motion } from "framer-motion";
import { RollText } from "../../components/RollText";
import { ArrowRight, Check, CheckCircle2, Sparkles } from "lucide-react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { Select } from "../../components/Select";
import { Shell, type NavItem } from "../../components/Shell";
import { HorizontalScroll, Magnetic, ScrollText, SpotCard, ZoomReveal } from "../../components/motion";
import { PageHero, PriceTag, Reveal, SectionHead } from "../../components/ui";
import { AgentDemo } from "./AgentDemo";
import { AiHero } from "./AiHero";
import { ProcessTimeline } from "./ProcessTimeline";
import { QuoteForm } from "./QuoteForm";
import { ServicesMarquee } from "./ServicesMarquee";
import { agents, core, launch, reach, serviceGroups, socialPoints, type Item } from "../../content/ai";
import { useConfig, type Service } from "../../lib/config";
import { l, useI18n } from "../../lib/i18n";
import { GlowText } from "../../components/GlowText";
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

function ItemCard({ item, i, quote = item.key, isNew = false }: { item: Item; i: number; quote?: string; isNew?: boolean }) {
  const { t } = useI18n();
  const Icon = item.icon;
  return (
    <Reveal delay={(i % 3) * 0.08} className="h-full">
      <SpotCard className="flex h-full flex-col">
        <div className="mb-5 grid h-12 w-12 place-items-center rounded-xl border border-aq/40 bg-gradient-to-br from-aq/25 to-aq/5 text-aq-light icon-tile">
          <Icon size={22} />
        </div>
        {(item.tag || isNew) && (
          <div className="mb-3 flex flex-wrap gap-2">
            {isNew && <span className="chip border-emerald-400/40 bg-emerald-500/10 text-emerald-300">{t(l("New", "جديد"))}</span>}
            {item.tag && <span className="chip">{t(item.tag)}</span>}
          </div>
        )}
        <h3 className="mb-2 text-lg font-bold">{t(item.name)}</h3>
        <p className="mb-5 text-sm leading-relaxed text-mute">{t(item.desc)}</p>
        <PriceTag k={item.key} />
        <Link to={`/contact?service=${quote}`} className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-aq-light">
          <RollText text={t(l("Get a quote", "اطلب عرض سعر"))} /> <ArrowRight size={15} className="rtl:rotate-180" />
        </Link>
      </SpotCard>
    </Reveal>
  );
}

const NEW_FOR_MS = 30 * 864e5;
const both = (en: string, ar: string) => l(en || ar, ar || en);

/** Services added from the admin, shown after the built-in cards of the same page. */
function AddedServices({ category, offset }: { category: Service["category"]; offset: number }) {
  const { services } = useConfig();
  return (
    <>
      {services
        .filter((s) => s.category === category)
        .map((s, i) => (
          <ItemCard
            key={`svc_${s.id}`}
            i={offset + i}
            quote={category}
            isNew={Date.now() - new Date(s.created_at).getTime() < NEW_FOR_MS}
            item={{
              key: `svc_${s.id}`,
              icon: Sparkles,
              name: both(s.title_en, s.title_ar),
              tag: s.tag_en || s.tag_ar ? both(s.tag_en, s.tag_ar) : undefined,
              desc: both(s.desc_en, s.desc_ar),
            }}
          />
        ))}
    </>
  );
}

function CtaBand({ service }: { service?: string }) {
  const { t } = useI18n();
  return (
    <section className="wrap mt-24">
      <ZoomReveal className="relative border border-aq/40 bg-gradient-to-br from-aq/25 via-ink-2 to-ink-2 p-8 sm:p-12">
        <div className="grid-bg absolute inset-0 opacity-60" />
        <div className="relative flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <GlowText as="h2" className="h-section mb-3 block" text={t(l("What would you hand off first?", "شو أول شغلة بدك ترتاح منها؟"))} />
            <GlowText as="p" className="lead max-w-xl" delay={0.4} text={t(l("Bookings, stock counts, DMs. We reply within one working day with a plan and a price.", "حجوزات، جرد، رسائل. منرد خلال يوم عمل بخطة وسعر."))} />
          </div>
          <Magnetic>
            <Link to={service ? `/contact?service=${service}` : "/contact"} className="btn-primary px-7 py-4 text-base">
              <RollText text={t(l("Get a quote", "اطلب عرض سعر"))} /> <ArrowRight size={18} className="rtl:rotate-180" />
            </Link>
          </Magnetic>
        </div>
      </ZoomReveal>
    </section>
  );
}

function AgentShowcase() {
  const { t } = useI18n();
  return (
    <section className="mt-28">
      <HorizontalScroll
        header={<SectionHead kicker={l("Algo Agents", "الوكلاء")} title={l("An agent for your kind of business", "وكيل لنوع شغلك")} lead={l("Each one already knows the questions that business gets: menus, room availability, delivery status, appointment slots.", "كل واحد بيعرف الأسئلة اللي بتجي لهالشغل: المنيو، الغرف المتاحة، وين وصل الطلب، مواعيد العيادة.")} />}
      >
        {agents.map((a, i) => {
          const Icon = a.icon;
          return (
            <SpotCard key={a.key} tilt={false} className="flex shrink-0 flex-col p-7 lg:h-[380px] lg:w-[360px]">
              <div className="mb-8">
                <span className="grid h-16 w-16 place-items-center rounded-2xl border border-aq/40 bg-gradient-to-br from-aq/30 to-transparent text-aq-light icon-tile">
                  <Icon size={30} />
                </span>
              </div>
              {a.tag && <span className="chip mb-3 self-start">{t(a.tag)}</span>}
              <h3 className="mb-2 text-2xl font-extrabold">{t(a.name)}</h3>
              <p className="mb-6 text-sm leading-relaxed text-mute">{t(a.desc)}</p>
              <Link to="/agents" className="mt-auto inline-flex items-center gap-1.5 text-sm font-bold text-aq-light">
                <RollText text={t(l("See details", "التفاصيل"))} /> <ArrowRight size={15} className="rtl:rotate-180" />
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
            "Your customers write at midnight. Your stock changes every hour. Your team can't be everywhere. We build the AI, the systems and the websites that carry the load, in Arabic and English. You keep running the business.",
            "زباينك بيكتبوا نص الليل. مخزونك بيتغيّر كل ساعة. وفريقك ما فيه يكون بكل مكان. نحنا منبني الذكاء الاصطناعي والأنظمة والمواقع اللي بتحمل الحمل عنك، بالعربي والإنكليزي. وإنت بتضل ماسك شغلك.",
          ),
        )}
      />
    </section>
  );
}

function AgentLive() {
  const { t } = useI18n();
  return (
    <section className="wrap mt-28 grid items-center gap-14 lg:grid-cols-[1fr_1.1fr]">
      <div>
        <SectionHead
          kicker={l("Try it now", "جرّبه هلق")}
          title={l("Talk to an agent. Right now.", "احكي مع وكيل. هلق.")}
          lead={l(
            "Pick a business and write like one of its customers, in Arabic or English. Ask for the menu, book an appointment, haggle over a phone. These are real AI replies, the same kind your customers would get.",
            "اختار نوع شغل واكتب كأنك زبون عنده، بالعربي أو بالإنكليزي. اطلب المنيو، احجز موعد، فاصل على سعر موبايل. هي ردود ذكاء اصطناعي حقيقية، متل اللي رح توصل لزباينك.",
          )}
        />
        <Link to="/agents" className="btn-ghost">
          <RollText text={t(l("Meet all six agents", "تعرّف عالوكلاء الستة"))} /> <ArrowRight size={16} className="rtl:rotate-180" />
        </Link>
      </div>
      <Reveal>
        <AgentDemo />
      </Reveal>
    </section>
  );
}

function Home() {
  const { t } = useI18n();
  return (
    <>
      <AiHero />

      <ServicesMarquee />

      <Manifesto />
      <AgentLive />

      <section id="services" className="wrap mt-28">
        <SectionHead kicker={l("Services", "الخدمات")} title={l("What we build", "شو منبني")} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {serviceGroups.map((g, i) => {
            const Icon = g.icon;
            return (
              <Reveal key={g.to} delay={i * 0.08} className="h-full">
                <SpotCard className="h-full p-0">
                  <Link to={g.to} className="flex h-full flex-col p-6">
                    <span className="mb-10 grid h-14 w-14 place-items-center rounded-2xl border border-aq/40 bg-gradient-to-br from-aq/25 to-transparent text-aq-light icon-tile">
                      <Icon size={26} />
                    </span>
                    <h3 className="mb-1.5 text-lg font-bold">{t(g.label)}</h3>
                    <p className="mb-6 text-sm text-mute">{t(g.desc)}</p>
                    <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-bold text-aq-light">
                      <RollText text={t(l("Explore", "اكتشف"))} /> <ArrowRight size={15} className="rtl:rotate-180" />
                    </span>
                  </Link>
                </SpotCard>
              </Reveal>
            );
          })}
        </div>
      </section>

      <AgentShowcase />
      <ProcessTimeline />
      <CtaBand />
    </>
  );
}

function Agents() {
  return (
    <>
      <PageHero
        kicker={l("Algo Agents", "الوكلاء")}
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
        <AddedServices category="agents" offset={agents.length} />
      </section>
      <IncludedStrip
        items={[l("Your brand voice", "أسلوب علامتك"), l("Arabic & English", "عربي وإنكليزي"), l("Lead capture", "جمع العملاء"), l("Conversation dashboard", "لوحة المحادثات")]}
        title={l("Every agent includes", "كل وكيل بيتضمّن")}
      />
      <CtaBand service="agents" />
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
        kicker={l("AlgoQuant Core", "AlgoQuant Core")}
        title={l("Run your whole business from one dashboard", "دير كل شغلك من لوحة تحكم وحدة")}
        lead={l("CRM, ERP and POS systems built around how your team actually works.", "أنظمة CRM و ERP و POS مبنية على طريقة شغل فريقك الحقيقية.")}
      />
      <section className="wrap">
        <div className="grid gap-4 md:grid-cols-3">
          {core.map((c, i) => (
            <ItemCard key={c.key} item={c} i={i} />
          ))}
          <AddedServices category="systems" offset={core.length} />
        </div>
        <DashboardMock />
      </section>
      <CtaBand service="systems" />
    </>
  );
}

function Websites() {
  return (
    <>
      <PageHero
        kicker={l("AlgoQuant Launch", "AlgoQuant Launch")}
        title={l("Websites that load fast and sell", "مواقع سريعة وبتبيع")}
        lead={l("From a one-page campaign to a full online store, designed for your brand.", "من صفحة حملة وحدة لمتجر إلكتروني كامل، مصمّمة على هوية علامتك.")}
      />
      <section className="wrap grid gap-4 sm:grid-cols-2">
        {launch.map((c, i) => (
          <ItemCard key={c.key} item={c} i={i} />
        ))}
        <AddedServices category="websites" offset={launch.length} />
      </section>
      <CtaBand service="websites" />
    </>
  );
}

function Automations() {
  const { t } = useI18n();
  return (
    <>
      <PageHero
        kicker={l("Reach & Social Agent", "Reach و Social Agent")}
        title={l("Reply to every message, instantly", "ردّ على كل رسالة، فوراً")}
        lead={l("Automations that react the moment someone engages, and an AI that runs your inbox.", "أتمتة بتتفاعل بنفس اللحظة، وذكاء اصطناعي بيدير رسائلك.")}
      />
      <section className="wrap">
        <SectionHead kicker={l("AlgoQuant Reach", "AlgoQuant Reach")} title={l("Rule-based automations", "أتمتة بقواعد ثابتة")} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {reach.map((c, i) => (
            <ItemCard key={c.key} item={c} i={i} />
          ))}
          <AddedServices category="automations" offset={reach.length} />
        </div>
      </section>
      <section className="wrap mt-20">
        <Reveal className="grid gap-8 rounded-3xl border border-aq/40 bg-gradient-to-br from-aq/15 to-ink-2 p-8 md:grid-cols-[1.3fr_1fr] sm:p-10">
          <div>
            <p className="kicker mb-3">Social Agent</p>
            <GlowText as="h2" className="h-section mb-4 block" text={t(l("An AI that runs your Instagram & Facebook inbox", "ذكاء اصطناعي بيدير رسائل إنستغرام وفيسبوك"))} />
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
            <Link to="/contact?service=social_agent" className="btn-primary mt-5 self-start px-6">
              <RollText text={t(l("Get a quote", "اطلب عرض سعر"))} /> <ArrowRight size={16} className="rtl:rotate-180" />
            </Link>
          </div>
        </Reveal>
      </section>
      <CtaBand service="automations" />
    </>
  );
}

function Contact() {
  const { t } = useI18n();
  const cfg = useConfig();
  return (
    <>
      <PageHero
        kicker={l("Get a quote", "عرض سعر")}
        title={l("Tell us what you need", "احكيلنا شو بدك")}
        lead={l("A few quick questions so the price we send fits your business.", "كم سؤال سريع لنبعتلك سعر بيناسب شغلك.")}
      />
      <section className="wrap grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Reveal className="card">
          <QuoteForm />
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
          <RollText text={t(l("Get a quote", "اطلب عرض سعر"))} />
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
