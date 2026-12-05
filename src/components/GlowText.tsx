import { useEffect, useMemo, useRef, useState, type CSSProperties, type ElementType } from "react";
import { isLowPower } from "../lib/perf";

/**
 * "Glow on arrival" text: each character fades in with a bright blue glow, holds it
 * for a moment, then settles to its normal color. Starts when the text scrolls into view.
 *
 * - Wrap a phrase in *asterisks* to give it the accent color.
 * - Arabic words glow as whole words, because splitting Arabic into letters breaks how they join.
 * - Long text speeds up so a paragraph never takes more than `maxDuration` seconds to reveal.
 * - With reduced motion it simply fades in. Screen readers get the plain text.
 * - On phones and in lite mode whole words glow instead of single letters: each animating piece
 *   gets its own GPU layer, and hundreds of letters at once make scrolling stutter.
 */
export function GlowText({
  text,
  as: Tag = "span",
  className = "",
  delay = 0,
  stagger = 0.035,
  duration = 0.55,
  maxDuration = 1.8,
}: {
  text: string;
  as?: ElementType;
  className?: string;
  delay?: number;
  stagger?: number;
  duration?: number;
  maxDuration?: number;
}) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(false);
  const [byWord] = useState(isLowPower);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -60px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const parts = useMemo(() => {
    const segments = text.split(/(\*[^*]+\*)/g).filter(Boolean);
    const total = Array.from(text.replace(/\*/g, "")).length;
    // speed up long text so the whole reveal fits inside maxDuration
    const step = total > 1 ? Math.min(stagger, Math.max(0.006, (maxDuration - duration) / total)) : stagger;
    let offset = 0;
    return segments.map((seg) => {
      const accent = seg.startsWith("*") && seg.endsWith("*");
      let tokens: string[] = (accent ? seg.slice(1, -1) : seg).match(/\s+|\S+/g) ?? [];
      // inside Arabic text keep a run of English words ("Dine Agent") as one piece,
      // otherwise the right-to-left layout puts the words in reverse order
      if (/[؀-ۿ]/.test(text)) {
        const latin = (s: string) => /[A-Za-z0-9]/.test(s) && !/[؀-ۿ]/.test(s);
        tokens = tokens.reduce<string[]>((out, tok, i, all) => {
          const prev = out[out.length - 1];
          if (/^\s+$/.test(tok) && prev && latin(prev) && all[i + 1] && latin(all[i + 1])) out[out.length - 1] = prev + tok + all[i + 1];
          else if (!(i > 0 && /^\s+$/.test(all[i - 1]) && out[out.length - 1]?.endsWith(all[i - 1] + tok))) out.push(tok);
          return out;
        }, []);
      }
      return {
        accent,
        tokens: tokens.map((tok) => {
          const start = offset;
          offset += Array.from(tok).length;
          return { tok, start, space: /^\s/.test(tok), arabic: /[؀-ۿ]/.test(tok) };
        }),
        step,
      };
    });
  }, [text, stagger, duration, maxDuration]);

  // Once every letter has finished, drop the animation. A finished "forwards" animation keeps each
  // letter on its own GPU layer, and with hundreds of letters on a page that makes scrolling stutter.
  useEffect(() => {
    if (!shown) return;
    const last = parts.reduce((m, p) => Math.max(m, ...p.tokens.map((t) => (t.start + Array.from(t.tok).length) * p.step)), 0);
    const id = window.setTimeout(() => setDone(true), (delay + last + duration + 0.4) * 1000);
    return () => clearTimeout(id);
  }, [shown, parts, delay, duration]);

  const style = (start: number, step: number, extra = 0) =>
    ({ "--gd": `${delay + start * step}s`, "--gt": `${duration + extra}s` }) as CSSProperties;

  return (
    <Tag ref={ref} className={`glow-text ${shown ? "is-on" : ""} ${done ? "is-done" : ""} ${className}`} aria-label={text.replace(/\*/g, "")}>
      {parts.map((p, pi) => (
        <span key={pi} className={p.accent ? "glow-accent" : undefined} aria-hidden>
          {p.tokens.map((t, ti) =>
            t.space ? (
              <span key={ti}>{t.tok}</span>
            ) : t.arabic || byWord ? (
              <span key={ti} dir={t.arabic ? undefined : "ltr"} className="glow-unit glow-word whitespace-pre" style={style(t.start, p.step, 0.25)}>
                {t.tok}
              </span>
            ) : (
              <span key={ti} dir="ltr" className="glow-word inline-block whitespace-pre">
                {Array.from(t.tok).map((ch, ci) => (
                  <span key={ci} className="glow-unit" style={{ ...style(t.start + ci, p.step), "--ci": ci } as CSSProperties}>
                    {ch}
                  </span>
                ))}
              </span>
            ),
          )}
        </span>
      ))}
    </Tag>
  );
}
