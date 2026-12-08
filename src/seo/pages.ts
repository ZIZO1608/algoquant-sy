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
        "AI agents that answer your customers in Arabic and English on WhatsApp, Instagram and your website, plus CRM, ERP and POS systems and fast websites.",
        "وكلاء ذكاء اصطناعي بيردّوا على زباينك بالعربي والإنكليزي على واتساب وإنستغرام وموقعك، مع أنظمة CRM و ERP و POS ومواقع سريعة.",
      ),
      h1: l("AI that answers your customers in their dialect", "ذكاء اصطناعي بيرد على زباينك بلهجتهم"),
      lead: l(
        "AlgoQuant builds AI agents, business systems, websites and automations for restaurants, hotels, clinics, shops and service businesses.",
        "AlgoQuant بتبني وكلاء ذكاء اصطناعي وأنظمة أعمال ومواقع وأتمتة للمطاعم والفنادق والعيادات والمحلات وشركات الخدمات.",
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
        "مواقع سريعة بالعربي والإنكليزي: صفحات هبوط، مواقع شركات، متاجر إلكترونية مع دفع، ومنيو QR للمطاعم.",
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
        "احكيلنا عن شغلك وخود سعر لوكيل ذكاء اصطناعي أو CRM أو ERP أو POS أو موقع أو أتمتة. أو راسلنا على واتساب.",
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
        "Follow live gold, forex and crypto prices, practice with virtual money, pick MetaTrader bots for MT4 and MT5, and open your Orbex account.",
        "تابع أسعار الذهب والعملات والكريبتو مباشرة، تمرّن بأموال افتراضية، اختار بوتات MetaTrader لـ MT4 و MT5، وافتح حسابك على Orbex.",
      ),
      h1: l("Practice on live prices. Trade when you're ready.", "تمرّن على أسعار حقيقية. وتداول لما تكون جاهز."),
      lead: l(
        "Markets move fast. The traders who last watch first, practice with virtual money, and never risk what they can't afford to lose.",
        "الأسواق بتتحرّك بسرعة. المتداول اللي بيكمّل بيراقب أول، بيتمرّن بمصاري وهمية، وما بيخاطر بشي ما بيقدر يخسره.",
      ),
      crumb: l("Home", "الرئيسية"),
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
    "/practice": {
      title: TITLES.trading["/practice"],
      desc: l(
        "Free practice trades on gold, Bitcoin and Ethereum with live prices and virtual money. Learn how trading works before you risk real money.",
        "صفقات تجريبية مجانية على الذهب والبيتكوين والإيثيريوم بأسعار مباشرة وأموال افتراضية. تعلّم كيف بيشتغل التداول قبل ما تخاطر بمصاري حقيقية.",
      ),
      h1: l("Practice with live prices, for free", "جرّب بأسعار مباشرة، ببلاش"),
      lead: l(
        "You get free practice trades with virtual money. When you're ready, open your real Orbex account.",
        "عندك صفقات تجريبية مجانية بأموال افتراضية. لما تكون جاهز، افتح حسابك الحقيقي على Orbex.",
      ),
      crumb: l("Practice", "جرّب"),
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
        "Straight answers: practice mode uses virtual money, no bot guarantees profit, your funds stay with Orbex, and CFDs carry a high risk of loss.",
        "أجوبة واضحة: الوضع التجريبي بأموال افتراضية، ما في بوت بيضمن ربح، أموالك بتضل عند Orbex، وعقود الفروقات فيها مخاطرة عالية.",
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

/** The page for a path, or null for an address that doesn't exist. */
export const pageMeta = (site: SeoSite, path: string): PageMeta | null => {
  const p = path.length > 1 ? path.replace(/\/+$/, "") : path;
  return PAGES[site][p] ?? null;
};
