import { useLayoutEffect, useRef } from "react";

/**
 * The highlight of a row of toggle buttons: it slides to the pressed one instead of jumping.
 * Put it first inside a `relative` row whose buttons are `relative` and use aria-pressed. `on` is the pressed value.
 */
export function GlideThumb({ on, className = "rounded-lg bg-aq/20" }: { on: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const thumb = ref.current!;
    const row = thumb.parentElement!;
    const place = () => {
      const b = row.querySelector<HTMLElement>('[aria-pressed="true"]');
      thumb.style.opacity = b ? "1" : "0";
      if (!b) return;
      thumb.style.width = `${b.offsetWidth}px`;
      thumb.style.height = `${b.offsetHeight}px`;
      thumb.style.transform = `translate(${b.offsetLeft}px, ${b.offsetTop}px)`;
    };
    place();
    // the buttons change size with the language, the font and the screen
    const size = new ResizeObserver(place);
    size.observe(row);
    return () => size.disconnect();
  }, [on]);
  return <span ref={ref} aria-hidden className={`glide-thumb pointer-events-none absolute left-0 top-0 ${className}`} />;
}
