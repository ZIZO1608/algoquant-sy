import { AnimatePresence, motion } from "framer-motion";
import { RollText } from "../../components/RollText";
import { ArrowRight, BarChart3, Bot, ChevronDown, Download, GraduationCap, LineChart, ShieldCheck, Target, UserPlus, Wallet } from "lucide-react";
import { useState } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { PracticeSim } from "../../components/PracticeSim";
import { Shell, type NavItem } from "../../components/Shell";
import { TradingView } from "../../components/TradingView";
import { HorizontalScroll, ScrollText, SpotCard, ZoomReveal } from "../../components/motion";
import { OrbexBadge, PageHero, Reveal, SectionHead } from "../../components/ui";
import { MarketHero } from "./MarketHero";
import { useConfig } from "../../lib/config";
import { l, useI18n, type L } from "../../lib/i18n";
import { GlowText } from "../../components/GlowText";
import { orbexHref, track } from "../../lib/track";

const nav: NavItem[] = [
  { to: "/", label: l("Home", "الرئيسية") },
  { to: "/markets", label: l("Markets", "الأسواق") },
  { to: "/practice", label: l("Practice", "جرّب") },
  { to: "/bots", label: l("Bot Vault", "البوتات") },
  { to: "/orbex", label: l("Orbex", "Orbex") },
  { to: "/risk", label: l("FAQ", "الأسئلة") },
];

const TICKERS = {
  symbols: [
    { proName: "OANDA:XAUUSD", title: "Gold" },
    { proName: "FX:EURUSD", title: "EUR/USD" },
    { proName: "FX:GBPUSD", title: "GBP/USD" },
    { proName: "FX:USDJPY", title: "USD/JPY" },
    { proName: "BITSTAMP:BTCUSD", title: "Bitcoin" },
    { proName: "TVC:USOIL", title: "Oil" },
    { proName: "FOREXCOM:SPXUSD", title: "S&P 500" },
    { proName: "FOREXCOM:NSXUSD", title: "Nasdaq 100" },
  ],
  showSymbolLogo: true,
  displayMode: "adaptive",
};

function OrbexCta({ from, label, big = false }: { from: string; label?: L; big?: boolean }) {
  const { t } = useI18n();
  return (
    <a href={orbexHref("trading", from)} className={`btn-primary ${big ? "px-7 py-4 text-base" : ""}`}>
      <RollText text={t(label ?? l("Open your Orbex account", "افتح حسابك على Orbex"))} /> <ArrowRight size={18} className="rtl:rotate-180" />
    </a>
  );
}

function RiskLine() {
  const { t } = useI18n();
  return (
    <p className="mt-4 text-xs leading-relaxed text-mute/80">
      {t(l("Trading CFDs involves a high risk of losing money. Only trade with money you can afford to lose.", "تداول عقود الفروقات فيه مخاطرة عالية بخسارة المال. تداول بس بالمال اللي بتقدر تتحمّل خسارته."))}
    </p>
  );
}

function Journey() {
  const { t } = useI18n();
  const steps = [
    { to: "/markets", icon: LineChart, title: l("Watch the markets", "تابع الأسواق"), desc: l("Live charts, heatmaps and the calendar of big events.", "شارتات مباشرة، خريطة حرارية، ومواعيد الأحداث الكبيرة.") },
    { to: "/practice", icon: Target, title: l("Practice for free", "جرّب ببلاش"), desc: l("4 practice trades with live prices and virtual money.", "4 صفقات تجريبية بأسعار مباشرة وأموال افتراضية.") },
    { to: "/bots", icon: Bot, title: l("Pick a bot", "اختار بوت"), desc: l("MetaTrader bots for MT4 and MT5, ready to install.", "بوتات MetaTrader لـ MT4 و MT5، جاهزة للتركيب.") },
    { to: "/orbex", icon: UserPlus, title: l("Open your Orbex account", "افتح حسابك على Orbex"), desc: l("Register, verify and fund through our partner link.", "سجّل، وثّق، وموّل عن طريق رابط الشراكة.") },
    { to: "/risk", icon: ShieldCheck, title: l("Trade with care", "تداول بوعي"), desc: l("Know the risks and only trade what you can afford to lose.", "اعرف المخاطر وتداول بس بالمال اللي بتتحمّل خسارته.") },
  ];
  return (
    <section className="mt-28">
      <HorizontalScroll header={<SectionHead kicker={l("Your path", "طريقك")} title={l("From first look to first trade", "من أول نظرة لأول صفقة")} />}>
        {steps.map((s, i) => {
          const Icon = s.icon;
          return (
            <SpotCard key={s.to} tilt={false} className="flex shrink-0 flex-col p-7 lg:h-[340px] lg:w-[340px]">
              <div className="mb-8 flex items-start justify-between">
                <span className="grid h-16 w-16 place-items-center rounded-2xl border border-aq/40 bg-gradient-to-br from-aq/30 to-transparent text-aq-light icon-tile">
                  <Icon size={30} />
                </span>
                <span className="text-xs font-bold uppercase tracking-widest text-aq-light/70">{t(l("Step", "خطوة"))} {i + 1}</span>
              </div>
              <h3 className="mb-2 text-2xl font-extrabold">{t(s.title)}</h3>
              <p className="mb-6 text-sm leading-relaxed text-mute">{t(s.desc)}</p>
              <Link to={s.to} className="mt-auto inline-flex items-center gap-1.5 text-sm font-bold text-aq-light">
                <RollText text={t(l("Open", "افتح"))} /> <ArrowRight size={15} className="rtl:rotate-180" />
              </Link>
            </SpotCard>
          );
        })}
      </HorizontalScroll>
    </section>
  );
}

