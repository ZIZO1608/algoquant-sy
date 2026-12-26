import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigationType, type Location } from "react-router-dom";
import { reducedMotion } from "../lib/chartMotion";

// Between pages, a row of candles rises over the page, the new page is put in place behind them, and they move on up.
// The curtain sits under the header and never takes clicks.

/** Phones show the first half of them (index.css). */
const CANDLES = 12;
const COVER_MS = 230;
const OPEN_MS = 260;
/** From the first candle to the last. */
const SPREAD_MS = 80;
/** Far enough to take the wicks off the screen too. */
const AWAY = 122;

/** navigate(path, { state: INSTANT }) changes the page without the curtain (the guided tour measures the page at once). */
export const INSTANT = { instantPage: true };
const isInstant = (l: Location) => (l.state as { instantPage?: boolean } | null)?.instantPage === true || l.pathname.startsWith("/admin");

type Ctx = { location: Location; cover: (swap: () => void) => void };
const PageContext = createContext<Ctx | null>(null);

function usePageContext() {
  const ctx = useContext(PageContext);
  if (!ctx) throw new Error("used outside PageTransition");
  return ctx;
}
/** The page on screen. While the curtain closes this is still the old page; useLocation is already the new one. */
export const usePageLocation = () => usePageContext().location;
/** Runs a change behind the curtain, e.g. switching the language. */
export const useCurtain = () => usePageContext().cover;

export function PageTransition({ children }: { children: ReactNode }) {
  const real = useLocation();
  const type = useNavigationType();
  const [held, setHeld] = useState(real);
  const curtain = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const pending = useRef<(() => void) | null>(null);

  // Back and forward swap at once (phones animate the swipe themselves), and so do redirects and changes within a page.
  const waiting = real.pathname !== held.pathname && type === "PUSH" && !isInstant(real) && !reducedMotion();
  const location = waiting ? held : real;
  const latest = useRef(real);
  latest.current = real;

  const cover = useCallback((swap: () => void) => {
    const box = curtain.current;
    if (!box || typeof box.animate !== "function" || reducedMotion()) return swap();
    // a second change while the curtain closes: finish the first one now
    clearTimeout(timer.current);
    pending.current?.();
    pending.current = swap;

    const candles = Array.from(box.children).filter((c) => (c as HTMLElement).offsetParent !== null || getComputedStyle(c).display !== "none");
    const move = (from: number, to: number, ms: number, easing: string) =>
      candles.forEach((c, i) => {
        c.getAnimations().forEach((a) => a.cancel());
        c.animate([{ transform: `translateY(${from}%)` }, { transform: `translateY(${to}%)` }], {
          duration: ms,
          delay: (i / Math.max(1, candles.length - 1)) * SPREAD_MS,
          easing,
          fill: "both",
        });
      });

    box.style.visibility = "visible";
    move(AWAY, 0, COVER_MS, "cubic-bezier(0.3, 0.7, 0.2, 1)");
    // timers, not animation events: the page must change even if the browser drops the animation
    timer.current = window.setTimeout(() => {
      pending.current = null;
      swap();
      // give the new page a moment to draw before it is shown
      timer.current = window.setTimeout(() => {
        move(0, -AWAY, OPEN_MS, "cubic-bezier(0.6, 0, 0.7, 0.4)");
        timer.current = window.setTimeout(() => (box.style.visibility = "hidden"), OPEN_MS + SPREAD_MS);
      }, 40);
    }, COVER_MS + SPREAD_MS);
  }, []);

  useEffect(() => {
    if (waiting) cover(() => setHeld(latest.current));
  }, [waiting, cover]);
  useEffect(() => {
    if (!waiting) setHeld(real);
  }, [waiting, real]);

  const value = useMemo(() => ({ location, cover }), [location, cover]);
  return (
    <PageContext.Provider value={value}>
      {children}
      <div ref={curtain} aria-hidden className="curtain" style={{ visibility: "hidden" }}>
        {Array.from({ length: CANDLES }, (_, i) => (
          <span key={i} className="curtain-candle" />
        ))}
      </div>
    </PageContext.Provider>
  );
}
