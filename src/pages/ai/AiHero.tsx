import { ArrowRight } from "lucide-react";
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { l, useI18n } from "../../lib/i18n";
import { AgentDemo } from "./AgentDemo";
import { Words } from "../../components/ui";

/** Home hero: what we do on one side, a live agent to talk to on the other. */
export function AiHero() {
  const { t } = useI18n();
  return (
    <section data-hero className="wrap grid grid-cols-[minmax(0,1fr)] items-center gap-12 pt-28 sm:pt-32 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-16">
      <div>
        <p className="kicker rise mb-4">{t(l("AI agents · Systems · Websites", "وكلاء ذكاء اصطناعي · أنظمة · مواقع"))}</p>
        <h1 className="h-display mb-5 max-w-xl">
          <Words text={t(l("AI that answers your customers in their dialect.", "ذكاء اصطناعي بيرد على زباينك بلهجتهم."))} load delay={80} />
        </h1>
        <p className="lead rise mb-8 max-w-xl" style={{ "--i": 2 } as CSSProperties}>
          {t(
            l(
              "Agents that talk to your customers 24/7, systems that run your operations, and websites that sell. In Arabic and English.",
              "وكلاء بيحكوا مع زباينك 24/7، أنظمة بتدير شغلك، ومواقع بتبيع. بالعربي والإنكليزي.",
            ),
          )}
        </p>
        <div className="rise flex flex-wrap gap-3" style={{ "--i": 3 } as CSSProperties}>
          <Link to="/agents" className="btn-primary">
            {t(l("Explore AI agents", "شوف الوكلاء"))} <ArrowRight size={16} className="nudge rtl:rotate-180" />
          </Link>
          <Link to="/contact" className="btn-ghost">
            {t(l("Talk to us", "احكي معنا"))}
          </Link>
        </div>
        <p className="rise mt-8 text-sm text-mute" style={{ "--i": 4 } as CSSProperties}>{t(l("Arabic & English · WhatsApp, Instagram, web · From Aleppo", "عربي وإنكليزي · واتساب، إنستغرام، ويب · من حلب"))}</p>
      </div>
      <div className="rise" data-tour="ai-demo" style={{ "--i": 3 } as CSSProperties}>
        <AgentDemo />
      </div>
    </section>
  );
}