function Home() {
  const { t } = useI18n();
  return (
    <>
      <MarketHero badge={<OrbexBadge className="h-6 opacity-90" />} />
      <div className="border-y border-ink-line bg-ink-2/40">
        <TradingView widget="ticker-tape" config={TICKERS} height={46} />
      </div>


      <section className="wrap mt-28 max-w-4xl">
        <ScrollText
          className="text-2xl font-bold leading-snug sm:text-4xl"
          text={t(
            l(
              "Markets move fast. The traders who last watch first, practice with virtual money, and never risk what they can't afford to lose.",
              "الأسواق بتتحرّك بسرعة. المتداول اللي بيكمّل بيراقب أول، بيتمرّن بمصاري وهمية، وما بيخاطر بشي ما بيقدر يخسره.",
            ),
          )}
        />
      </section>

      <Journey />

      <section className="wrap mt-24">
        <SectionHead kicker={l("Our partner", "شريكنا")} title={l("Powered by Orbex", "بالشراكة مع Orbex")} />
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { icon: ShieldCheck, v: l("Multi-regulated", "مرخّصة من عدة جهات"), d: l("A transparent trading environment since 2011.", "بيئة تداول شفافة من 2011.") },
            { icon: BarChart3, v: l("300+ markets", "+300 سوق"), d: l("Forex, indices, stocks, metals, energies and crypto CFDs.", "عملات، مؤشرات، أسهم، معادن، طاقة وكريبتو.") },
            { icon: GraduationCap, v: l("Education & research", "تعليم وأبحاث"), d: l("Learning resources and market research for traders.", "مصادر تعليمية وأبحاث سوق للمتداولين.") },
          ].map((x, i) => {
            const Icon = x.icon;
            return (
              <Reveal key={i} delay={i * 0.08} className="h-full">
                <SpotCard className="h-full">
                  <Icon size={24} className="mb-4 text-aq-light" />
                  <p className="mb-1 text-xl font-extrabold">{t(x.v)}</p>
                  <p className="text-sm text-mute">{t(x.d)}</p>
                </SpotCard>
              </Reveal>
            );
          })}
        </div>
        <ZoomReveal className="mt-6 flex flex-col items-start gap-4 border border-aq/40 bg-gradient-to-br from-aq/20 to-ink-2 p-8 sm:flex-row sm:items-center sm:justify-between">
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
  return (
    <>
      <PageHero
        kicker={l("Live Markets", "الأسواق")}
        title={l("The markets, live", "الأسواق، مباشرة")}
        lead={l("Charts, currency heatmap and the economic calendar, updated in real time.", "شارتات، خريطة العملات، والتقويم الاقتصادي، بتتحدّث لحظياً.")}
      />
      <section className="wrap space-y-6">
        <Reveal className="card overflow-hidden p-2">
          <TradingView
            widget="advanced-chart"
            height={560}
            config={{ autosize: true, symbol: "OANDA:XAUUSD", interval: "60", style: "1", allow_symbol_change: true, hide_side_toolbar: false, backgroundColor: "rgba(13,26,49,1)" }}
          />
        </Reveal>
        <div className="grid gap-6 lg:grid-cols-2">
          <Reveal className="card p-4">
            <h3 className="mb-3 font-bold">{t(l("Currency heatmap", "خريطة العملات"))}</h3>
            <TradingView widget="forex-heat-map" height={420} config={{ width: "100%", height: 420, currencies: ["EUR", "USD", "JPY", "GBP", "CHF", "AUD", "CAD"] }} />
          </Reveal>
          <Reveal className="card p-4">
            <h3 className="mb-3 font-bold">{t(l("Economic calendar", "التقويم الاقتصادي"))}</h3>
            <TradingView widget="events" height={420} config={{ width: "100%", height: 420, importanceFilter: "0,1", countryFilter: "us,eu,gb,jp,sa,ae" }} />
          </Reveal>
        </div>
        <div className="flex justify-center">
          <OrbexCta from="/markets" />
        </div>
      </section>
    </>
  );
}

