import { useLayoutEffect, type RefObject } from "react";
import { reducedMotion } from "./chartMotion";

/** Where on the screen progress happens: a line 85% of the way down. */
const LINE = 0.85;
/** Short elements still take at least this much of the screen to go from 0 to 1. */
const MIN_TRAVEL = 0.4;

/**
 * Passes how far an element has been scrolled through to CSS as --p (0 to 1), and to `onChange`.
 * With reduced motion nothing is set, and the CSS falls back to the finished state (--p: 1).
 * `onChange` must be stable (defined outside the component).
 */
export function useScrollProgress(ref: RefObject<HTMLElement | null>, onChange?: (el: HTMLElement, p: number) => void) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    let raf = 0;
    let last = -1;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = Math.min(1, Math.max(0, (vh * LINE - r.top) / Math.max(r.height, vh * MIN_TRAVEL)));
      if (p === last) return;
      last = p;
      el.style.setProperty("--p", p.toFixed(4));
      onChange?.(el, p);
    };
    const queue = () => {
      raf ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, [ref, onChange]);
}
