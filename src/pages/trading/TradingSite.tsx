import { AnimatePresence, motion } from "framer-motion";
import { MarketIcon } from "../../components/MarketIcon";
import { RollText } from "../../components/RollText";
import { ArrowRight, Bell, Bot, ChevronDown, Code2, Download, FlaskConical, Lock, ShoppingBag } from "lucide-react";
import { faq, journey, MARKET_GROUPS, marketGroup, orbexSteps, partnerPoints, riskLine } from "../../content/trading";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Fav } from "../../components/Fav";
import { TextCycle } from "../../components/TextCycle";
import { CountUp } from "../../components/CountUp";
import { usePageLocation } from "../../components/PageTransition";
import { Shell, type NavItem } from "../../components/Shell";
import { HorizontalScroll, ScrollText, SpotCard, ZoomReveal } from "../../components/motion";
import { OrbexLogoLink, PageHero, Reveal, SectionHead } from "../../components/ui";
import { TradingHome } from "./HomeBoard";
import { EventCalendar } from "./EventCalendar";
import { FxHeatmap } from "./FxHeatmap";
import { LiveBoard } from "./LiveBoard";
import { MarketChart } from "./MarketChart";
import { JourneyPath } from "./JourneyPath";
import { PriceStrip } from "./PriceStrip";
import { StyleSwitch } from "./StylePicker";
import { MARKETS, type Market } from "../../lib/market";
import { useAccount } from "../../lib/account";
import { useConfig, type Bot as BotItem, type PublicConfig } from "../../lib/config";
import { useScrollReveal, useSpotlight } from "../../lib/reveal";
import { AlertDialog, Empty, fmtPx, Loading, marketName, Side, useApi } from "./bits";
import type { Opportunities as Opps } from "./OpportunityCard";
import { setStyle, STYLE_NAME, STYLE_TFS, useStyle } from "../../lib/style";
import { l, useI18n, type L } from "../../lib/i18n";
import { GlowText } from "../../components/GlowText";
import { orbexLink, track } from "../../lib/track";

/** Pages in their own files, by address. Their code starts loading on the click, while the curtain closes. */
const PAGES = {
  "/opportunities": () => import("./Opportunities"),
  "/my": () => import("./Desk"),
  "/connect": () => import("./Connect"),
  "/submit": () => import("./Submit"),
  "/academy": () => import("./Academy"),
  "/regimes": () => import("./Regimes"),
  "/account": () => import("./Account"),
  "/research": () => import("./Research"),
  "/indicators": () => import("./Lab"),
  "/calculator": () => import("./Calculator"),
  "/calendar": () => import("./Calendar"),
};
const preload = (path: string) => void (PAGES as Record<string, (() => Promise<unknown>) | undefined>)[path]?.().catch(() => undefined); // the page itself reports a failed load

const OpportunitiesPage = lazy(PAGES["/opportunities"]);
const AccountPage = lazy(PAGES["/account"]);
const ResetPage = lazy(() => import("./Account").then((m) => ({ default: m.ResetPage })));
const DeskPage = lazy(PAGES["/my"]);
const ConnectPage = lazy(PAGES["/connect"]);
const SubmitPage = lazy(PAGES["/submit"]);
const PortalPage = lazy(() => import("./Portal"));
const LegalPage = lazy(() => import("./Legal"));
const AcademyPage = lazy(PAGES["/academy"]);
const RegimesPage = lazy(PAGES["/regimes"]);
const ResearchPage = lazy(PAGES["/research"]);
const LabPage = lazy(PAGES["/indicators"]);
const IndicatorPage = lazy(() => import("./Lab").then((m) => ({ default: m.IndicatorPage })));
const CalculatorPage = lazy(PAGES["/calculator"]);
const CalendarPage = lazy(PAGES["/calendar"]);

