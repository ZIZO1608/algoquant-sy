import type { ReactNode } from "react";
import type { IndicatorId } from "../content/indicators";

// Every indicator has its own drawing: what it does to a price, in one small picture. Two tones, `currentColor` for the
// main line, so the tile's colour carries it.

const soft = { stroke: "currentColor", opacity: 0.38 } as const;
const line = { stroke: "currentColor", strokeWidth: 2.4 } as const;

const ART: Record<IndicatorId, { c: string; art: ReactNode }> = {
  // a restless price and the calm average through it
  sma: {
    c: "from-sky-400/30 text-sky-300",
    art: (
      <>
        <path {...soft} strokeWidth="1.5" d="M4 29l4-9 4 7 4-13 5 9 4-12 5 8 4-11 4 5" />
        <path {...line} d="M4 28c9-1 13-8 19-10s9-3 14-7" />
      </>
    ),
  },
  // the same average, bent towards the newest candle
  ema: {
    c: "from-cyan-400/30 text-cyan-300",
    art: (
      <>
        <g {...soft} strokeWidth="1.5"><path d="M9 21v12M17 18v12M25 13v13M33 7v13" /></g>
        <g fill="currentColor" opacity=".38"><rect x="7" y="24" width="4" height="6" rx="1" /><rect x="15" y="21" width="4" height="6" rx="1" /><rect x="23" y="16" width="4" height="7" rx="1" /><rect x="31" y="10" width="4" height="7" rx="1" /></g>
        <path {...line} d="M4 33c12 0 19-6 24-13 2-4 4-7 8-11" />
        <circle cx="35.5" cy="9.5" r="2.6" fill="currentColor" />
      </>
    ),
  },
  // two averages and the moment they cross
  cross: {
    c: "from-violet-400/30 text-violet-300",
    art: (
      <>
        <path {...soft} strokeWidth="2.2" d="M4 13c10 0 20 8 32 14" />
        <path {...line} d="M4 30c11 0 20-10 32-21" />
        <circle cx="21" cy="20" r="6.5" stroke="currentColor" strokeWidth="1.3" opacity=".6" />
        <circle cx="21" cy="20" r="2.6" fill="currentColor" />
      </>
    ),
  },
  // the histogram under and over its zero line
  macd: {
    c: "from-emerald-400/30 text-emerald-300",
    art: (
      <>
        <path {...soft} strokeWidth="1.2" d="M3 22h34" />
        <g fill="currentColor" opacity=".45"><rect x="5" y="22" width="3.4" height="6" rx="1" /><rect x="10.3" y="22" width="3.4" height="9" rx="1" /><rect x="15.6" y="22" width="3.4" height="4" rx="1" /><rect x="20.9" y="17" width="3.4" height="5" rx="1" /><rect x="26.2" y="12" width="3.4" height="10" rx="1" /><rect x="31.5" y="15" width="3.4" height="7" rx="1" /></g>
        <path {...line} d="M4 27c6 8 11 5 16-3S29 6 36 10" />
      </>
    ),
  },
  // a speedometer: too cold, normal, too hot
  rsi: {
    c: "from-amber-400/30 text-amber-300",
    art: (
      <>
        <path d="M6 28a14 14 0 0 1 4-10" stroke="#34d399" strokeWidth="3.4" />
        <path {...soft} strokeWidth="3.4" d="M13 15.9a14 14 0 0 1 14 0" />
        <path d="M30 18a14 14 0 0 1 4 10" stroke="#fb7185" strokeWidth="3.4" />
        <path {...line} d="M20 28l6.5-8.5" />
        <circle cx="20" cy="28" r="3" fill="currentColor" />
      </>
    ),
  },
  // a river that widens and narrows, with the price inside it
  bb: {
    c: "from-fuchsia-400/30 text-fuchsia-300",
    art: (
      <>
        <path fill="currentColor" opacity=".16" d="M4 14c7 4 10 4 16-3s11-6 16-4v26c-5 2-10 3-16-4S11 22 4 26z" />
        <path {...soft} strokeWidth="1.8" d="M4 14c7 4 10 4 16-3s11-6 16-4M4 26c7-4 10-4 16 3s11 6 16 4" />
        <path {...line} strokeWidth="2.1" d="M4 20l5 1 4-2 5 5 5-10 5 9 4-10 4 5" />
      </>
    ),
  },
  // two waves bouncing between a floor and a ceiling
  stoch: {
    c: "from-rose-400/30 text-rose-300",
    art: (
      <>
        <path {...soft} strokeWidth="1.3" strokeDasharray="2.5 2.5" d="M3 10h34M3 30h34" />
        <path {...soft} strokeWidth="2" d="M4 25c5-16 9-16 13-3s9 13 12 0 4-11 7-11" />
        <path {...line} d="M4 29C8 9 12 7 16 20s7 14 10 0 5-13 10-13" />
      </>
    ),
  },
  // the golden spiral on its levels
  fib: {
    c: "from-yellow-300/30 text-yellow-200",
    art: (
      <>
        <path {...soft} strokeWidth="1.2" d="M4 7h32M4 17h32M4 23h32M4 33h32" />
        <path {...line} d="M5 33C5 17 14 7 24 7c7 0 12 5 12 11 0 5-4 8-8 8s-6-3-6-6 2-4 4-4 3 1 3 2.5" />
      </>
    ),
  },
};

export function IndicatorIcon({ id, size = 44, className = "" }: { id: IndicatorId; size?: number; className?: string }) {
  return <IconTile {...ART[id]} size={size} className={className} />;
}

/** The tile every drawing sits on, for indicators and markets alike. */
export function IconTile({ c, art, size, className = "" }: { c: string; art: ReactNode; size: number; className?: string }) {
  return (
    <span aria-hidden style={{ width: size, height: size }} className={`grid shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br to-ink-3 ${c} ${className}`}>
      <svg viewBox="0 0 40 40" width={size * 0.78} height={size * 0.78} fill="none" strokeLinecap="round" strokeLinejoin="round">{art}</svg>
    </span>
  );
}