function Practice() {
  return (
    <>
      <PageHero
        kicker={l("Practice Mode", "الوضع التجريبي")}
        title={l("Practice with live prices, for free", "جرّب بأسعار مباشرة، ببلاش")}
        lead={l("You get free practice trades with virtual money. When you're ready, open your real Orbex account.", "عندك صفقات تجريبية مجانية بأموال افتراضية. لما تكون جاهز، افتح حسابك الحقيقي على Orbex.")}
      />
      <section className="wrap">
        <PracticeSim />
        <RiskLine />
      </section>
    </>
  );
}

function Bots() {
  const { t, lang } = useI18n();
  const { bots } = useConfig();
  const [filter, setFilter] = useState<"all" | "MQL4" | "MQL5">("all");
  const list = bots.filter((b) => filter === "all" || b.platform === filter);
  return (
    <>
      <PageHero
        kicker={l("Bot Vault", "Bot Vault")}
        title={l("Ready-made MetaTrader bots", "بوتات MetaTrader جاهزة")}
        lead={l("Expert Advisors for MT4 and MT5, tested and compiled before release. Run them on your Orbex MetaTrader account.", "Expert Advisors لـ MT4 و MT5، مُختبرة ومُجمّعة قبل النشر. شغّلها على حساب MetaTrader تبعك على Orbex.")}
      />
      <section className="wrap">
        <div className="mb-6 flex gap-2">
          {(["all", "MQL4", "MQL5"] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`rounded-xl border px-4 py-2 text-sm font-bold ${filter === f ? "border-aq bg-aq/15" : "border-ink-line text-mute"}`}>
              {f === "all" ? t(l("All", "الكل")) : f}
            </button>
          ))}
        </div>
        {list.length === 0 ? (
          <Reveal className="card flex flex-col items-center py-16 text-center">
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
              <Reveal key={b.id} delay={(i % 3) * 0.06} className="card card-hover flex flex-col overflow-hidden p-0">
                {b.image_url ? (
                  <img src={b.image_url} alt="" className="h-40 w-full object-cover" loading="lazy" />
                ) : (
                  <div className="grid h-40 place-items-center bg-gradient-to-br from-aq/20 to-ink-3">
                    <Bot size={44} className="text-aq-light" />
                  </div>
                )}
                <div className="flex flex-1 flex-col p-6">
                  <div className="mb-3 flex gap-2">
                    <span className="chip">{b.platform}</span>
                    {b.market && (
                      <span className="chip border-ink-line bg-white/5 text-[#c9d7ea]" dir="ltr">
                        {b.market}
                      </span>
                    )}
                  </div>
                  <h3 className="mb-2 text-lg font-bold">{b.name}</h3>
                  <p className="mb-5 text-sm leading-relaxed text-mute">{lang === "ar" ? b.desc_ar || b.desc_en : b.desc_en || b.desc_ar}</p>
                  {b.profit_pct != null && (
                    <dl className="mb-5 grid grid-cols-3 gap-2 rounded-xl border border-ink-line bg-white/[0.03] p-3 text-center" dir="ltr">
                      <div>
                        <dt className="text-[11px] text-mute">{t(l("Profit", "الربح"))}</dt>
                        <dd className={`font-extrabold tabular-nums ${b.profit_pct >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                          {b.profit_pct > 0 ? "+" : ""}
                          {b.profit_pct}%
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-mute">{t(l("Win rate", "نسبة الربح"))}</dt>
                        <dd className="font-extrabold tabular-nums">{b.win_rate != null ? `${b.win_rate}%` : "–"}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-mute">{t(l("Max drawdown", "أقصى تراجع"))}</dt>
                        <dd className="font-extrabold tabular-nums">{b.max_dd != null ? `${b.max_dd}%` : "–"}</dd>
                      </div>
                      {b.results_period && <dd className="col-span-3 text-[11px] text-mute">{b.results_period} · {t(l("past results, not a promise", "نتائج سابقة، مو وعد"))}</dd>}
                    </dl>
                  )}
                  <div className="mt-auto flex flex-wrap gap-2">
                    {b.file_url && (
                      <a href={b.file_url} onClick={() => track("trading", "bot_download", "/bots", { id: b.id })} className="btn-ghost px-4 py-2.5 text-xs">
                        <Download size={15} /> {t(l("Download", "تحميل"))}
                      </a>
                    )}
                    <a href={orbexHref("trading", `/bots/${b.id}`)} className="btn-primary px-4 py-2.5 text-xs">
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
  const steps = [
    { icon: UserPlus, title: l("Register", "سجّل"), desc: l("Press the button below and fill in your details on Orbex.", "اضغط الزر تحت وعبّي معلوماتك على Orbex.") },
    { icon: ShieldCheck, title: l("Verify", "وثّق حسابك"), desc: l("Upload your ID and proof of address as Orbex asks.", "ارفع هويتك وإثبات السكن متل ما بتطلب Orbex.") },
    { icon: Wallet, title: l("Fund", "موّل"), desc: l("Deposit using one of the payment methods Orbex offers.", "اعمل إيداع بإحدى طرق الدفع اللي بتقدّمها Orbex.") },
    { icon: BarChart3, title: l("Trade", "تداول"), desc: l("Log in to MT4 / MT5 and add bots from the Bot Vault.", "ادخل على MT4 / MT5 وضيف بوتات من Bot Vault.") },
  ];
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
        <div className="grid gap-4 md:grid-cols-4">
          {steps.map((s, i) => {
            const Icon = s.icon;
            return (
              <Reveal key={i} delay={i * 0.07} className="card relative">
                <span className="absolute end-5 top-5 text-4xl font-extrabold text-ink-line">0{i + 1}</span>
                <Icon size={26} className="mb-6 text-aq-light" />
                <h3 className="mb-1.5 text-lg font-bold">{t(s.title)}</h3>
                <p className="text-sm leading-relaxed text-mute">{t(s.desc)}</p>
              </Reveal>
            );
          })}
        </div>
        <Reveal className="mt-10 flex flex-col items-center gap-5 rounded-3xl border border-ink-line bg-ink-2/60 p-10 text-center">
          <OrbexBadge className="h-7" />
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
  const faq: { q: L; a: L }[] = [
    { q: l("Is the practice mode real money?", "الوضع التجريبي بأموال حقيقية؟"), a: l("No. It uses virtual money and live prices so you can learn how trading works.", "لا. بيستخدم أموال افتراضية وأسعار مباشرة لتتعلّم كيف بيشتغل التداول.") },
    { q: l("Do the bots guarantee profit?", "البوتات بتضمن ربح؟"), a: l("No bot or strategy can guarantee profit. Past results do not predict future results. Always test on a demo account first.", "ما في بوت أو استراتيجية بتضمن الربح. النتائج السابقة ما بتتنبأ بالمستقبل. جرّب دايماً على حساب تجريبي أول.") },
    { q: l("Which platforms do the bots run on?", "على أي منصّات بتشتغل البوتات؟"), a: l("MQL4 bots run on MetaTrader 4 and MQL5 bots run on MetaTrader 5.", "بوتات MQL4 بتشتغل على MetaTrader 4 وبوتات MQL5 على MetaTrader 5.") },
    { q: l("Who holds my money?", "مين بيمسك مصاري؟"), a: l("Your funds are held by Orbex in your own trading account. AlgoQuant never holds client money.", "أموالك عند Orbex بحساب التداول تبعك. AlgoQuant ما بتمسك أموال العملاء أبداً.") },
    { q: l("Is AlgoQuant giving financial advice?", "AlgoQuant بتعطي نصيحة مالية؟"), a: l("No. We provide tools, technology and education. Every trading decision is yours.", "لا. منقدّم أدوات وتكنولوجيا وتعليم. كل قرار تداول هو قرارك.") },
  ];
  const [open, setOpen] = useState(0);
  return (
    <>
      <PageHero
        kicker={l("Risk & FAQ", "المخاطر والأسئلة")}
        title={l("Trade with your eyes open", "تداول وعيونك مفتّحة")}
        lead={l("CFDs are complex instruments and come with a high risk of losing money rapidly due to leverage.", "عقود الفروقات أدوات معقّدة وفيها مخاطرة عالية بخسارة المال بسرعة بسبب الرافعة المالية.")}
      />
      <section className="wrap max-w-3xl">
        <div className="space-y-3">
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
  const location = useLocation();
  return (
    <Shell
      site="trading"
      nav={nav}
      cta={
        <a href={orbexHref("trading", "/header")} className="btn-primary h-10 py-0">
          <RollText text={t(l("Open account", "افتح حساب"))} />
        </a>
      }
    >
      <Routes location={location}>
        <Route path="/" element={<Home />} />
        <Route path="/markets" element={<Markets />} />
        <Route path="/practice" element={<Practice />} />
        <Route path="/bots" element={<Bots />} />
        <Route path="/orbex" element={<OrbexPage />} />
        <Route path="/risk" element={<Risk />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </Shell>
  );
}