/** The menu, without the sections the admin has switched off and the ones with nothing in them yet (they come back by themselves). */
function navItems(f: PublicConfig["features"], hasBots: boolean): NavItem[] {
  const bots = [
    ...(hasBots ? [{ to: "/bots", label: l("Bot Vault", "كل البوتات"), desc: l("Ready for MT4 and MT5", "جاهزة لـ MT4 و MT5") }] : []),
    ...(f.submissions ? [{ to: "/submit", label: l("Suggest or sell a bot", "اقترح أو بيع بوت"), desc: l("Share an idea, or your own bot", "شاركنا فكرة، أو البوت تبعك") }] : []),
    ...(f.mt5 ? [{ to: "/connect", label: l("Connect MetaTrader 5", "اربط MetaTrader 5"), desc: l("Accepted opportunities open on your account", "الفرص اللي بتقبلها بتنفتح بحسابك") }] : []),
  ];
  return [
    // the opportunities and the market view share one page; a longer English name pushes the header past its edge
    ...(f.opportunities || f.insights ? [{ to: "/opportunities", label: f.opportunities && f.insights ? l("Opportunities", "الفرص والسوق") : f.opportunities ? l("Opportunities", "الفرص") : l("Market view", "فهم السوق") }] : []),
    {
      to: "/markets",
      label: l("Markets", "الأسواق"),
      children: [
        { to: "/markets", label: l("Live markets", "الأسواق المباشرة"), desc: l("Charts and currency heatmap", "شارتات وخريطة العملات") },
        { to: "/calendar", label: l("News and market hours", "الأخبار وساعات الأسواق"), desc: l("US news and which market is open now", "الأخبار الأمريكية وأي سوق مفتوح هلق") },
        { to: "/calculator", label: l("Risk calculator", "حاسبة المخاطرة"), desc: l("The right size for your trade", "حجم اللوت المناسب لصفقتك") },
        { to: "/indicators", label: l("Indicator Lab", "مختبر المؤشرات"), desc: l("The best tested settings", "أفضل الإعدادات المختبرة") },
        { to: "/regimes", label: l("Market states", "حالات السوق"), desc: l("Trend, range or volatility, and what works in each", "اتجاه، نطاق أو تقلّب، وشو بينفع بكل حالة") },
        ...(f.models ? [{ to: "/research", label: l("Tested models", "النماذج المدروسة"), desc: l("The one timeframe that passed every check", "الفريم الوحيد اللي نجح بكل الفحوصات") }] : []),
      ],
    },
    // without a bot to show, the one page left stands on its own, under a name short enough for the header
    ...(hasBots || bots.length > 1 ? [{ to: bots[0].to, label: l("Bots", "البوتات"), children: bots }] : bots.map((b) => ({ to: b.to, label: b.to === "/submit" ? l("Suggest a bot", "اقترح بوت") : b.label }))),
    { to: "/academy", label: l("Academy", "الأكاديمية") },
    { to: "/orbex", label: l("Orbex", "Orbex") },
    { to: "/risk", label: l("FAQ", "الأسئلة") },
  ];
}

function OrbexCta({ from, label, big = false }: { from: string; label?: L; big?: boolean }) {
  const { t } = useI18n();
  return (
    <a {...orbexLink("trading", from)} className={`btn-primary ${big ? "px-5 py-4 text-base sm:px-7 max-[359px]:text-sm" : ""}`}>
      <RollText text={t(label ?? l("Open your Orbex account", "افتح حسابك على Orbex"))} /> <ArrowRight size={18} className="rtl:rotate-180" />
    </a>
  );
}

function RiskLine() {
  const { t } = useI18n();
  return (
    <p className="mt-4 text-xs leading-relaxed text-mute/80">
      {t(riskLine)}
    </p>
  );
}

function Journey() {
  const { t } = useI18n();
  return (
    <section className="mt-28">
      <HorizontalScroll header={<><SectionHead kicker={l("Your path", "طريقك")} title={l("From first look to first trade", "من أول نظرة لأول صفقة")} /><JourneyPath /></>}>
        {journey.map((s, i) => {
          const Icon = s.icon;
          return (
            <SpotCard key={s.to} tilt={false} className="flex flex-col p-7">
              <div className="mb-8 flex items-start justify-between">
                <span className="grid h-16 w-16 place-items-center rounded-2xl border border-aq/40 bg-gradient-to-br from-aq/30 to-transparent text-aq-light icon-tile">
                  <Icon size={30} />
                </span>
                <span className="text-xs font-bold uppercase tracking-widest text-aq-light">{t(l("Step", "خطوة"))} {i + 1}</span>
              </div>
              <h3 className="mb-2 text-2xl font-extrabold">{t(s.title)}</h3>
              <p className="mb-6 text-sm leading-relaxed text-mute">{t(s.desc)}</p>
              <Link to={s.to} className="mt-auto inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-aq-light">
                <RollText text={t(l("Open", "افتح"))} /> <ArrowRight size={15} className="rtl:rotate-180" />
              </Link>
            </SpotCard>
          );
        })}
      </HorizontalScroll>
    </section>
  );
}

