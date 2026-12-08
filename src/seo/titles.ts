import { l, type L } from "../lib/i18n";

/** Browser tab titles. Kept apart from pages.ts so the app ships only these, not the descriptions. */
export const TITLES: Record<"ai" | "trading", Record<string, L>> = {
  ai: {
    "/": l("AlgoQuant · AI agents, business systems & websites", "AlgoQuant · وكلاء ذكاء اصطناعي وأنظمة أعمال ومواقع"),
    "/agents": l("AI agents for restaurants, hotels, clinics & shops · AlgoQuant", "وكلاء ذكاء اصطناعي للمطاعم والفنادق والعيادات والمحلات · AlgoQuant"),
    "/systems": l("CRM, ERP & POS systems · AlgoQuant Core", "أنظمة CRM و ERP و POS · AlgoQuant Core"),
    "/websites": l("Websites, online stores & QR menus · AlgoQuant Launch", "مواقع ومتاجر إلكترونية ومنيو QR · AlgoQuant Launch"),
    "/automations": l("Instagram, WhatsApp & Facebook automations · AlgoQuant", "أتمتة إنستغرام وواتساب وفيسبوك · AlgoQuant"),
    "/contact": l("Get a quote · AlgoQuant", "اطلب عرض سعر · AlgoQuant"),
  },
  trading: {
    "/": l("AlgoQuant Trading · Live markets, practice & MetaTrader bots", "AlgoQuant للتداول · أسواق مباشرة وتمرين وبوتات MetaTrader"),
    "/markets": l("Live markets: gold, forex & crypto charts · AlgoQuant", "الأسواق مباشرة: الذهب والعملات والكريبتو · AlgoQuant"),
    "/practice": l("Practice trading for free with live prices · AlgoQuant", "جرّب التداول ببلاش بأسعار مباشرة · AlgoQuant"),
    "/bots": l("Bot Vault: MetaTrader bots for MT4 & MT5 · AlgoQuant", "Bot Vault: بوتات MetaTrader لـ MT4 و MT5 · AlgoQuant"),
    "/orbex": l("Open an Orbex trading account in 4 steps · AlgoQuant", "افتح حساب تداول على Orbex بـ 4 خطوات · AlgoQuant"),
    "/risk": l("Trading risks & FAQ · AlgoQuant", "مخاطر التداول والأسئلة الشائعة · AlgoQuant"),
  },
};

export const pageTitle = (site: "ai" | "trading", path: string): L => {
  const p = path.length > 1 ? path.replace(/\/+$/, "") : path;
  return TITLES[site][p] ?? TITLES[site]["/"];
};
