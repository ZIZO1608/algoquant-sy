import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigationType, type Location } from "react-router-dom";
import { reducedMotion } from "../lib/chartMotion";
import { useI18n } from "../lib/i18n";
import { pageName } from "../lib/pageNames";
import { detectSite } from "../lib/site";
import { play } from "../lib/sound";

// Between pages, a row of candles rises over the page, the new page is put in place behind them while its name types
// itself in front, and they move on up.
// The curtain sits under the header and never takes clicks.

/** Phones show the first half of them (index.css). */
const CANDLES = 12;
const COVER_MS = 230;
const OPEN_MS = 260;
/** The name: when its first letter comes, how long the typing takes at most, and how long the whole name stays. */
const TYPE_AT_MS = 200;
const TYPE_MS = 380;
const LETTER_MS = 36;
const READ_MS = 170;
/** From the first candle to the last. */
const SPREAD_MS = 80;
/** Far enough to take the wicks off the screen too. */
const AWAY = 122;

/** navigate(path, { state: INSTANT }) changes the page without the curtain (the guided tour measures the page at once). */
export const INSTANT = { instantPage: true };
const isInstant = (l: Location) => (l.state as { instantPage?: boolean } | null)?.instantPage === true || l.pathname.startsWith("/admin");

type Ctx = { location: Location; cover: (swap: () => void, name: string) => void };
const PageContext = createContext<Ctx | null>(null);

function usePageContext() {
  const ctx = useContext(PageContext);
  if (!ctx) throw new Error("used outside PageTransition");
  return ctx;
}
/** The page on screen. While the curtain closes this is still the old page; useLocation is already the new one. */
export const usePageLocation = () => usePageContext().location;
/** Runs a change behind the curtain, e.g. switching the language, with a name typed on it. */
export const useCurtain = () => usePageContext().cover;

export function PageTransition({ children }: { children: ReactNode }) {
  const real = useLocation();
  const type = useNavigationType();
  const [held, setHeld] = useState(real);
  const { t } = useI18n();
  const curtain = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const full = useRef<HTMLSpanElement>(null);
  const typed = useRef<HTMLSpanElement>(null);
  const typing = useRef(0);
  /** When the name has been on screen long enough to read. */
  const readBy = useRef(0);
  /** The candles cover the page completely. */
  const closed = useRef(false);
  const timer = useRef(0);
  const pending = useRef<(() => void) | null>(null);

  // Back and forward swap at once (phones animate the swipe themselves), and so do redirects and changes within a page.
  const waiting = real.pathname !== held.pathname && type === "PUSH" && !isInstant(real) && !reducedMotion();
  const location = waiting ? held : real;
  const latest = useRef(real);
  latest.current = real;

  /** Types the name on the curtain, over whatever was being typed. */
  const typeName = useCallback((name: string, wait: number) => {
    clearInterval(typing.current);
    // it stays one piece of text, so Arabic letters join as they come; Array.from keeps emoji whole
    const letters = Array.from(name);
    const step = Math.min(LETTER_MS, TYPE_MS / letters.length);
    // the name grows inside its own full width, so it doesn't slide while it is typed
    full.current!.textContent = name;
    typed.current!.textContent = "";
    const began = performance.now() + wait;
    readBy.current = began + step * letters.length + READ_MS;
    let shown = 0;
    typing.current = window.setInterval(() => {
      // counted from the clock: a slow phone skips letters instead of finishing late
      const n = Math.min(letters.length, Math.floor((performance.now() - began) / step) + 1);
      if (n <= shown) return;
      shown = n;
      typed.current!.textContent = letters.slice(0, n).join("");
      if (n % 2) play("type");
      if (n === letters.length) clearInterval(typing.current);
    }, 16);
  }, []);

  const cover = useCallback((swap: () => void, name: string) => {
    const box = curtain.current;
    if (!box || typeof box.animate !== "function" || reducedMotion()) return swap();
    clearTimeout(timer.current);

    const candles = Array.from(box.querySelectorAll(".curtain-candle")).filter((c) => getComputedStyle(c).display !== "none");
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
    const showLabel = (frames: Keyframe[], options: KeyframeAnimationOptions) => {
      label.current!.getAnimations().forEach((a) => a.cancel());
      label.current!.animate(frames, { fill: "both", ...options });
    };

    const open = () => {
      closed.current = false;
      move(0, -AWAY, OPEN_MS, "cubic-bezier(0.6, 0, 0.7, 0.4)");
      showLabel([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-60px)" }], { duration: 180, easing: "ease-in" });
      timer.current = window.setTimeout(() => (box.style.visibility = "hidden"), OPEN_MS + SPREAD_MS);
    };
    const change = () => {
      pending.current = null;
      closed.current = true;
      swap();
      // open once the name has been read, and never before the new page had a moment to draw
      timer.current = window.setTimeout(open, Math.max(40, readBy.current - performance.now()));
    };

    // another click while the name is on screen: the curtain is already closed, only the page and the name change
    if (closed.current) {
      typeName(name, 0);
      return change();
    }
    // a different change was on its way (the language, then a page): finish that one now
    pending.current?.();
    pending.current = swap;
    box.style.visibility = "visible";
    move(AWAY, 0, COVER_MS, "cubic-bezier(0.3, 0.7, 0.2, 1)");
    showLabel([{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], { duration: 200, delay: TYPE_AT_MS - 100, easing: "ease-out" });
    typeName(name, TYPE_AT_MS);
    play("page");
    // timers, not animation events: the page must change even if the browser drops the animation
    timer.current = window.setTimeout(change, COVER_MS + SPREAD_MS);
  }, [typeName]);

  const name = t(pageName(detectSite(), real.pathname));
  const nameNow = useRef(name);
  nameNow.current = name;
  const typedFor = useRef(name);
  useEffect(() => {
    if (!waiting) return;
    typedFor.current = nameNow.current;
    cover(() => setHeld(latest.current), nameNow.current);
  }, [waiting, cover]);
  useEffect(() => {
    const changed = typedFor.current !== name;
    typedFor.current = name;
    // a second click before the curtain has closed goes to the newer page: type that name instead
    if (changed && pending.current && waiting) typeName(name, 0);
  }, [name, waiting, typeName]);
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
        <div ref={label} className="curtain-label">
          <img src="/brand/algoquant-icon-192.png" alt="" width={56} height={56} />
          <span className="curtain-name">
            <span ref={full} className="invisible" />
            <span className="curtain-typed"><span ref={typed} /><span className="curtain-caret" /></span>
          </span>
        </div>
      </div>
    </PageContext.Provider>
  );
}
