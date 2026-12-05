import { motion } from "framer-motion";
import { ArrowRight, Bot, CandlestickChart, Globe } from "lucide-react";
import { useEffect, useState } from "react";
import { AlgoChat } from "../../components/AlgoChat";
import { ConsentBar } from "../../components/Shell";
import { Logo, OrbexBadge } from "../../components/ui";
import { l, useI18n } from "../../lib/i18n";
import { siteHref, type Site } from "../../lib/site";
import { track } from "../../lib/track";

function Panel({ target, hovered, setHovered }: { target: Exclude<Site, "hub">; hovered: string | null; setHovered: (s: string | null) => void }) {
  const { t } = useI18n();
  const ai = target === "ai";
  const Icon = ai ? Bot : CandlestickChart;
  const grow = hovered === target ? "md:flex-[1.35]" : hovered ? "md:flex-[0.85]" : "md:flex-1";
  const points = ai
    ? [l("AI agents", "وكلاء ذكاء اصطناعي"), l("CRM · ERP · POS", "CRM · ERP · POS"), l("Websites", "مواقع"), l("Automations", "أتمتة")]
    : [l("Live markets", "أسواق مباشرة"), l("Practice mode", "وضع تجريبي"), l("Bot Vault", "Bot Vault"), l("Orbex account", "حساب Orbex")];

  return (
    <motion.a
      href={siteHref(target, "/")}
      onMouseEnter={() => setHovered(target)}
      onMouseLeave={() => setHovered(null)}
      onClick={() => track("hub", "hub_choice", "/", target)}
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: ai ? 0.2 : 0.32, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className={`group relative flex min-h-[300px] flex-col justify-end overflow-hidden rounded-[32px] border border-ink-line p-8 transition-[flex,border-color] duration-500 hover:border-aq/70 sm:p-10 md:min-h-[520px] ${grow}`}
    >
      <div className={`absolute inset-0 transition duration-700 group-hover:scale-105 ${ai ? "bg-[radial-gradient(80%_70%_at_20%_10%,rgba(8,155,251,.35),transparent_60%)]" : "bg-[radial-gradient(80%_70%_at_80%_10%,rgba(76,184,255,.30),transparent_60%)]"}`} />
      <div className="grid-bg absolute inset-0 opacity-70" />
      {!ai && (
        <svg className="absolute inset-x-0 top-10 h-40 w-full opacity-40 transition duration-700 group-hover:opacity-80" viewBox="0 0 400 100" preserveAspectRatio="none">
          <motion.path
            d="M0,80 L40,70 L70,74 L110,50 L140,58 L180,35 L210,44 L250,22 L290,30 L330,12 L370,18 L400,5"
            fill="none"
            stroke="#4cb8ff"
            strokeWidth="2"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 2.2, delay: 0.6, ease: "easeInOut" }}
          />
        </svg>
      )}
      {ai && (
        <div className="absolute end-8 top-8 flex gap-2 opacity-60 transition duration-700 group-hover:opacity-100">
          {[0, 1, 2].map((i) => (
            <motion.span key={i} className="h-3 w-3 rounded-full bg-aq-light" animate={{ y: [0, -8, 0] }} transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.15 }} />
          ))}
        </div>
      )}
      <div className="relative">
        <span className="mb-6 grid h-14 w-14 place-items-center rounded-2xl border border-aq/50 bg-aq/15 text-aq-light">
          <Icon size={26} />
        </span>
        <p className="kicker mb-2" dir="ltr">
          {ai ? "ai.algoquant-sy.com" : "trading.algoquant-sy.com"}
        </p>
        <h2 className="mb-3 text-3xl font-extrabold sm:text-4xl">{ai ? t(l("AI & Business", "الذكاء الاصطناعي والأعمال")) : t(l("Trading & Markets", "التداول والأسواق"))}</h2>
        <div className="mb-7 flex flex-wrap gap-2">
          {points.map((p) => (
            <span key={p.en} className="rounded-full border border-ink-line bg-ink/60 px-3 py-1 text-xs font-semibold text-[#c9d7ea]">
              {t(p)}
            </span>
          ))}
        </div>
        <span className="inline-flex items-center gap-2 font-bold text-aq-light">
          {t(l("Enter", "ادخل"))}
          <ArrowRight size={18} className="transition group-hover:translate-x-1.5 rtl:rotate-180 rtl:group-hover:-translate-x-1.5" />
        </span>
      </div>
    </motion.a>
  );
}

export default function Hub() {
  const { t, lang, setLang } = useI18n();
  const [hovered, setHovered] = useState<string | null>(null);
  useEffect(() => track("hub", "pageview", "/"), []);

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="glow pointer-events-none absolute inset-0" />
      <div className="wrap relative flex min-h-dvh flex-col py-6">
        <header className="flex items-center justify-between">
          <Logo />
          <button onClick={() => setLang(lang === "ar" ? "en" : "ar")} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-ink-line bg-white/5 px-3 text-sm font-semibold hover:border-aq/60">
            <Globe size={16} className="text-aq-light" />
            {lang === "ar" ? "EN" : "عربي"}
          </button>
        </header>

        <div className="my-10 text-center sm:my-14">
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }} className="h-display mx-auto max-w-3xl">
            {t(l("Build smarter.", "ابنِ بذكاء."))} <span className="text-gradient">{t(l("Trade smarter.", "تداول بذكاء."))}</span>
          </motion.h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }} className="lead mx-auto mt-4 max-w-xl">
            {t(l("Choose where you want to go.", "اختار وين بدك تروح."))}
          </motion.p>
        </div>

        <div className="flex flex-1 flex-col gap-4 md:flex-row">
          <Panel target="ai" hovered={hovered} setHovered={setHovered} />
          <Panel target="trading" hovered={hovered} setHovered={setHovered} />
        </div>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-4 text-xs text-mute">
          <span>© {new Date().getFullYear()} AlgoQuant</span>
          <OrbexBadge className="h-5 opacity-80" />
        </footer>
      </div>
      <ConsentBar site="hub" />
      <AlgoChat site="hub" />
    </div>
  );
}