/** The two main sections of the trading site, side by side on the home page. */
function TwoSections() {
  const { t } = useI18n();
  const { bots } = useConfig();
  const items = [
    {
      to: "/indicators",
      icon: FlaskConical,
      kicker: l("Section 1", "القسم 1"),
      title: l("Indicators, tested on real data", "مؤشرات مدروسة على بيانات حقيقية"),
      desc: l(
        "Moving Average, MACD, RSI, Fibonacci and more. Pick gold, EUR/USD, oil or any market and see which setting of each indicator actually made money, with every win and loss counted.",
        "الموفينج أفريج، الماكدي، RSI، فيبوناتشي وغيرهم. اختار الذهب أو اليورو أو النفط أو أي سوق، وشوف أي إعداد لكل مؤشر ربح فعلاً، مع عدد الصفقات الرابحة والخاسرة.",
      ),
      cta: l("See the best settings", "شوف أفضل الإعدادات"),
    },
    {
      to: "/bots",
      icon: Bot,
      kicker: l("Section 2", "القسم 2"),
      title: l("Bots & Expert Advisors", "البوتات والإكسبرتات"),
      // while the Bot Vault is empty, don't promise downloads
      desc: bots.length
        ? l(
            "Ready-made robots for MetaTrader 4 and 5 that trade for you, with their past results. Download and run them on your Orbex account.",
            "روبوتات جاهزة لـ MetaTrader 4 و 5 بتتداول عنك، مع نتائجها السابقة. نزّلها وشغّلها على حسابك على Orbex.",
          )
        : l(
            "Ready-made robots for MetaTrader 4 and 5, each shown with its past results. The first ones are on the way.",
            "روبوتات جاهزة لـ MetaTrader 4 و 5، كل واحد مع نتائجه السابقة. أول دفعة جايّة قريباً.",
          ),
      cta: l("Open the Bot Vault", "افتح البوتات"),
    },
  ];
  return (
    <section className="wrap mt-24">
      <SectionHead kicker={l("What you'll find here", "شو في هون")} title={l("Two ways to trade smarter", "طريقتين لتتداول أذكى")} />
      <div data-tour="trade-sections" className="grid gap-4 md:grid-cols-2">
        {items.map((x) => {
          const Icon = x.icon;
          return (
            <Link key={x.to} to={x.to} className="card card-hover flex flex-col p-7">
              <span className="mb-6 grid h-14 w-14 place-items-center rounded-2xl border border-aq/40 bg-gradient-to-br from-aq/30 to-transparent text-aq-light">
                <Icon size={28} />
              </span>
              <p className="kicker mb-1">{t(x.kicker)}</p>
              <h3 className="mb-2 text-2xl font-extrabold">{t(x.title)}</h3>
              <p className="mb-6 text-sm leading-relaxed text-mute">{t(x.desc)}</p>
              <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-bold text-aq-light">
                {t(x.cta)} <ArrowRight size={15} className="rtl:rotate-180" />
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/** Today in short, on the home page: the market view's headline and the newest opportunities. */
function RightNow() {
  const { t } = useI18n();
  const { features } = useConfig();
  const { data: ins } = useApi<{ brief: { headline: L; summary: L } | null }>("/api/insights");
  const { data: opps } = useApi<Opps>("/api/opportunities");
  const brief = features.insights ? ins?.brief : null;
  const style = useStyle();
  const open = features.opportunities ? (opps?.open.filter((o) => STYLE_TFS[style].includes(o.tf) && !o.reached).filter((o, i, all) => all.findIndex((x) => x.symbol === o.symbol) === i).slice(0, 4) ?? []) : [];
  if (!brief && !open.length) return null;
  return (
    <section className="wrap mt-24" data-tour="right-now">
      <SectionHead title={l("The market right now", "السوق هلق")} />
      <div className={`grid gap-4 ${brief && open.length ? "lg:grid-cols-2" : ""}`}>
        {brief && (
          <Link to="/opportunities#view" className="card card-hover flex flex-col p-7">
            <h3 className="mb-3 text-2xl font-bold leading-snug">{t(brief.headline)}</h3>
            <p className="mb-6 line-clamp-4 text-sm leading-relaxed text-mute">{t(brief.summary)}</p>
            <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-bold text-aq-light">{t(l("Read the market view", "اقرأ فهم السوق"))} <ArrowRight size={15} className="nudge rtl:rotate-180" /></span>
          </Link>
        )}
        {open.length > 0 && (
          <div className="card flex flex-col p-7">
            <h3 className="mb-3 text-2xl font-bold">{t(l("New opportunities", "فرص جديدة"))} <span className="text-aq-light">· {t(STYLE_NAME[style])}</span></h3>
            <ul className="mb-4">
              {open.map((o) => (
                <li key={o.id} className="border-b border-ink-line last:border-0">
                  <Link to={`/opportunities#o${o.id}`} className="flex min-h-[52px] items-center gap-3 text-sm hover:text-aq-light">
                    <MarketIcon id={o.symbol} />
                    <b className="min-w-0 flex-1 truncate">{t(marketName(o.symbol))}</b>
                    <Side side={o.side} />
                    <span dir="ltr" className="num w-24 text-end text-mute">{o.entry != null ? fmtPx(o.entry) : <Lock size={14} className="ms-auto text-aq-light" aria-label={t(l("Locked", "مقفول"))} />}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link to="/opportunities" className="mt-auto inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-aq-light">{t(l("See the reasons and levels", "شوف الأسباب والمستويات"))} <ArrowRight size={15} className="nudge rtl:rotate-180" /></Link>
          </div>
        )}
      </div>
    </section>
  );
}

/** "Tell me when …": the sentence changes by itself to show what an alert can watch. */
function AlertBand() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <section className="wrap mt-24">
      <div className="flex flex-col gap-6 rounded-[14px] border border-ink-line bg-ink-2 p-7 sm:p-10 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-2xl font-bold leading-snug sm:text-4xl">
            {t(l("Tell me when", "خبرني لما"))}{" "}
            <TextCycle
              className="text-aq-light max-sm:block"
              items={[
                l("gold reaches my price", "الذهب يوصل لسعري"),
                l("Bitcoin drops", "البيتكوين ينزل"),
                l("the RSI gives a signal", "الـ RSI يعطي إشارة"),
                l("a new opportunity appears", "تنزل فرصة جديدة"),
              ]}
            />
          </h2>
          <p className="mt-3 text-mute">{t(l("With a free account. The message comes to your phone and waits on your desk.", "بحساب مجاني. الرسالة بتوصل لموبايلك وبتستناك بمساحتك."))}</p>
        </div>
        <button type="button" onClick={() => setOpen(true)} className="btn-primary h-12 shrink-0 px-6"><Bell size={17} /> {t(l("Make an alert", "اعمل تنبيه"))}</button>
      </div>
      {open && <AlertDialog kind="signal" onClose={() => setOpen(false)} />}
    </section>
  );
}

function Home() {
  const { t } = useI18n();
  return (
    <>
      {/* the moving price strip first, then the opportunity board straight under it (the owner's layout) */}
      {/* the header is fixed (65px tall): the strip starts under it */}
      <div className="mt-[65px] border-b border-ink-line bg-ink-2/40">
        <PriceStrip />
      </div>
      <TradingHome />

      <RightNow />
      <TwoSections />
      <AlertBand />

      <section className="wrap mt-28 max-w-4xl">
        <ScrollText
          className="text-2xl font-bold leading-snug sm:text-4xl"
          text={t(
            l(
              "Markets move fast. The traders who last watch first, test before they trade, and never risk what they can't afford to lose.",
              "الأسواق بتتحرّك بسرعة. المتداول اللي بيكمّل بيراقب أول، بيجرّب قبل ما يتداول، وما بيخاطر بشي ما بيقدر يخسره.",
            ),
          )}
        />
      </section>

      <Journey />

      <section className="wrap mt-24">
        <SectionHead kicker={l("Our partner", "شريكنا")} title={l("Powered by Orbex", "بالشراكة مع Orbex")} />
        <div className="grid gap-4 md:grid-cols-3">
          {partnerPoints.map((x, i) => {
            const Icon = x.icon;
            return (
              <Reveal key={i} delay={i * 0.08} className="h-full">
                <SpotCard className="h-full">
                  <Icon size={24} className="mb-4 text-aq-light" />
                  <p className="mb-1 text-xl font-extrabold"><CountUp text={t(x.v)} /></p>
                  <p className="text-sm text-mute">{t(x.d)}</p>
                </SpotCard>
              </Reveal>
            );
          })}
        </div>
        <ZoomReveal className="mt-6 flex flex-col items-start gap-4 border border-aq/40 bg-gradient-to-br from-aq/20 to-ink-2 p-6 sm:p-8 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <GlowText as="h3" className="mb-1 block text-2xl font-extrabold" text={t(l("Done practicing?", "خلّصت تمرين؟"))} />
            <p className="text-mute">{t(l("Open your Orbex account through AlgoQuant. Your money stays with Orbex, in your own account.", "افتح حسابك على Orbex عن طريق AlgoQuant. مصاريك بتضل عند Orbex، بحسابك الشخصي."))}</p>
          </div>
          <OrbexCta from="/home-band" big />
        </ZoomReveal>
        <RiskLine />
      </section>
    </>
  );
}

function Markets() {
  const { t } = useI18n();
  const [market, setMarket] = useState<Market>(MARKETS[0]);
  const chartRef = useRef<HTMLDivElement>(null);
  // picking a market on the board shows it on the big chart and brings the chart into view
  const pick = (m: Market) => {
    setMarket(m);
    const el = chartRef.current;
    if (el && el.getBoundingClientRect().top > window.innerHeight * 0.6) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <>
      <PageHero
        kicker={l("Live Markets", "الأسواق")}
        title={l("The markets, live", "الأسواق، مباشرة")}
        lead={l("Charts, currency heatmap and the economic calendar, updated in real time.", "شارتات، خريطة العملات، والتقويم الاقتصادي، بتتحدّث لحظياً.")}
      />
      <section className="wrap space-y-6">
        <LiveBoard selected={market.pair} onPick={pick} />
        <div ref={chartRef} className="scroll-mt-24">
          <MarketChart market={market} />
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Reveal className="card p-4">
            <h3 className="mb-3 font-bold">{t(l("Currency heatmap", "خريطة العملات"))}</h3>
            <FxHeatmap />
          </Reveal>
          <Reveal className="card p-4">
            <h3 className="mb-3 font-bold">{t(l("Economic calendar", "التقويم الاقتصادي"))}</h3>
            <EventCalendar />
          </Reveal>
        </div>
        <div className="flex justify-center">
          <OrbexCta from="/markets" />
        </div>
      </section>
    </>
  );
}

const NEW_BOT_MS = 30 * 864e5;

/** A paid bot is ordered by message: nothing is charged on this site. */
function OrderLink({ b }: { b: BotItem }) {
  const { t } = useI18n();
  const { whatsapp, email } = useConfig();
  // the team adds the bot to the account with this email
  const me = useAccount();
  const mine = me?.signedIn ? l(` My account: ${me.email}`, ` حسابي: ${me.email}`) : l("", "");
  const text = t(l(`Hi, I'd like to get the bot ${b.name}.${mine.en}`, `مرحبا، حابب احصل على البوت ${b.name}.${mine.ar}`));
  const phone = whatsapp.replace(/\D/g, "");
  const href = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}` : `mailto:${email}?subject=${encodeURIComponent(b.name)}&body=${encodeURIComponent(text)}`;
  return (
    <a href={href} target={phone ? "_blank" : undefined} rel="noopener noreferrer" onClick={() => track("trading", "bot_order", "/bots", { id: b.id })} className="btn-primary px-4 py-2.5 text-xs">
      <ShoppingBag size={15} /> {t(l("Order it", "اطلبه"))}
    </a>
  );
}

function SellBand() {
  const { t } = useI18n();
  const { features } = useConfig();
  if (!features.submissions) return null;
  return (
    <Link to="/submit" data-tour="bots-submit" className="card card-hover mb-6 flex items-center gap-4 p-4 sm:p-5">
      <Code2 size={24} className="shrink-0 text-aq-light" aria-hidden />
      <span className="min-w-0 flex-1">
        <b className="block">{t(l("Have an idea, or built a bot yourself?", "عندك فكرة، أو بنيت بوت بنفسك؟"))}</b>
        <span className="text-sm text-mute">{t(l("Suggest it, or sell it here and take your share.", "اقترحها، أو بيعه هون وخود حصتك."))}</span>
      </span>
      <ArrowRight size={18} className="nudge shrink-0 text-aq-light rtl:rotate-180" aria-hidden />
    </Link>
  );
}

function Bots() {
  const { t, lang } = useI18n();
  const { bots: all } = useConfig();
  const style = useStyle();
  const bots = all.filter((b) => b.style === "both" || b.style === style);
  // a saved link to one bot (#bot-5) opens on the style that bot is for
  const { hash } = useLocation();
  useEffect(() => {
    const linked = all.find((b) => `#bot-${b.id}` === hash);
    if (linked && linked.style !== "both") setStyle(linked.style);
    if (linked) requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" }));
  }, [hash]); // eslint-disable-line react-hooks/exhaustive-deps
  const [filter, setFilter] = useState<"all" | "MQL4" | "MQL5">("all");
  const [market, setMarket] = useState("all");
  // only offer the market groups that some bot actually trades
  const groups = MARKET_GROUPS.filter((g) => bots.some((b) => marketGroup(b.market) === g.id));
  const list = bots.filter((b) => (filter === "all" || b.platform === filter) && (market === "all" || marketGroup(b.market) === market));
  const chip = (on: boolean) => `min-h-[44px] rounded-xl border px-4 py-2 text-sm font-bold transition ${on ? "border-aq bg-aq/15" : "border-ink-line text-mute hover:text-white"}`;
  return (
    <>
      <PageHero
        kicker={l("Bots & Expert Advisors", "البوتات والإكسبرتات")}
        title={l("Ready-made MetaTrader bots", "بوتات MetaTrader جاهزة")}
        lead={l("Expert Advisors for MT4 and MT5, tested and compiled before release. Run them on your Orbex MetaTrader account.", "Expert Advisors لـ MT4 و MT5، مُختبرة ومُجمّعة قبل النشر. شغّلها على حساب MetaTrader تبعك على Orbex.")}
      />
      <section className="wrap">
        <SellBand />
        <StyleSwitch className="mb-4" />
        <div data-tour="bots-filters" className="mb-6 flex flex-wrap items-center gap-2">
          {(["all", "MQL4", "MQL5"] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={chip(filter === f)} aria-pressed={filter === f}>
              {f === "all" ? t(l("All", "الكل")) : f === "MQL4" ? "MT4" : "MT5"}
            </button>
          ))}
          {groups.length > 1 && (
            <>
              {/* phones: the market filters start on their own row; wider: a divider */}
              <span className="basis-full sm:mx-1 sm:h-6 sm:w-px sm:basis-auto sm:bg-ink-line" />
              {[{ id: "all", label: l("All markets", "كل الأسواق") }, ...groups].map((g) => (
                <button key={g.id} onClick={() => setMarket(g.id)} className={chip(market === g.id)} aria-pressed={market === g.id}>
                  {t(g.label)}
                </button>
              ))}
            </>
          )}
        </div>
        {list.length === 0 && bots.length > 0 ? (
          <Reveal className="card flex flex-col items-center py-12 text-center">
            <p className="mb-4 text-mute">{t(l("No bots match these filters yet.", "ما في بوتات بهالفلاتر لهلق."))}</p>
            <button
              className="btn-ghost px-4 py-2.5 text-xs"
              onClick={() => {
                setFilter("all");
                setMarket("all");
              }}
            >
              {t(l("Show all bots", "اعرض كل البوتات"))}
            </button>
          </Reveal>
        ) : list.length === 0 && all.length > 0 ? (
          <Reveal className="card flex flex-col items-center py-12 text-center">
            <Bot size={36} className="mb-4 text-aq-light" />
            <p className="max-w-md text-mute">{t(style === "day" ? l("No bot for day traders yet. The ones we have are for long-term trading.", "لسا ما في بوت للمتداول اليومي. الموجودين هلق للتداول طويل الأمد.") : l("No bot for long-term trading yet. The ones we have are for day traders.", "لسا ما في بوت لطويل الأمد. الموجودين هلق للمتداول اليومي."))}</p>
          </Reveal>
        ) : list.length === 0 ? (
          <Reveal className="card flex flex-col items-center py-16 text-center" data-tour="bots-empty">
            <Bot size={40} className="mb-4 text-aq-light" />
            <h3 className="mb-2 text-xl font-bold">{t(l("New bots are coming soon", "بوتات جديدة جايّة قريباً"))}</h3>
            <p className="max-w-md text-mute">{t(l("Open your Orbex account now to be ready when they launch.", "افتح حسابك على Orbex هلق لتكون جاهز لما تنزل."))}</p>
            <div className="mt-6">
              <OrbexCta from="/bots-empty" />
            </div>
          </Reveal>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((b, i) => (
              <Reveal key={b.id} id={`bot-${b.id}`} delay={(i % 3) * 0.06} className="card card-hover flex scroll-mt-24 flex-col overflow-hidden p-0" data-tour={i === 0 ? "bots-card" : undefined}>
                {b.image_url ? (
                  <img src={b.image_url} alt="" className="h-40 w-full object-cover" loading="lazy" />
                ) : (
                  <div className="grid h-40 place-items-center bg-gradient-to-br from-aq/20 to-ink-3">
                    <Bot size={44} className="text-aq-light" />
                  </div>
                )}
                <div className="flex flex-1 flex-col p-6">
                  <div className="mb-3 flex flex-wrap gap-2">
                    {Date.now() - new Date(b.created_at).getTime() < NEW_BOT_MS && (
                      <span className="chip border-emerald-400/40 bg-emerald-500/10 text-emerald-300">{t(l("New", "جديد"))}</span>
                    )}
                    <span className="chip">{b.platform === "MQL4" ? "MT4" : "MT5"}</span>
                    {b.style !== "both" && <span className="chip">{t(STYLE_NAME[b.style])}</span>}
                    {b.locked && <span className="chip"><Lock size={12} /> {t(l("Orbex only", "على Orbex بس"))}</span>}
                    {b.market && (
                      <span className="chip border-ink-line bg-white/5 text-[#c9d7ea]" dir="ltr">
                        {b.market}
                      </span>
                    )}
                  </div>
                  <div className="mb-2 flex items-start gap-2">
                    <h3 className="min-w-0 flex-1 text-lg font-bold">{b.name}</h3>
                    <Fav kind="bot" id={b.id} name={b.name} className="-me-2 -mt-1.5" />
                  </div>
                  {(b.developer || b.price) && (
                    <p className="-mt-1 mb-3 flex flex-wrap items-center gap-x-3 text-sm text-mute">
                      {b.developer && <span>{t(l("By", "من تطوير"))} <bdi className="text-[#c4d4ea]">{b.developer}</bdi></span>}
                      {b.price && <bdi className="font-bold text-white">{b.price}</bdi>}
                    </p>
                  )}
                  <p className="mb-5 text-sm leading-relaxed text-mute">{lang === "ar" ? b.desc_ar || b.desc_en : b.desc_en || b.desc_ar}</p>
                  {b.profit_pct != null && (
                    <dl className="mb-5 grid grid-cols-3 gap-2 rounded-xl border border-ink-line bg-white/[0.03] p-3 text-center" dir="ltr">
                      <div>
                        <dt className="text-[12px] sm:text-[11px] text-mute">{t(l("Profit", "الربح"))}</dt>
                        <dd className={`font-extrabold tabular-nums ${b.profit_pct >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                          <CountUp text={`${b.profit_pct > 0 ? "+" : ""}${b.profit_pct}%`} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[12px] sm:text-[11px] text-mute">{t(l("Win rate", "نسبة الربح"))}</dt>
                        <dd className="font-extrabold tabular-nums">{b.win_rate != null ? <CountUp text={`${b.win_rate}%`} /> : "–"}</dd>
                      </div>
                      <div>
                        <dt className="text-[12px] sm:text-[11px] text-mute">{t(l("Max drawdown", "أقصى تراجع"))}</dt>
                        <dd className="font-extrabold tabular-nums">{b.max_dd != null ? `${b.max_dd}%` : "–"}</dd>
                      </div>
                      {b.results_period && <dd className="col-span-3 text-[12px] sm:text-[11px] text-mute">{b.results_period} · {t(l("past results, not a promise", "نتائج سابقة، مو وعد"))}</dd>}
                    </dl>
                  )}
                  <div className="mt-auto flex flex-wrap gap-2">
                    {b.file_url && (
                      <a href={b.file_url} onClick={() => track("trading", "bot_download", "/bots", { id: b.id })} className="btn-ghost px-4 py-2.5 text-xs">
                        <Download size={15} /> {t(l("Download", "تحميل"))}
                      </a>
                    )}
                    {b.hosted && !b.paid && (
                      <Link to={`/account?bot=${b.id}`} onClick={() => track("trading", "bot_download", "/bots", { id: b.id })} className="btn-primary px-4 py-2.5 text-xs">
                        <Download size={15} /> {t(l("Get it", "خوده"))}
                      </Link>
                    )}
                    {b.paid && <OrderLink b={b} />}
                    <a {...orbexLink("trading", `/bots/${b.id}`)} className={`${b.paid || b.hosted ? "btn-ghost" : "btn-primary"} px-4 py-2.5 text-xs`}>
                      <RollText text={t(l("Run it on Orbex", "شغّله على Orbex"))} />
                    </a>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        )}
        <RiskLine />
      </section>
    </>
  );
}

function OrbexPage() {
  const { t } = useI18n();
  return (
    <>
      <PageHero
        kicker={l("Orbex Account", "حساب Orbex")}
        title={l("Open your Orbex account in 4 steps", "افتح حسابك على Orbex بـ 4 خطوات")}
        lead={l("AlgoQuant is an Orbex partner. Open your account through our link and get access to our tools and bots.", "AlgoQuant شريك لـ Orbex. افتح حسابك عن طريق رابطنا ووصل لأدواتنا وبوتاتنا.")}
      >
        <OrbexCta from="/orbex-hero" big />
      </PageHero>
      <section className="wrap">
        <div data-tour="orbex-steps" className="grid gap-4 md:grid-cols-4">
          {orbexSteps.map((s, i) => {
            const Icon = s.icon;
            return (
              <Reveal key={i} delay={i * 0.07} className="card relative">
                <span aria-hidden className="absolute end-5 top-5 text-4xl font-extrabold text-ink-line">0{i + 1}</span>
                <Icon size={26} className="mb-6 text-aq-light" />
                <h3 className="mb-1.5 text-lg font-bold">{t(s.title)}</h3>
                <p className="text-sm leading-relaxed text-mute">{t(s.desc)}</p>
              </Reveal>
            );
          })}
        </div>
        <Reveal className="mt-10 flex flex-col items-center gap-5 rounded-3xl border border-ink-line bg-ink-2/60 p-6 text-center sm:p-10">
          <OrbexLogoLink site="trading" from="/orbex-logo" className="h-7" />
          <p className="max-w-xl text-mute">{t(l("Orbex services may not be available in every country. Orbex checks eligibility during registration.", "خدمات Orbex ممكن ما تكون متاحة بكل الدول. Orbex بتتحقّق من الأهلية وقت التسجيل."))}</p>
          <OrbexCta from="/orbex-bottom" big />
        </Reveal>
        <RiskLine />
      </section>
    </>
  );
}

function Risk() {
  const { t } = useI18n();
  const [open, setOpen] = useState(0);
  return (
    <>
      <PageHero
        kicker={l("Risk & FAQ", "المخاطر والأسئلة")}
        title={l("Trade with your eyes open", "تداول وعيونك مفتّحة")}
        lead={l("CFDs are complex instruments and come with a high risk of losing money rapidly due to leverage.", "عقود الفروقات أدوات معقّدة وفيها مخاطرة عالية بخسارة المال بسرعة بسبب الرافعة المالية.")}
      />
      <section className="wrap max-w-3xl">
        <div className="space-y-3" data-tour="risk-faq">
          {faq.map((f, i) => (
            <Reveal key={i} delay={i * 0.04} className="card p-0">
              <button className="flex w-full items-center justify-between gap-4 p-5 text-start font-bold" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>
                {t(f.q)}
                <ChevronDown size={18} className={`shrink-0 transition ${open === i ? "rotate-180 text-aq-light" : "text-mute"}`} />
              </button>
              <AnimatePresence initial={false}>
                {open === i && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <p className="px-5 pb-5 text-sm leading-relaxed text-mute">{t(f.a)}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </Reveal>
          ))}
        </div>
      </section>
    </>
  );
}

export default function TradingSite() {
  const { t } = useI18n();
  const next = useLocation().pathname;
  useEffect(() => preload(next), [next]);
  const location = usePageLocation();
  const { features, bots } = useConfig();
  useScrollReveal(location.pathname);
  useSpotlight();
  const closed = (
    <div className="wrap pt-32">
      <Empty title={l("This section is closed right now", "هالقسم مسكّر هلق")} />
    </div>
  );
  return (
    <Shell
      site="trading"
      nav={navItems(features, bots.length > 0)}
      cta={
        <a {...orbexLink("trading", "/header")} className="btn-primary h-10 whitespace-nowrap px-4 py-0">
          <RollText text={t(l("Open account", "افتح حساب"))} />
        </a>
      }
    >
      <Suspense fallback={<div className="wrap min-h-dvh pt-32"><Loading /></div>}>
      <Routes location={location}>
        <Route path="/" element={<Home />} />
        <Route path="/opportunities" element={features.opportunities || features.insights ? <OpportunitiesPage /> : closed} />
        <Route path="/insights" element={<Navigate to="/opportunities#view" replace />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="/account/reset" element={<ResetPage />} />
        <Route path="/my" element={<DeskPage />} />
        <Route path="/connect" element={<ConnectPage />} />
        <Route path="/submit" element={<SubmitPage />} />
        <Route path="/submit/t/:token" element={<PortalPage />} />
        <Route path="/terms" element={<LegalPage key="terms" doc="terms" />} />
        <Route path="/privacy" element={<LegalPage key="privacy" doc="privacy" />} />
        <Route path="/indicators" element={<LabPage />} />
        <Route path="/indicators/:id" element={<IndicatorPage />} />
        <Route path="/academy" element={<AcademyPage />} />
        <Route path="/regimes" element={<RegimesPage />} />
        <Route path="/research" element={features.quant ? <ResearchPage /> : closed} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/calculator" element={<CalculatorPage />} />
        <Route path="/markets" element={<Markets />} />
        <Route path="/bots" element={<Bots />} />
        <Route path="/orbex" element={<OrbexPage />} />
        <Route path="/risk" element={<Risk />} />
        <Route path="*" element={<Home />} />
      </Routes>
      </Suspense>
    </Shell>
  );
}
