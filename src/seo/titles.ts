import { INDICATORS } from "../content/indicators";
import { l, type L } from "../lib/i18n";

/** Browser tab titles. Kept apart from pages.ts so the app ships only these, not the descriptions. */
export const TITLES: Record<"ai" | "trading", Record<string, L>> = {
  ai: {
    "/": l("AlgoQuant · AI agents, business systems & websites", "AlgoQuant · وكلاء ذكاء اصطناعي وأنظمة أعمال ومواقع"),
    "/agents": l("AI agents & WhatsApp chatbots for business · AlgoQuant", "وكلاء ذكاء اصطناعي وشات بوت واتساب للشركات · AlgoQuant"),
    "/systems": l("CRM, ERP & POS systems · AlgoQuant Core", "أنظمة CRM و ERP و POS · AlgoQuant Core"),
    "/websites": l("Websites, online stores & QR menus · AlgoQuant Launch", "مواقع ومتاجر إلكترونية ومنيو QR · AlgoQuant Launch"),
    "/automations": l("Instagram, WhatsApp & Facebook automations · AlgoQuant", "أتمتة إنستغرام وواتساب وفيسبوك · AlgoQuant"),
    "/contact": l("Get a quote · AlgoQuant", "اطلب عرض سعر · AlgoQuant"),
  },
  trading: {
    "/": l("AlgoQuant Trading · Live markets & MetaTrader bots", "AlgoQuant للتداول · أسواق مباشرة وبوتات MetaTrader"),
    "/indicators": l("Best indicator settings tested: MA, MACD, RSI · AlgoQuant", "أفضل إعدادات المؤشرات مدروسة: الموفينج، الماكدي، RSI · AlgoQuant"),
    "/opportunities": l("Trading opportunities & market view today · AlgoQuant", "فرص التداول وفهم السوق اليوم · AlgoQuant"),
    "/submit": l("Suggest a bot or sell your own · AlgoQuant", "اقترح بوت أو بيع البوت تبعك · AlgoQuant"),
    "/terms": l("Terms and conditions · AlgoQuant", "الشروط والأحكام · AlgoQuant"),
    "/privacy": l("Privacy policy · AlgoQuant", "سياسة الخصوصية · AlgoQuant"),
    "/calendar": l("US economic calendar & market hours, Syria time · AlgoQuant", "التقويم الاقتصادي وساعات الأسواق بتوقيت سوريا · AlgoQuant"),
    "/calculator": l("Lot size & risk calculator: gold, forex, oil · AlgoQuant", "حاسبة اللوت والمخاطرة: ذهب وعملات ونفط · AlgoQuant"),
    "/markets": l("Live markets: gold, forex & crypto charts · AlgoQuant", "الأسواق مباشرة: الذهب والعملات والكريبتو · AlgoQuant"),
    "/bots": l("Bot Vault: MetaTrader bots for MT4 & MT5 · AlgoQuant", "Bot Vault: بوتات MetaTrader لـ MT4 و MT5 · AlgoQuant"),
    "/orbex": l("Open an Orbex trading account in 4 steps · AlgoQuant", "افتح حساب تداول على Orbex بـ 4 خطوات · AlgoQuant"),
    "/risk": l("Trading risks & FAQ · AlgoQuant", "مخاطر التداول والأسئلة الشائعة · AlgoQuant"),
    "/academy": l("Free trading course: forex, margin & orders · AlgoQuant Academy", "دورة تداول مجانية: الفوركس والهامش والأوامر · أكاديمية AlgoQuant"),
    "/regimes": l("Market states today: trend, range or volatility · AlgoQuant", "حالات السوق اليوم: اتجاه، نطاق أو تقلّب · AlgoQuant"),
  },
};

// every indicator of the lab has its own page
for (const i of INDICATORS) TITLES.trading[`/indicators/${i.id}`] = l(`${i.name.en}: best settings tested · AlgoQuant`, `${i.name.ar}: أفضل إعداد مدروس · AlgoQuant`);

/** Pages that belong to one visitor, or aren't launched yet. They work, but stay out of search engines, the sitemap and the page list. */
const PRIVATE: Record<string, L> = {
  "/account": l("My account · AlgoQuant", "حسابي · AlgoQuant"),
  "/account/reset": l("New password · AlgoQuant", "كلمة مرور جديدة · AlgoQuant"),
  "/my": l("My desk · AlgoQuant", "مساحتي · AlgoQuant"),
  "/connect": l("Connect MetaTrader 5 · AlgoQuant", "اربط MetaTrader 5 · AlgoQuant"),
  "/research": l("Tested models · AlgoQuant", "النماذج المدروسة · AlgoQuant"),
  "/submit/t": l("My bot · AlgoQuant", "البوت تبعي · AlgoQuant"),
};
export const privateTitle = (path: string): L | null => PRIVATE[path.startsWith("/submit/t/") ? "/submit/t" : path.length > 1 ? path.replace(/\/+$/, "") : path] ?? null;

export const pageTitle = (site: "ai" | "trading", path: string): L => {
  const p = path.length > 1 ? path.replace(/\/+$/, "") : path;
  return TITLES[site][p] ?? (site === "trading" ? privateTitle(p) : null) ?? TITLES[site]["/"];
};
