import { AnimatePresence, motion } from "framer-motion";
import { RollText } from "../../components/RollText";
import { ArrowRight, Bot, ChevronDown, Download, FlaskConical, Maximize2, Minimize2 } from "lucide-react";
import { faq, journey, MARKET_GROUPS, marketGroup, orbexSteps, partnerPoints, riskLine } from "../../content/trading";
import { useEffect, useRef, useState } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { Shell, type NavItem } from "../../components/Shell";
import { TradingView } from "../../components/TradingView";
import { HorizontalScroll, ScrollText, SpotCard, ZoomReveal } from "../../components/motion";
import { OrbexLogoLink, PageHero, Reveal, SectionHead } from "../../components/ui";
import { MarketHero } from "./MarketHero";
import { LiveBoard } from "./LiveBoard";
import { IndicatorLab } from "./Indicators";
import { MARKETS, type Market } from "../../lib/market";
import { useConfig } from "../../lib/config";
import { l, useI18n, type L } from "../../lib/i18n";
import { GlowText } from "../../components/GlowText";
import { orbexLink, track } from "../../lib/track";

const nav: NavItem[] = [
  { to: "/", label: l("Home", "الرئيسية") },
  { to: "/indicators", label: l("Indicators", "المؤشرات") },
  { to: "/bots", label: l("Bots & EAs", "البوتات") },
  { to: "/markets", label: l("Markets", "الأسواق") },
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
      <HorizontalScroll header={<SectionHead kicker={l("Your path", "طريقك")} title={l("From first look to first trade", "من أول نظرة لأول صفقة")} />}>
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

function IndicatorsPage() {
  return (
    <>
      <PageHero
        kicker={l("Indicator Lab", "مختبر المؤشرات")}
        title={l("The best setting for every indicator, tested", "أفضل إعداد لكل مؤشر، مدروس إحصائياً")}
        lead={l(
          "Don't guess between MA 10, 20 or 200. We test every common setting of each indicator on real prices every day, and show how many of its signals won and lost.",
          "لا تحزر بين أفريج 10 أو 20 أو 200. منختبر كل إعداد معروف لكل مؤشر على أسعار حقيقية كل يوم، ومنوريك كم إشارة ربحت وكم خسرت.",
        )}
      />
      <IndicatorLab />
      <section className="wrap mt-8">
        <div className="flex justify-center">
          <OrbexCta from="/indicators" />
        </div>
        <RiskLine />
      </section>
    </>
  );
}

function Home() {
  const { t } = useI18n();
  return (
    <>
      <MarketHero badge={<OrbexLogoLink site="trading" from="/hero-logo" className="h-6" />} />
      <div className="border-y border-ink-line bg-ink-2/40">
        {/* no fixed height: TradingView draws one row on wide screens and a taller layout on phones */}
        <TradingView widget="ticker-tape" config={TICKERS} className="min-h-[46px]" />
      </div>

      <TwoSections />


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
                  <p className="mb-1 text-xl font-extrabold">{t(x.v)}</p>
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

/** Big live chart. On phones the drawing toolbar is hidden so the candles get the width; the button opens it full screen. */
function MarketChart({ market }: { market: Market }) {
  const { t } = useI18n();
  const [full, setFull] = useState(false);
  const [narrow] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches);

  useEffect(() => {
    if (!full) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [full]);

  const label = full ? t(l("Exit full screen", "إغلاق ملء الشاشة")) : t(l("Full screen", "ملء الشاشة"));
  return (
    <div data-tour="markets-chart" className={full ? "fixed inset-0 z-[70] flex flex-col bg-ink p-2 pt-[max(0.5rem,env(safe-area-inset-top))]" : "card overflow-hidden p-2"}>
      <div className="flex items-center justify-between gap-2 px-2 pb-2">
        <p className="text-sm font-medium text-[#c4d4ea]">
          {t(l("Live chart", "الشارت المباشر"))} <span className="text-mute" dir="ltr">· {market.id}/USD</span>
        </p>
        <button type="button" onClick={() => setFull((f) => !f)} className="btn-ghost h-10 whitespace-nowrap px-3 text-xs sm:h-9" aria-pressed={full}>
          {full ? <Minimize2 size={15} aria-hidden /> : <Maximize2 size={15} aria-hidden />}
          {label}
        </button>
      </div>
      <TradingView
        widget="advanced-chart"
        className={full ? "min-h-0 flex-1" : "h-[min(72vh,560px)] min-h-[420px] lg:h-[min(78vh,720px)]"}
        config={{
          autosize: true,
          symbol: market.tv,
          interval: "60",
          theme: "dark", // this widget ignores colorTheme
          style: "1",
          allow_symbol_change: true,
          hide_side_toolbar: narrow,
          hide_volume: narrow,
          backgroundColor: "rgba(13,26,49,1)",
        }}
      />
    </div>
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
        <LiveBoard selected={market.tv} onPick={pick} />
        <div ref={chartRef} className="scroll-mt-24">
          <MarketChart market={market} />
        </div>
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

const NEW_BOT_MS = 30 * 864e5;

function Bots() {
  const { t, lang } = useI18n();
  const { bots } = useConfig();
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
              <Reveal key={b.id} delay={(i % 3) * 0.06} className="card card-hover flex flex-col overflow-hidden p-0" data-tour={i === 0 ? "bots-card" : undefined}>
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
                        <dt className="text-[12px] sm:text-[11px] text-mute">{t(l("Profit", "الربح"))}</dt>
                        <dd className={`font-extrabold tabular-nums ${b.profit_pct >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                          {b.profit_pct > 0 ? "+" : ""}
                          {b.profit_pct}%
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[12px] sm:text-[11px] text-mute">{t(l("Win rate", "نسبة الربح"))}</dt>
                        <dd className="font-extrabold tabular-nums">{b.win_rate != null ? `${b.win_rate}%` : "–"}</dd>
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
                    <a {...orbexLink("trading", `/bots/${b.id}`)} className="btn-primary px-4 py-2.5 text-xs">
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
  const location = useLocation();
  return (
    <Shell
      site="trading"
      nav={nav}
      cta={
        <a {...orbexLink("trading", "/header")} className="btn-primary h-10 py-0">
          <RollText text={t(l("Open account", "افتح حساب"))} />
        </a>
      }
    >
      <Routes location={location}>
        <Route path="/" element={<Home />} />
        <Route path="/indicators" element={<IndicatorsPage />} />
        <Route path="/markets" element={<Markets />} />
        <Route path="/bots" element={<Bots />} />
        <Route path="/orbex" element={<OrbexPage />} />
        <Route path="/risk" element={<Risk />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </Shell>
  );
}
