import { motion, type MotionValue } from "framer-motion";
import type { Ref, RefCallback } from "react";
import { Link } from "react-router-dom";
import { useLoopX } from "../../components/motion";
import { agents, core, launch, type Item } from "../../content/ai";
import { useI18n } from "../../lib/i18n";

const WORDS = ["AI AGENTS", "CRM", "ERP", "POS", "WEBSITES", "AUTOMATIONS"];
const EDGE_FADE = "linear-gradient(to right, transparent, #000 10%, #000 90%, transparent)";
const BEAM = "radial-gradient(ellipse max(16%, 130px) 140% at 50% 50%, #000 35%, transparent 100%)";

function Words({ lit }: { lit: boolean }) {
  return (
    <>
      {WORDS.map((w) => (
        <span key={w} className="flex shrink-0 items-center gap-10 pe-10">
          <span
            className={`whitespace-nowrap text-5xl font-extrabold tracking-tight sm:text-7xl lg:text-8xl ${
              lit ? "text-white [text-shadow:0_0_28px_rgba(8,155,251,.85),0_0_60px_rgba(8,155,251,.45)]" : "text-aq-light/[0.12]"
            }`}
          >
            {w}
          </span>
          <svg viewBox="0 0 24 24" className={`h-8 w-8 shrink-0 sm:h-11 sm:w-11 ${lit ? "fill-cyan-200 drop-shadow-[0_0_12px_#4cb8ff]" : "fill-aq/25"}`} aria-hidden>
            <path d="M12 0c.7 6.6 5.4 11.3 12 12-6.6.7-11.3 5.4-12 12-.7-6.6-5.4-11.3-12-12C6.6 11.3 11.3 6.6 12 0z" />
          </svg>
        </span>
      ))}
    </>
  );
}

function Track({ bind, skewX, copyRef, lit }: { bind: RefCallback<HTMLElement>; skewX: MotionValue<number> | number; copyRef?: Ref<HTMLDivElement>; lit: boolean }) {
  return (
    <motion.div style={{ skewX }}>
      <div ref={bind} className="flex w-max will-change-transform">
        <div ref={copyRef} className="flex shrink-0">
          <Words lit={lit} />
        </div>
        <div className="flex shrink-0" aria-hidden>
          <Words lit={lit} />
        </div>
      </div>
    </motion.div>
  );
}

/** Big service words drifting past a light beam: dim everywhere, lit where they cross the center. */
function BeamRow() {
  const { bind, skewX, copyRef, slow } = useLoopX(70);
  return (
    <div className="relative py-4" onPointerEnter={() => slow(true)} onPointerLeave={() => slow(false)} dir="ltr" style={{ maskImage: EDGE_FADE, WebkitMaskImage: EDGE_FADE }}>
      <span className="sr-only">{WORDS.join(", ")}</span>
      <div aria-hidden className="overflow-hidden py-2">
        <Track bind={bind} skewX={skewX} copyRef={copyRef} lit={false} />
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden py-6" style={{ maskImage: BEAM, WebkitMaskImage: BEAM }}>
        <Track bind={bind} skewX={skewX} lit />
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 w-[34%] -translate-x-1/2 bg-[radial-gradient(ellipse_at_center,rgba(8,155,251,.16),transparent_70%)]" />
    </div>
  );
}

function Chip({ item }: { item: Item }) {
  const { t } = useI18n();
  const Icon = item.icon;
  const to = agents.includes(item) ? "/agents" : core.includes(item) ? "/systems" : "/websites";
  return (
    <Link
      to={to}
      className="group me-3 inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full border border-ink-line bg-ink-2/70 py-2 pe-5 ps-2 text-sm font-bold text-[#c9d7ea] transition duration-300 hover:border-aq/70 hover:bg-aq/10 hover:text-white hover:shadow-[0_0_24px_-6px_rgba(8,155,251,.8)]"
    >
      <span className="grid h-8 w-8 place-items-center rounded-full bg-aq/15 text-aq-light transition duration-300 group-hover:rotate-[-12deg] group-hover:bg-aq group-hover:text-white">
        <Icon size={16} />
      </span>
      {t(item.name)}
    </Link>
  );
}

/** Agents and products as clickable chips, drifting the other way. */
function ChipRow() {
  const { bind, copyRef, slow } = useLoopX(-38);
  const items = [...agents, ...core, ...launch];
  return (
    <div className="overflow-hidden py-1" onPointerEnter={() => slow(true)} onPointerLeave={() => slow(false)} dir="ltr" style={{ maskImage: EDGE_FADE, WebkitMaskImage: EDGE_FADE }}>
      <div ref={bind} className="flex w-max will-change-transform">
        <div ref={copyRef} className="flex shrink-0">
          {items.map((it) => (
            <Chip key={it.key} item={it} />
          ))}
        </div>
        <div className="flex shrink-0" aria-hidden inert>
          {items.map((it) => (
            <Chip key={it.key} item={it} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function ServicesMarquee() {
  return (
    <section className="relative overflow-hidden border-y border-ink-line bg-ink-2/30 py-8">
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-50" />
      <BeamRow />
      <div className="mt-4">
        <ChipRow />
      </div>
    </section>
  );
}
