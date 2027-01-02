import { INDICATORS } from "../content/indicators";
import { l, type L } from "./i18n";
import type { Site } from "./site";

/** The short name typed on the curtain while a page opens. A page that isn't here shows "AlgoQuant". */
const NAMES: Record<string, Record<string, L>> = {
  ai: {
    "/": l("Home", "الرئيسية"),
    "/agents": l("AI Agents", "وكلاء الذكاء الاصطناعي"),
    "/systems": l("Core Systems", "أنظمة الأعمال"),
    "/websites": l("Websites", "المواقع"),
    "/automations": l("Automations", "الأتمتة"),
    "/contact": l("Get a quote", "اطلب عرض سعر"),
  },
  trading: {
    "/": l("Home", "الرئيسية"),
    "/opportunities": l("Opportunities", "الفرص والسوق"),
    "/markets": l("Live Markets", "الأسواق المباشرة"),
    "/calendar": l("News & Hours", "الأخبار والساعات"),
    "/calculator": l("Risk Calculator", "حاسبة المخاطرة"),
    "/indicators": l("Indicator Lab", "مختبر المؤشرات"),
    "/regimes": l("Market States", "حالات السوق"),
    "/research": l("Tested Models", "النماذج المدروسة"),
    "/bots": l("Bot Vault", "كل البوتات"),
    "/submit": l("Your Bot", "البوت تبعك"),
    "/connect": l("MetaTrader 5", "MetaTrader 5"),
    "/academy": l("Academy", "الأكاديمية"),
    "/orbex": l("Orbex Account", "حساب Orbex"),
    "/risk": l("Risk & FAQ", "المخاطر والأسئلة"),
    "/account": l("My Account", "حسابي"),
    "/my": l("My Desk", "مساحتي"),
    "/terms": l("Terms", "الشروط"),
    "/privacy": l("Privacy", "الخصوصية"),
  },
};
for (const i of INDICATORS) NAMES.trading[`/indicators/${i.id}`] = i.name;
const FALLBACK = l("AlgoQuant", "AlgoQuant");

export const pageName = (site: Site, path: string): L => NAMES[site]?.[path.length > 1 ? path.replace(/\/+$/, "") : path] ?? FALLBACK;
