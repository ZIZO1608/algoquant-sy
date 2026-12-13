import { useEffect } from "react";

// What fades up as it scrolls into view. The hero has its own load animation, so it is left out.
const TARGETS = "main section:not([data-hero]) :is(.card, h2, ol > li, .lead)";
const STEP_MS = 70;
const MAX_STEPS = 5;

/** Adds a short fade-up to sections and cards as they scroll into view, once each. Re-runs on route change. */
export function useScrollReveal(routeKey: string) {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const els = Array.from(document.querySelectorAll<HTMLElement>(TARGETS)).filter(
      // a card inside a card moves with its parent
      (el) => !el.parentElement?.closest(".card") && !el.classList.contains("rv-done"),
    );

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          el.classList.add("rv-in");
          io.unobserve(el);
          // hand the element back to its own hover transitions once it has arrived
          const done = (ev: TransitionEvent) => {
            // only the element's own fade counts: not a link inside it, not its hover border or highlight
            if (ev.target !== el || ev.pseudoElement || ev.propertyName !== "opacity") return;
            el.removeEventListener("transitionend", done);
            el.classList.remove("rv", "rv-in");
            el.classList.add("rv-done");
            el.style.removeProperty("--rv-d");
          };
          el.addEventListener("transitionend", done);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );

    for (const el of els) {
      // siblings in the same grid come in one after another
      const siblings = Array.from(el.parentElement?.children ?? []);
      const i = Math.min(siblings.indexOf(el), MAX_STEPS);
      el.style.setProperty("--rv-d", `${Math.max(i, 0) * STEP_MS}ms`);
      el.classList.add("rv");
      io.observe(el);
    }
    return () => io.disconnect();
  }, [routeKey]);
}

/**
 * Hover highlight on cards (.card-hover): passes the pointer position to CSS as --mx/--my, where a soft blue light
 * follows it along the border. Mouse and pen only; one listener for the whole page.
 */
export function useSpotlight() {
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const move = (e: PointerEvent) => {
      const card = (e.target as Element | null)?.closest?.<HTMLElement>(".card-hover");
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - r.left}px`);
      card.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    document.addEventListener("pointermove", move, { passive: true });
    return () => document.removeEventListener("pointermove", move);
  }, []);
}
