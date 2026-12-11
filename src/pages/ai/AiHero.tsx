import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { l, useI18n } from "../../lib/i18n";
import { AgentDemo } from "./AgentDemo";

/** Home hero: what we do on one side, a live agent to talk to on the other. */
export function AiHero() {
  const { t } = useI18n();
  return (
    <section className="wrap grid items-center gap-12 pt-28 sm:pt-32 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
      <div>
        <p className="kicker mb-4">{t(l("AI agents · Systems · Websites", "وكلاء ذكاء اصطناعي · أنظمة · مواقع"))}</p>
        <h1 className="h-display mb-5 max-w-xl">{t(l("AI that answers your customers in their dialect.", "ذكاء اصطناعي بيرد على زباينك بلهجتهم."))}</h1>
        <p className="lead mb-8 max-w-xl">
          {t(
            l(
              "Agents that talk to your customers 24/7, systems that run your operations, and websites that sell. In Arabic and English.",
              "وكلاء بيحكوا مع زباينك 24/7، أنظمة بتدير شغلك، ومواقع بتبيع. بالعربي والإنكليزي.",
            ),
          )}
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to="/agents" className="btn-primary">
            {t(l("Explore AI agents", "شوف الوكلاء"))} <ArrowRight size={16} className="rtl:rotate-180" />
          </Link>
          <Link to="/contact" className="btn-ghost">
            {t(l("Talk to us", "احكي معنا"))}
          </Link>
        </div>
        <p className="mt-8 text-sm text-mute">{t(l("Arabic & English · WhatsApp, Instagram, web · From Aleppo", "عربي وإنكليزي · واتساب، إنستغرام، ويب · من حلب"))}</p>
      </div>
      <AgentDemo />
    </section>
  );
}
