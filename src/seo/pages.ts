import { INDICATORS } from "../content/indicators";
import { l, type L } from "../lib/i18n";
import { TITLES } from "./titles";

/**
 * Title, description and main heading of every public page, in English and Arabic.
 * The server puts these in the HTML for search engines, AI assistants and link previews (see render.ts);
 * the browser uses the titles when visitors move between pages.
 */
export type SeoSite = "ai" | "trading";
export type PageMeta = { title: L; desc: L; h1: L; lead: L; crumb: L };

export const PAGES: Record<SeoSite, Record<string, PageMeta>> = {
  ai: {
    "/": {
      title: TITLES.ai["/"],
      desc: l(
        "Arabic and English AI agents for WhatsApp and Instagram, plus CRM, ERP, POS systems and websites. From Aleppo, Syria.",
        "وكلاء ذكاء اصطناعي بيردّوا على زباينك بالعربي والإنكليزي على واتساب وإنستغرام وموقعك، مع أنظمة CRM و ERP و POS ومواقع سريعة. من حلب، سوريا.",
      ),
      h1: l("AI that answers your customers in their dialect", "ذكاء اصطناعي بيرد على زباينك بلهجتهم"),
      // the same lead as the visible home page (src/pages/ai/AiHero.tsx)
      lead: l(
        "Agents that talk to your customers 24/7, systems that run your operations, and websites that sell. In Arabic and English.",
        "وكلاء بيحكوا مع زباينك 24/7، أنظمة بتدير شغلك، ومواقع بتبيع. بالعربي والإنكليزي.",
      ),
      crumb: l("Home", "الرئيسية"),
    },
    "/agents": {
      title: TITLES.ai["/agents"],
      desc: l(
        "AI agents that answer customers, take orders and book appointments 24/7 on your website, WhatsApp, Instagram and Facebook, in Arabic and English.",
        "وكلاء بيردّوا على الزباين، بياخدوا الطلبات وبيحجزوا المواعيد 24/7 على موقعك وواتساب وإنستغرام وفيسبوك، بالعربي والإنكليزي.",
      ),
      h1: l("An AI agent for every business", "وكيل ذكاء اصطناعي لكل شغل"),
      lead: l(
        "Agents that answer customers, take orders and book appointments 24/7 on your website, WhatsApp, Instagram and Facebook.",
        "وكلاء بيردّوا على الزباين، بياخدوا الطلبات وبيحجزوا المواعيد 24/7 على موقعك وواتساب وإنستغرام وفيسبوك.",
      ),
      crumb: l("AI agents", "الوكلاء"),
    },
    "/systems": {
      title: TITLES.ai["/systems"],
      desc: l(
        "CRM, ERP and POS systems built around how your team works: customers, sales, inventory, invoices, accounts and daily reports in one dashboard.",
        "أنظمة CRM و ERP و POS مبنية على طريقة شغل فريقك: الزباين، المبيعات، المخزون، الفواتير، الحسابات والتقارير اليومية بلوحة وحدة.",
      ),
      h1: l("Run your whole business from one dashboard", "دير كل شغلك من لوحة تحكم وحدة"),
      lead: l("CRM, ERP and POS systems built around how your team actually works.", "أنظمة CRM و ERP و POS مبنية على طريقة شغل فريقك الحقيقية."),
      crumb: l("Business systems", "أنظمة الأعمال"),
    },
    "/websites": {
      title: TITLES.ai["/websites"],
      desc: l(
        "Fast websites in Arabic and English: landing pages, company websites, online stores with payments and QR digital menus for restaurants.",
        "مواقع سريعة بالعربي والإنكليزي: صفحات هبوط، مواقع شركات، متاجر إلكترونية مع دفع إلكتروني، ومنيو QR رقمي للمطاعم والكافيهات.",
      ),
      h1: l("Websites that load fast and sell", "مواقع سريعة وبتبيع"),
      lead: l("From a one-page campaign to a full online store, designed for your brand.", "من صفحة حملة وحدة لمتجر إلكتروني كامل، مصمّمة على هوية علامتك."),
      crumb: l("Websites", "المواقع"),
    },
    "/automations": {
      title: TITLES.ai["/automations"],
      desc: l(
        "Comment-to-DM, auto replies, lead capture and follow-ups, plus a Social Agent that answers DMs and comments 24/7 in your brand voice.",
        "Comment-to-DM، ردود تلقائية، جمع العملاء ورسائل متابعة، مع Social Agent بيرد على الرسائل والتعليقات 24/7 بأسلوب علامتك.",
      ),
      h1: l("Reply to every message, instantly", "ردّ على كل رسالة، فوراً"),
      lead: l("Automations that react the moment someone engages, and an AI that runs your inbox.", "أتمتة بتتفاعل بنفس اللحظة، وذكاء اصطناعي بيدير رسائلك."),
      crumb: l("Automations", "الأتمتة"),
    },
    "/contact": {
      title: TITLES.ai["/contact"],
      desc: l(
        "Tell us about your business and get a price for an AI agent, CRM, ERP, POS, website or automation. Or message us on WhatsApp.",
        "احكيلنا عن شغلك وخود سعر لوكيل ذكاء اصطناعي أو شات بوت واتساب، أو نظام CRM أو ERP أو POS، أو موقع أو أتمتة. أو راسلنا مباشرة على واتساب.",
      ),
      h1: l("Tell us what you need", "احكيلنا شو بدك"),
      lead: l("A few quick questions so the price we send fits your business.", "كم سؤال سريع لنبعتلك سعر بيناسب شغلك."),
      crumb: l("Get a quote", "عرض سعر"),
    },
  },
  trading: {
    "/": {
      title: TITLES.trading["/"],
      desc: l(
        "Follow live gold, forex and crypto prices, pick MetaTrader bots for MT4 and MT5, and open your Orbex account.",
        "تابع أسعار الذهب والعملات والكريبتو مباشرة، اختار بوتات MetaTrader لـ MT4 و MT5، وافتح حسابك على Orbex.",
      ),
      h1: l("Watch live prices. Trade when you're ready.", "تابع الأسعار مباشرة. وتداول لما تكون جاهز."),
      lead: l(
        "Markets move fast. The traders who last watch first, test before they trade, and never risk what they can't afford to lose.",
        "الأسواق بتتحرّك بسرعة. المتداول اللي بيكمّل بيراقب أول، بيجرّب قبل ما يتداول، وما بيخاطر بشي ما بيقدر يخسره.",
      ),
      crumb: l("Home", "الرئيسية"),
    },
    "/indicators": {
      title: TITLES.trading["/indicators"],
      desc: l(
        "Which MA, MACD, RSI, Bollinger, Stochastic or Fibonacci setting worked on gold, forex, oil and crypto? Tested daily on real prices, with net results.",
        "أي إعداد للموفينج أو الماكدي أو RSI أو البولينجر أو فيبوناتشي نجح على الذهب والعملات والنفط والكريبتو؟ مدروس يومياً على أسعار حقيقية مع النتيجة الصافية.",
      ),
      h1: l("Indicator Lab: the best setting for every indicator, tested", "مختبر المؤشرات: أفضل إعداد لكل مؤشر، مدروس إحصائياً"),
      lead: l(
        "Don't guess between MA 10, 20 or 200. We test every common setting of each indicator on real prices every day, and show how many of its signals won and lost.",
        "لا تحزر بين أفريج 10 أو 20 أو 200. منختبر كل إعداد معروف لكل مؤشر على أسعار حقيقية كل يوم، ومنوريك كم إشارة ربحت وكم خسرت.",
      ),
      crumb: l("Indicators", "المؤشرات"),
    },
    "/opportunities": {
      title: TITLES.trading["/opportunities"],
      desc: l(
        "Buy and sell setups on gold, forex, oil, indices and crypto, checked every hour, with reasons, stop and target, and where each market leans today.",
        "فرص شراء وبيع على الذهب والعملات والنفط والمؤشرات والكريبتو، منفحصها كل ساعة، مع الأسباب والوقف والهدف، ووين مايل كل سوق اليوم.",
      ),
      h1: l("Opportunities right now", "الفرص الموجودة هلق"),
      lead: l(
        "Every hour we check 11 markets. When several indicators that made money over the last year give the same signal, it shows here with its reasons, its stop and its target. Below it, today's market in plain words.",
        "كل ساعة منفحص 11 سوق. لما كذا مؤشر ربحان خلال آخر سنة يعطوا نفس الإشارة، بتنزل الفرصة هون مع أسبابها ووقفها وهدفها. وتحتها السوق اليوم بكلام بسيط.",
      ),
      crumb: l("Opportunities & market", "الفرص والسوق"),
    },
    "/academy": {
      title: TITLES.trading["/academy"],
      desc: l(
        "24 short lessons in Arabic and English: pips, lots, leverage, margin, pending orders, candles, indicators and risk, with quizzes and simulators.",
        "24 درس قصير بالعربي والإنكليزي: النقاط واللوت والرافعة والهامش والأوامر المعلقة والشموع والمؤشرات والمخاطرة، مع أسئلة ومحاكاة.",
      ),
      h1: l("Understand the market before you risk money", "افهم السوق، قبل ما تخاطر"),
      lead: l(
        "Clear basics of currencies, margin and orders. 24 short lessons, each with a quick quiz and a hands-on simulator. Free, no account needed.",
        "أساس واضح بالعملات والهامش والأوامر. 24 درس قصير، كل واحد مع سؤال سريع ومحاكاة بتجرّبها بإيدك. ببلاش، وبدون حساب.",
      ),
      crumb: l("Academy", "الأكاديمية"),
    },
    "/regimes": {
      title: TITLES.trading["/regimes"],
      desc: l(
        "Is gold, EUR/USD, oil or Bitcoin trending, ranging or unusually volatile right now? Worked out every hour from real prices, with what worked in each state.",
        "الذهب واليورو والنفط والبيتكوين: باتجاه، عرضي، ولا تقلّب عالي هلق؟ محسوبة كل ساعة من أسعار حقيقية، مع شو نجح بكل حالة.",
      ),
      h1: l("Read the state before the signal", "افهم الحالة قبل الإشارة"),
      lead: l(
        "The same indicator wins in one kind of market and loses in another. Every hour we sort each market into one of five states and only pass on signals that worked in the state we're in.",
        "نفس المؤشر بيربح بنوع سوق وبيخسر بنوع تاني. كل ساعة منصنّف كل سوق بوحدة من خمس حالات، وما منمرّق إلا الإشارات اللي نجحت بالحالة اللي نحن فيها.",
      ),
      crumb: l("Market states", "حالات السوق"),
    },
    "/markets": {
      title: TITLES.trading["/markets"],
      desc: l(
        "Live gold (XAUUSD), forex and crypto charts, a currency heatmap and the economic calendar, updated in real time.",
        "شارتات مباشرة للذهب والعملات والكريبتو، خريطة العملات، والتقويم الاقتصادي، بتتحدّث لحظياً.",
      ),
      h1: l("The markets, live", "الأسواق، مباشرة"),
      lead: l("Charts, currency heatmap and the economic calendar, updated in real time.", "شارتات، خريطة العملات، والتقويم الاقتصادي، بتتحدّث لحظياً."),
      crumb: l("Markets", "الأسواق"),
    },
    "/calendar": {
      title: TITLES.trading["/calendar"],
      desc: l(
        "The US news that moves markets (Fed, CPI, jobs, GDP, ISM) with a countdown, and when New York, London, Tokyo and others open, in Syria, Iraq or Lebanon time.",
        "الأخبار الأمريكية المهمة (الفيدرالي، التضخم، الوظائف، GDP، ISM) مع عد تنازلي، وإيمتى بتفتح نيويورك ولندن وطوكيو وغيرهم، بتوقيت سوريا والعراق ولبنان.",
      ),
      h1: l("Economic calendar and market hours", "التقويم الاقتصادي وساعات الأسواق"),
      lead: l("What news is coming, when, and which market is open now.", "شو الأخبار الجاية، إيمتى، وأي سوق مفتوح هلق."),
      crumb: l("News & hours", "الأخبار والساعات"),
    },
    "/calculator": {
      title: TITLES.trading["/calculator"],
      desc: l(
        "Free lot size calculator for gold, forex, oil, indices and crypto: enter your balance, risk, entry and stop, and see the size, loss, profit and margin.",
        "حاسبة لوت مجانية للذهب والعملات والنفط والمؤشرات والكريبتو: حط رصيدك ومخاطرتك والدخول والوقف، وشوف الحجم والخسارة والربح والهامش.",
      ),
      h1: l("Risk calculator", "حاسبة المخاطرة"),
      lead: l("How big should the trade be, so a loss never takes more than you chose?", "قديش لازم يكون حجم الصفقة، لحتى الخسارة ما تاخد أكتر من اللي اخترته؟"),
      crumb: l("Risk calculator", "حاسبة المخاطرة"),
    },
    "/bots": {
      title: TITLES.trading["/bots"],
      desc: l(
        "Ready-made Expert Advisors for MetaTrader 4 and 5, tested and compiled before release, with past results. Run them on your Orbex account.",
        "Expert Advisors جاهزة لـ MetaTrader 4 و 5، مُختبرة ومُجمّعة قبل النشر، مع نتائجها السابقة. شغّلها على حسابك على Orbex.",
      ),
      h1: l("Ready-made MetaTrader bots", "بوتات MetaTrader جاهزة"),
      lead: l(
        "Expert Advisors for MT4 and MT5, tested and compiled before release. Run them on your Orbex MetaTrader account.",
        "Expert Advisors لـ MT4 و MT5، مُختبرة ومُجمّعة قبل النشر. شغّلها على حساب MetaTrader تبعك على Orbex.",
      ),
      crumb: l("Bot Vault", "البوتات"),
    },
    "/submit": {
      title: TITLES.trading["/submit"],
      desc: l(
        "Suggest a MetaTrader bot and vote for ideas, or sell your own Expert Advisor: we test it, agree on your share and you follow every sale.",
        "اقترح بوت MetaTrader وصوّت عالأفكار، أو بيع الإكسبرت تبعك: منختبره، منتّفق على حصتك، وبتتابع كل بيعة.",
      ),
      h1: l("Have an idea for a bot? Or built one?", "عندك فكرة بوت؟ أو بنيت واحد؟"),
      lead: l(
        "Suggest a bot and others vote for it. Or sell your own here: we test it, agree on your share, and you follow every sale.",
        "اقترح بوت والناس بتصوّت عليه. أو بيع البوت تبعك عنا: منختبره، منتّفق على حصتك، وبتتابع كل بيعة.",
      ),
      crumb: l("Suggest or sell a bot", "اقترح أو بيع بوت"),
    },
    "/terms": {
      title: TITLES.trading["/terms"],
      desc: l("The terms for using the AlgoQuant trading site: risk, accounts, bots, developer submissions, electronic signatures and our responsibility.", "شروط استخدام موقع AlgoQuant للتداول: المخاطر، الحسابات، البوتات، بوتات المطوّرين، التوقيع الإلكتروني، ومسؤوليتنا."),
      h1: l("Terms and conditions", "الشروط والأحكام"),
      lead: l("The agreement between you and AlgoQuant when you use the trading site.", "الاتفاق بينك وبين AlgoQuant عند استخدام موقع التداول."),
      crumb: l("Terms", "الشروط"),
    },
    "/privacy": {
      title: TITLES.trading["/privacy"],
      desc: l("What the AlgoQuant trading site stores about you, why, for how long, who else handles it, and how to have it deleted.", "ماذا يخزّن موقع AlgoQuant للتداول عنك، ولماذا، ولأي مدة، ومن يعالجه غيرنا، وكيف تطلب حذفه."),
      h1: l("Privacy policy", "سياسة الخصوصية"),
      lead: l("You can look around without an account. We don't sell your data and never ask for trading passwords.", "يمكنك تصفح الموقع دون حساب. لا نبيع بياناتك ولا نطلب كلمات مرور التداول أبداً."),
      crumb: l("Privacy", "الخصوصية"),
    },
    "/orbex": {
      title: TITLES.trading["/orbex"],
      desc: l(
        "AlgoQuant is an Orbex partner. Register, verify, fund and trade on MT4 / MT5, with access to our tools and bots.",
        "AlgoQuant شريك لـ Orbex. سجّل، وثّق، موّل وتداول على MT4 / MT5، مع وصول لأدواتنا وبوتاتنا.",
      ),
      h1: l("Open your Orbex account in 4 steps", "افتح حسابك على Orbex بـ 4 خطوات"),
      lead: l(
        "AlgoQuant is an Orbex partner. Open your account through our link and get access to our tools and bots.",
        "AlgoQuant شريك لـ Orbex. افتح حسابك عن طريق رابطنا ووصل لأدواتنا وبوتاتنا.",
      ),
      crumb: l("Orbex account", "حساب Orbex"),
    },
    "/risk": {
      title: TITLES.trading["/risk"],
      desc: l(
        "Straight answers: no bot guarantees profit, your funds stay with Orbex, and CFDs carry a high risk of loss.",
        "أجوبة واضحة: ما في بوت بيضمن ربح، أموالك بتضل عند Orbex، وعقود الفروقات فيها مخاطرة عالية.",
      ),
      h1: l("Trade with your eyes open", "تداول وعيونك مفتّحة"),
      lead: l(
        "CFDs are complex instruments and come with a high risk of losing money rapidly due to leverage.",
        "عقود الفروقات أدوات معقّدة وفيها مخاطرة عالية بخسارة المال بسرعة بسبب الرافعة المالية.",
      ),
      crumb: l("Risk & FAQ", "المخاطر والأسئلة"),
    },
  },
};

for (const i of INDICATORS)
  PAGES.trading[`/indicators/${i.id}`] = {
    title: TITLES.trading[`/indicators/${i.id}`],
    desc: l(
      `Pick gold, a currency, oil, an index or crypto and see the best ${i.name.en} setting on real prices: trades, wins, net after costs and biggest drop.`,
      `اختار الذهب أو عملة أو النفط أو مؤشر أو كريبتو، وشوف أفضل إعداد لـ${i.name.ar} على أسعار حقيقية: الصفقات والربح والصافي وأكبر تراجع.`,
    ),
    h1: i.name,
    lead: i.rule,
    crumb: i.name,
  };

/** The page for a path, or null for an address that doesn't exist. */
export const pageMeta = (site: SeoSite, path: string): PageMeta | null => {
  const p = path.length > 1 ? path.replace(/\/+$/, "") : path;
  return PAGES[site][p] ?? null;
};
