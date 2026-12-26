import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { useConfig } from "../lib/config";
import { useI18n, type L } from "../lib/i18n";
import type { Site } from "../lib/site";
import { orbexLink } from "../lib/track";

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

/** The Orbex lockup as a referral link: pressing the logo opens an Orbex account, like every Orbex button. */
export function OrbexLogoLink({ site, from, className = "h-5", tone = "white" }: { site: Site; from: string; className?: string; tone?: "white" | "black" }) {
  return (
    <a
      {...orbexLink(site, from)}
      className="inline-flex min-h-[44px] items-center rounded-md opacity-85 transition-opacity duration-150 hover:opacity-100 focus-visible:opacity-100"
      aria-label="Powered by Orbex — open an Orbex account"
      title="Open an Orbex account"
    >
      <OrbexBadge className={className} tone={tone} />
    </a>
  );
}

/**
 * Splits a heading into words that come up one after another. Whole words only, so Arabic letters stay joined.
 * `load`: plays on page load (heroes). Otherwise it waits for the scroll reveal (src/lib/reveal.ts) to add .rv-in.
 */
export function Words({ text, load = false, shine = false, delay = 0 }: { text: string; load?: boolean; /** a light passes over the words once they are in */ shine?: boolean; delay?: number }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <span className={`words ${load ? "words-load" : ""} ${shine ? "words-shine" : ""}`} style={{ "--wd": `${delay}ms` } as CSSProperties}>
      {words.map((w, i) => (
        <span key={i} className="w" style={{ "--wi": i } as CSSProperties}>
          {w}
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </span>
  );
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
      <h2 className="h-section" data-words>
        <Words text={t(title)} />
      </h2>
      {lead && <p className="lead mt-3">{t(lead)}</p>}
    </div>
  );
}

/** Price set from the admin panel. Empty → "Ask for a quote". Arabic prices ("150$ / شهرياً") read right to left. */
export function PriceTag({ k }: { k: string }) {
  const { prices } = useConfig();
  const { lang } = useI18n();
  const p = prices?.[k];
  const v = p ? (lang === "ar" ? p.value_ar || p.value_en : p.value_en) : "";
  return (
    <span className="mt-auto inline-flex items-baseline gap-1.5 border-t border-ink-line pt-4 text-sm text-mute">
      {v ? (
        <>
          {lang === "ar" ? "يبدأ من" : "From"} <b className={`${/[\u0600-\u06ff]/.test(v) ? "tabular-nums" : "num"} text-base font-medium text-white`} dir="auto">{v}</b>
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
      <h1 className="h-display mb-5 max-w-4xl">
        <Words text={t(title).replace(/\*/g, "")} load shine delay={80} />
      </h1>
      <p className="lead rise" style={{ "--i": 2 } as CSSProperties}>{t(lead)}</p>
      {children && <div className="rise mt-8 flex flex-wrap gap-3" style={{ "--i": 3 } as CSSProperties}>{children}</div>}
    </section>
  );
}
