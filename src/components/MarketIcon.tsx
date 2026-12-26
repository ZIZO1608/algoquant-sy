import type { ReactNode } from "react";
import { IconTile } from "./IndicatorIcon";

// Every market has its own drawing, in the same style as the indicators. Our own art: no exchange or index logos.

const soft = { stroke: "currentColor", opacity: 0.38 } as const;
const line = { stroke: "currentColor", strokeWidth: 2.4 } as const;

/** A currency against the dollar: its own sign on the big coin, the dollar on the small one in front. */
const pair = (sign: string) => (
  <>
    <circle cx="16" cy="17" r="13" fill="currentColor" opacity=".16" />
    <circle {...soft} cx="16" cy="17" r="13" strokeWidth="1.5" />
    <path {...line} d={sign} />
    <circle cx="30" cy="30" r="8" fill="#0d1a31" stroke="#34d399" strokeWidth="1.5" />
    <path stroke="#34d399" strokeWidth="1.6" d="M32.4 27.7c-.6-.8-1.4-1.1-2.4-1.1-1.5 0-2.4.7-2.4 1.7 0 2.5 5 1.2 5 3.7 0 1.1-1 1.8-2.6 1.8-1.1 0-2-.4-2.6-1.2M30 25v10" />
  </>
);

const ART: Record<string, { c: string; art: ReactNode }> = {
  // three bars, stacked
  XAUUSD: {
    c: "from-amber-400/40 text-amber-300",
    art: (
      <g stroke="currentColor" strokeWidth="1.8" fill="currentColor" fillOpacity=".28">
        <path d="M14.5 8.5h11l3 10h-17z" />
        <path d="M6 21.5h10l3 10H3z" />
        <path d="M24 21.5h10l3 10H21z" />
      </g>
    ),
  },
  // a pile of coins
  XAGUSD: {
    c: "from-slate-300/35 text-slate-200",
    art: (
      <g stroke="currentColor" strokeWidth="1.9">
        <path fill="currentColor" fillOpacity=".16" d="M7 12v16c0 2.8 5.8 5 13 5s13-2.2 13-5V12" />
        <ellipse cx="20" cy="12" rx="13" ry="5" fill="currentColor" fillOpacity=".4" />
        <path d="M7 17.3c0 2.8 5.8 5 13 5s13-2.2 13-5M7 22.7c0 2.8 5.8 5 13 5s13-2.2 13-5" />
      </g>
    ),
  },
  EURUSD: { c: "from-aq/40 text-aq-light", art: pair("M20.5 12a6.8 6.8 0 1 0 0 10M8 15.3h8.5M8 18.7h8.5") },
  GBPUSD: { c: "from-violet-400/35 text-violet-300", art: pair("M20.5 12.5c-.8-1.9-2.5-2.8-4.3-2.5-2.8.4-3.7 2.8-3 5.5.8 3.2.5 6-2.2 8.5h10M10.5 17.2h7.5") },
  USDJPY: { c: "from-rose-400/35 text-rose-300", art: pair("M11 9.5l5 7 5-7M16 16.5V25M11.5 17.5h9M11.5 21h9") },
  // a drop with the light on it
  USOIL: {
    c: "from-orange-400/35 text-orange-300",
    art: (
      <>
        <path {...line} fill="currentColor" fillOpacity=".22" d="M20 5c5.5 7.5 10 12.5 10 18.5a10 10 0 0 1-20 0C10 17.5 14.5 12.5 20 5z" />
        <path stroke="currentColor" strokeWidth="2" opacity=".7" d="M15 24a5 5 0 0 0 4.5 4.8" />
      </>
    ),
  },
  // the broad market, climbing
  US500: {
    c: "from-sky-400/35 text-sky-300",
    art: (
      <>
        <g fill="currentColor" opacity=".4"><rect x="5" y="26" width="5" height="8" rx="1.2" /><rect x="13.3" y="22" width="5" height="12" rx="1.2" /><rect x="21.6" y="24" width="5" height="10" rx="1.2" /><rect x="30" y="17" width="5" height="17" rx="1.2" /></g>
        <path {...line} d="M5 19l9-7 7 4L33 6M26 6h7v7" />
      </>
    ),
  },
  // technology: a chip
  NAS100: {
    c: "from-cyan-400/35 text-cyan-300",
    art: (
      <>
        <path {...soft} strokeWidth="2" d="M14 5v5M20 5v5M26 5v5M14 30v5M20 30v5M26 30v5M5 14h5M5 20h5M5 26h5M30 14h5M30 20h5M30 26h5" />
        <rect {...line} x="10" y="10" width="20" height="20" rx="4" fill="currentColor" fillOpacity=".14" />
        <path {...line} strokeWidth="2" d="M15 24V16l10 8V16" />
      </>
    ),
  },
  // the old houses of Wall Street
  US30: {
    c: "from-indigo-400/35 text-indigo-300",
    art: (
      <>
        <path {...line} strokeWidth="2.1" fill="currentColor" fillOpacity=".22" d="M20 6l14 8H6z" />
        <path stroke="currentColor" strokeWidth="2.6" opacity=".6" d="M10.5 18.5v9M16.8 18.5v9M23.2 18.5v9M29.5 18.5v9" />
        <path {...line} d="M6 32.5h28" />
      </>
    ),
  },
  BTCUSD: {
    c: "from-orange-400/40 text-orange-300",
    art: (
      <>
        <circle cx="20" cy="20" r="15" fill="currentColor" fillOpacity=".16" stroke="currentColor" strokeOpacity=".45" strokeWidth="1.5" />
        <path {...line} d="M15.5 12.5h6a3.6 3.6 0 0 1 0 7.2h-6zM15.5 19.7h7a3.9 3.9 0 0 1 0 7.8h-7zM15.5 12.5h-2.5M15.5 27.5h-2.5M18 9v3.5M22 9v3.5M18 27.5V31M22 27.5V31" strokeWidth="2.1" />
      </>
    ),
  },
  ETHUSD: {
    c: "from-indigo-300/35 text-indigo-200",
    art: (
      <g stroke="currentColor" strokeWidth="1.8" fill="currentColor">
        <path fillOpacity=".3" d="M20 4l10 16-10 5.5L10 20z" />
        <path fillOpacity=".12" d="M10 24.5L20 36l10-11.5L20 30z" />
        <path fill="none" opacity=".6" d="M10 20l10-4 10 4" />
      </g>
    ),
  },
};

export function MarketIcon({ id, size = 28, className = "" }: { id: string; size?: number; className?: string }) {
  const own = ART[id] ?? { c: "from-aq/30 text-aq-light", art: <path {...line} d="M5 28l8-9 6 5L34 10" /> };
  return <IconTile {...own} size={size} className={className} />;
}
