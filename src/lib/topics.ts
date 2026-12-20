import { l, type L } from "./i18n";

/** What visitors can follow on each site. Keep the ids in step with TOPICS in server/autopush.mjs. */
export type TopicSite = "ai" | "trading";
export type Topic = { id: string; label: L; hint: L; admin: string };

export const TOPICS: Record<TopicSite, Topic[]> = {
  trading: [
    { id: "opportunities", label: l("Opportunities", "الفرص"), hint: l("New buy or sell setups, 3 a day at most", "فرص شراء أو بيع جديدة، 3 باليوم بالكتير"), admin: "Opportunities" },
    { id: "bots", label: l("New bots", "بوتات جديدة"), hint: l("When a bot lands in the Bot Vault", "لما ينزل بوت جديد بالـ Bot Vault"), admin: "New bots" },
    { id: "results", label: l("Bot results", "نتائج البوتات"), hint: l("Monthly results of our bots", "النتائج الشهرية لبوتاتنا"), admin: "Bot results" },
    { id: "market", label: l("Market moves", "حركة السوق"), hint: l("Sharp moves in gold, BTC and ETH", "حركات قوية بالذهب والبيتكوين والإيثيريوم"), admin: "Market moves" },
  ],
  ai: [
    { id: "services", label: l("New services", "خدمات جديدة"), hint: l("New AI agents and systems", "وكلاء وأنظمة ذكاء اصطناعي جديدة"), admin: "New services" },
    { id: "prices", label: l("Prices & offers", "أسعار وعروض"), hint: l("Price changes and special offers", "تغيير الأسعار والعروض الخاصة"), admin: "Prices & offers" },
  ],
};

export const topicLabel = (id: string) => Object.values(TOPICS).flat().find((t) => t.id === id)?.admin ?? "";
