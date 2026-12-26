import { ArrowRight, ArrowUpRight, Check, Sparkles } from "lucide-react";
import type { CSSProperties } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { Shell, type NavItem } from "../../components/Shell";
import { CountUp } from "../../components/CountUp";
import { usePageLocation } from "../../components/PageTransition";
import { PageHero, PriceTag, SectionHead } from "../../components/ui";
import { AiHero } from "./AiHero";
import { ProcessTimeline } from "./ProcessTimeline";
import { QuoteForm } from "./QuoteForm";
import { agents, core, launch, reach, serviceGroups, socialPoints, type Item } from "../../content/ai";
import { realProjects as projects } from "../../content/projects";
import { useConfig, type Service } from "../../lib/config";
import { l, useI18n, type L } from "../../lib/i18n";
import { track } from "../../lib/track";
import { useScrollReveal, useSpotlight } from "../../lib/reveal";

const nav: NavItem[] = [
  { to: "/", label: l("Home", "الرئيسية") },
  {
    to: "#services",
    label: l("Services", "الخدمات"),
    children: serviceGroups.map((g) => ({ to: g.to, label: g.label, desc: g.desc })),
  },
  { to: "/contact", label: l("Contact", "تواصل") },
];

/** Text link with an arrow that turns around on Arabic pages. */
function ArrowLink({ to, children, onClick }: { to: string; children: string; onClick?: () => void }) {
  return (
    <Link to={to} onClick={onClick} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-aq">
      <span className="link-u">{children}</span> <ArrowRight size={16} className="nudge rtl:rotate-180" />
    </Link>
  );
}

function ItemCard({ item, quote = item.key, isNew = false, tour }: { item: Item; quote?: string; isNew?: boolean; tour?: string }) {
  const { t } = useI18n();
  const Icon = item.icon;
  return (
    <article id={item.key} data-tour={tour} className="card card-hover flex h-full scroll-mt-24 flex-col">
      {(item.tag || isNew) && (
        <p className="mb-2 flex flex-wrap items-center gap-2 text-sm text-mute">
          {isNew && <span className="chip">{t(l("New", "جديد"))}</span>}
          {item.tag && t(item.tag)}
        </p>
      )}
      <h3 className="mb-2 flex items-center gap-2 text-lg font-semibold">
        <Icon size={20} strokeWidth={1.75} className="card-icon shrink-0 text-mute" aria-hidden />
        {t(item.name)}
      </h3>
      <p className="mb-5 text-sm leading-relaxed text-mute">{t(item.desc)}</p>
      <PriceTag k={item.key} />
      <div className="mt-2">
        <ArrowLink to={`/contact?service=${quote}`}>{t(l("Get a quote", "اطلب عرض سعر"))}</ArrowLink>
      </div>
    </article>
  );
}

const NEW_FOR_MS = 30 * 864e5;
const both = (en: string, ar: string) => l(en || ar, ar || en);

