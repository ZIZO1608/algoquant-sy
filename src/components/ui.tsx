import { motion, type HTMLMotionProps } from "framer-motion";
import type { ReactNode } from "react";
import { useConfig } from "../lib/config";
import { useI18n, type L } from "../lib/i18n";
import { Aurora, Parallax, SplitWords } from "./motion";

export function Logo({ size = 36, withText = true }: { size?: number; withText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5" dir="ltr">
      <img src="/brand/algoquant-icon.png" width={size} height={size} alt="" className="drop-shadow-[0_0_12px_rgba(8,155,251,.55)]" />
      {withText && <span className="font-sans text-lg font-extrabold tracking-tight text-white">AlgoQuant</span>}
    </span>
  );
}

/** Official Orbex lockup. Never recolor or rebuild it (Orbex brand book). */
export function OrbexBadge({ className = "h-5", tone = "white" }: { className?: string; tone?: "white" | "black" }) {
  return <img src={`/brand/orbex-powered-${tone}.svg`} alt="Powered by Orbex" className={`w-auto ${className}`} />;
}

export function Reveal({ children, delay = 0, ...rest }: { children: ReactNode; delay?: number } & HTMLMotionProps<"div">) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

export function SectionHead({ kicker, title, lead, center = false }: { kicker: L; title: L; lead?: L; center?: boolean }) {
  const { t } = useI18n();
  return (
    <Reveal className={`mb-10 max-w-3xl ${center ? "mx-auto text-center" : ""}`}>
      <p className="kicker mb-3 flex items-center gap-3 [.text-center_&]:justify-center">
        <span className="h-px w-8 bg-gradient-to-r from-transparent to-aq" />
        {t(kicker)}
      </p>
      <SplitWords as="h2" onView text={t(title)} className="h-section mb-4" />
      {lead && <p className="lead">{t(lead)}</p>}
    </Reveal>
  );
}

/** Price set from the admin panel. Empty → "Ask for a quote". */
export function PriceTag({ k }: { k: string }) {
  const { prices } = useConfig();
  const { lang } = useI18n();
  const p = prices[k];
  const v = p ? (lang === "ar" ? p.value_ar || p.value_en : p.value_en) : "";
  return (
    <span className="mt-auto inline-flex items-baseline gap-1.5 border-t border-ink-line pt-4 text-sm text-mute">
      {v ? (
        <>
          {lang === "ar" ? "يبدأ من" : "From"} <b className="text-base font-extrabold text-white" dir="ltr">{v}</b>
        </>
      ) : lang === "ar" ? (
        "اطلب عرض سعر"
      ) : (
        "Ask for a quote"
      )}
    </span>
  );
}

export function PageHero({ kicker, title, lead, children }: { kicker: L; title: L; lead: L; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <section className="relative overflow-hidden pb-16 pt-36 sm:pt-44">
      <Aurora />
      <div className="grid-bg pointer-events-none absolute inset-0" />
      <Parallax speed={0.35} className="pointer-events-none absolute -end-24 top-24 hidden lg:block">
        <img src="/brand/algoquant-icon.png" alt="" className="orbit-rev h-80 w-80 opacity-[0.07]" />
      </Parallax>
      <div className="wrap relative">
        <motion.p
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          className={`kicker mb-5 flex items-center gap-3 ${kicker.en.includes(".com") ? "normal-case tracking-wide" : ""}`}
        >
          <span className="h-px w-8 bg-gradient-to-r from-transparent to-aq" />
          {t(kicker)}
        </motion.p>
        <SplitWords text={t(title)} className="h-display mb-6 max-w-4xl" delay={0.1} />
        <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45, duration: 0.6 }} className="lead max-w-2xl">
          {t(lead)}
        </motion.p>
        {children && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }} className="mt-8 flex flex-wrap gap-3">
            {children}
          </motion.div>
        )}
      </div>
    </section>
  );
}
