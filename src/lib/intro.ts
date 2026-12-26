// The opening screen itself is in index.html, so it shows before any of this code has loaded.

declare global {
  interface Window {
    /** Opens the page once the logo has finished; `now` skips the wait. */
    __aqIntroEnd?: (now?: boolean) => void;
  }
}

/** The page is on screen behind the opening screen: let it open. */
export const endIntro = (now = false) => window.__aqIntroEnd?.(now);

export const introPlaying = () => document.documentElement.classList.contains("intro-wait");

/** Runs `fn` when the opening screen opens, or at once when there is none. Returns a function that cancels it. */
export function afterIntro(fn: () => void): () => void {
  if (!introPlaying()) {
    fn();
    return () => undefined;
  }
  window.addEventListener("aq-intro-end", fn, { once: true });
  return () => window.removeEventListener("aq-intro-end", fn);
}