/** Services added from the admin, shown after the built-in cards of the same page. */
function AddedServices({ category }: { category: Service["category"] }) {
  const { services } = useConfig();
  return (
    <>
      {services
        .filter((s) => s.category === category)
        .map((s) => (
          <ItemCard
            key={`svc_${s.id}`}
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
  const { whatsapp } = useConfig();
  return (
    <section className="wrap mt-24">
      <div className="card flex flex-col items-start gap-6 p-8 md:flex-row md:items-center md:justify-between sm:p-10">
        <div>
          <h2 className="h-section mb-2">{t(l("What would you hand off first?", "شو أول شغلة بدك ترتاح منها؟"))}</h2>
          <p className="lead">{t(l("Bookings, stock counts, DMs. We reply within one working day with a plan and a price.", "حجوزات، جرد، رسائل. منرد خلال يوم عمل بخطة وسعر."))}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-3">
          {whatsapp && (
            <a
              href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`}
              onClick={() => track("ai", "whatsapp_click")}
              className="btn bg-emerald-700 text-white hover:bg-emerald-600"
            >
              WhatsApp
            </a>
          )}
          <Link to={service ? `/contact?service=${service}` : "/contact"} className="btn-ghost">
            {t(l("Get a quote", "اطلب عرض سعر"))}
          </Link>
        </div>
      </div>
    </section>
  );
}

function ServicesSection() {
  const { t } = useI18n();
  return (
    <section id="services" className="wrap mt-24 scroll-mt-24">
      <SectionHead title={l("What we build", "شو منبني")} />
      <div data-tour="ai-services" className="grid gap-4 md:grid-cols-2">
        {serviceGroups.map((g, i) => {
          const Icon = g.icon;
          return (
            <Link key={g.to} to={g.to} className="card card-hover service-card group flex flex-col gap-6 sm:p-7">
              <span className="flex items-start justify-between">
                <span className="grid h-11 w-11 place-items-center rounded-[10px] border border-ink-line bg-ink">
                  <Icon size={20} strokeWidth={1.75} className="card-icon text-mute" aria-hidden />
                </span>
                <span className="flex items-center gap-3">
                  <span className="num text-xs text-mute" dir="ltr">0{i + 1}</span>
                  <ArrowUpRight size={18} className="corner-arrow text-mute rtl:-scale-x-100" aria-hidden />
                </span>
              </span>
              <span>
                <h3 className="text-lg font-semibold">{t(g.label)}</h3>
                <p className="mt-1 text-sm text-mute">{t(g.desc)}</p>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function AgentsSection() {
  const { t } = useI18n();
  return (
    <section className="wrap mt-24">
      <SectionHead
        title={l("An agent for your kind of business", "وكيل لنوع شغلك")}
        lead={l(
          "Each one already knows the questions that business gets: menus, room availability, delivery status, appointment slots.",
          "كل واحد بيعرف الأسئلة اللي بتجي لهالشغل: المنيو، الغرف المتاحة، وين وصل الطلب، مواعيد العيادة.",
        )}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {agents.map((a) => (
          <div key={a.key} className="card card-hover flex flex-col">
            {a.tag && <p className="mb-1 text-sm text-mute">{t(a.tag)}</p>}
            <h3 className="text-lg font-semibold">{t(a.name)}</h3>
            <p className="mb-3 mt-1 text-sm leading-relaxed text-mute">{t(a.desc)}</p>
            <div className="mt-auto">
              <ArrowLink to={`/agents#${a.key}`}>{t(l("See details", "التفاصيل"))}</ArrowLink>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function OurWork() {
  const { t } = useI18n();
  if (!projects.length) return null;
  return (
    <section className="wrap mt-24">
      <SectionHead title={l("Our work", "من شغلنا")} />
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {projects.slice(0, 6).map((p) => {
          const body = (
            <>
              <div className="shot">
                <img src={p.image} alt="" width={960} height={600} loading="lazy" className="aspect-[16/10] w-full object-cover" />
              </div>
              <h3 className="mt-4 text-lg font-semibold"><span className="link-u">{t(p.title)}</span></h3>
              <p className="text-sm text-mute">
                {t(p.type)} · {p.client}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#c4d4ea]">{t(p.summary)}</p>
            </>
          );
          return (
            <li key={p.key}>
              {p.url ? (
                <a href={p.url} target="_blank" rel="noreferrer" className="block">
                  {body}
                </a>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Home() {
  return (
    <>
      <AiHero />
      <ServicesSection />
      <AgentsSection />
      <OurWork />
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
          <ItemCard key={a.key} item={a} tour={i === 0 ? "ai-service-card" : undefined} />
        ))}
        <AddedServices category="agents" />
      </section>
      <IncludedStrip
        items={[l("Your brand voice", "أسلوب علامتك"), l("Arabic & English", "عربي وإنكليزي"), l("Lead capture", "جمع العملاء"), l("Conversation dashboard", "لوحة المحادثات")]}
        title={l("Every agent includes", "كل وكيل بيتضمّن")}
      />
      <CtaBand service="agents" />
    </>
  );
}

function IncludedStrip({ title, items }: { title: L; items: L[] }) {
  const { t } = useI18n();
  return (
    <section className="wrap mt-10">
      <div className="card flex flex-wrap items-center gap-x-5 gap-y-3 p-5">
        <span className="font-semibold">{t(title)}</span>
        {items.map((x) => (
          <span key={x.en} className="inline-flex items-center gap-1.5 text-sm text-[#c4d4ea]">
            <Check size={16} className="text-mute" aria-hidden /> {t(x)}
          </span>
        ))}
      </div>
    </section>
  );
}

/** Static picture of a Core dashboard. */
function DashboardMock() {
  const bars = [42, 58, 51, 70, 64, 82, 76, 90];
  return (
    <div className="card mt-10 overflow-hidden p-0" dir="ltr" aria-hidden>
      <div className="border-b border-ink-line px-5 py-3 text-xs text-mute">core.algoquant · dashboard</div>
      <div className="grid gap-4 p-5 md:grid-cols-[180px_1fr]">
        <div className="hidden space-y-1 md:block">
          {["Dashboard", "Customers", "Sales", "Inventory", "Invoices", "Reports"].map((x, i) => (
            <div key={x} className={`rounded-lg px-3 py-2 text-sm ${i === 0 ? "bg-ink-3 font-medium text-white" : "text-mute"}`}>
              {x}
            </div>
          ))}
        </div>
        <div>
          <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
            {[["Sales", "$48.2k"], ["Orders", "1,284"], ["Customers", "3,910"]].map(([k, v]) => (
              <div key={k} className="min-w-0 rounded-[10px] border border-ink-line bg-ink p-2.5 sm:p-3">
                <p className="truncate text-xs text-mute">{k}</p>
                <p className="num text-base font-medium sm:text-lg max-[359px]:text-sm"><CountUp text={v} /></p>
              </div>
            ))}
          </div>
          <div className="flex h-40 items-end gap-2 rounded-[10px] border border-ink-line bg-ink p-4">
            {bars.map((h, i) => (
              <div key={i} className="bar-grow flex-1 rounded-t bg-aq/70 hover:bg-aq" style={{ height: `${h}%`, "--i": i } as CSSProperties} />
            ))}
          </div>
        </div>
      </div>
    </div>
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
          {core.map((c) => (
            <ItemCard key={c.key} item={c} />
          ))}
          <AddedServices category="systems" />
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
        {launch.map((c) => (
          <ItemCard key={c.key} item={c} />
        ))}
        <AddedServices category="websites" />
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
          {reach.map((c) => (
            <ItemCard key={c.key} item={c} />
          ))}
          <AddedServices category="automations" />
        </div>
      </section>
      <section className="wrap mt-20">
        <div className="card grid gap-8 p-8 md:grid-cols-[1.3fr_1fr] sm:p-10">
          <div>
            <p className="kicker mb-2">Social Agent</p>
            <h2 className="h-section mb-4">{t(l("An AI that runs your Instagram & Facebook inbox", "ذكاء اصطناعي بيدير رسائل إنستغرام وفيسبوك"))}</h2>
            <ul className="space-y-3">
              {socialPoints.map((p) => (
                <li key={p.en} className="flex gap-3 text-[#c4d4ea]">
                  <Check size={18} className="mt-1 shrink-0 text-mute" aria-hidden /> {t(p)}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-sm text-mute">{t(l("Built on the official Meta integration to keep your pages safe.", "مبني على الربط الرسمي مع Meta ليحافظ على أمان صفحاتك."))}</p>
          </div>
          <div className="flex flex-col justify-end rounded-[10px] border border-ink-line bg-ink p-6">
            <p className="mb-3 text-sm text-mute">{t(l("Monthly plan", "اشتراك شهري"))}</p>
            <PriceTag k="social_agent" />
            <Link to="/contact?service=social_agent" className="btn-primary mt-5 self-start">
              {t(l("Get a quote", "اطلب عرض سعر"))} <ArrowRight size={16} className="nudge rtl:rotate-180" />
            </Link>
          </div>
        </div>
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
        <div className="card" data-tour="quote-form">
          <QuoteForm />
        </div>
        <div className="card flex flex-col gap-4 self-start" data-tour="contact-direct">
          <h2 className="text-lg font-semibold">{t(l("Prefer to chat?", "بتفضّل تحكي مباشرة؟"))}</h2>
          {cfg.whatsapp && (
            <a href={`https://wa.me/${cfg.whatsapp.replace(/\D/g, "")}`} className="btn bg-emerald-700 text-white hover:bg-emerald-600" onClick={() => track("ai", "whatsapp_click")}>
              WhatsApp
            </a>
          )}
          {cfg.email && (
            <a href={`mailto:${cfg.email}`} className="btn-ghost" dir="ltr">
              {cfg.email}
            </a>
          )}
          <p className="text-sm text-mute">{t(l("Or ask Algo, our assistant, in the corner of the screen.", "أو اسأل Algo، مساعدنا، بزاوية الشاشة."))}</p>
        </div>
      </section>
    </>
  );
}

export default function AiSite() {
  const { t } = useI18n();
  const location = usePageLocation();
  useScrollReveal(location.pathname);
  useSpotlight();
  return (
    <Shell
      site="ai"
      nav={nav}
      cta={
        <Link to="/contact" className="btn-primary h-10">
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
