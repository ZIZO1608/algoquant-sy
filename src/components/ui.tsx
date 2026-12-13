import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { useConfig } from "../lib/config";
import { useI18n, type L } from "../lib/i18n";

export function Logo({ size = 36, withText = true }: { size?: number; withText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5" dir="ltr">
      <img src="/brand/algoquant-icon-192.png" width={size} height={size} alt="" />
      {withText && <span className="text-lg font-semibold text-white">AlgoQuant</span>}
    </span>
  );
}

/** Official Orbex lockup. Never recolor or rebuild it (Orbex brand book). */
export function OrbexBadge({ className = "h-5", tone = "white" }: { className?: string; tone?: "white" | "black" }) {
  return <img src={`/brand/orbex-powered-${tone}.svg`} alt="Powered by Orbex" className={`w-auto ${className}`} />;
}

/** A plain block (it used to fade in on scroll; `delay` is accepted and ignored). */
export function Reveal({ children, delay: _delay, ...rest }: { children: ReactNode; delay?: number } & ComponentProps<"div">) {
  return <div {...rest}>{children}</div>;
}

export function SectionHead({ kicker, title, lead, center = false }: { kicker?: L; title: L; lead?: L; center?: boolean }) {
  const { t } = useI18n();
  return (
    <div className={`mb-8 max-w-3xl ${center ? "mx-auto text-center" : ""}`}>
      {kicker && <p className="kicker mb-2">{t(kicker)}</p>}
      <h2 className="h-section">{t(title)}</h2>
      {lead && <p className="lead mt-3">{t(lead)}</p>}
    </div>
  );
}

/** Price set from the admin panel. Empty → "Ask for a quote". */
export function PriceTag({ k }: { k: string }) {
  const { prices } = useConfig();
  const { lang } = useI18n();
  const p = prices?.[k];
  const v = p ? (lang === "ar" ? p.value_ar || p.value_en : p.value_en) : "";
  return (
    <span className="mt-auto inline-flex items-baseline gap-1.5 border-t border-ink-line pt-4 text-sm text-mute">
      {v ? (
        <>
          {lang === "ar" ? "يبدأ من" : "From"} <b className="num text-base font-medium text-white" dir="ltr">{v}</b>
        </>
      ) : lang === "ar" ? (
        "اطلب عرض سعر"
      ) : (
        "Ask for a quote"
      )}
    </span>
  );
}

/** Top of an inner page: optional label, title and one paragraph. */
export function PageHero({ kicker, title, lead, children }: { kicker?: L; title: L; lead: L; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <section data-hero className="wrap pb-12 pt-32">
      {kicker && <p className="kicker rise mb-3">{t(kicker)}</p>}
      <h1 className="h-display rise mb-5 max-w-4xl" style={{ "--i": 1 } as CSSProperties}>{t(title).replace(/\*/g, "")}</h1>
      <p className="lead rise" style={{ "--i": 2 } as CSSProperties}>{t(lead)}</p>
      {children && <div className="rise mt-8 flex flex-wrap gap-3" style={{ "--i": 3 } as CSSProperties}>{children}</div>}
    </section>
  );
}
