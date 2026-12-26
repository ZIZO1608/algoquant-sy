import { useRef, type CSSProperties, type ElementType, type ReactNode } from "react";
import { useScrollProgress } from "../lib/scrollProgress";

/*
 * Layout helpers. ScrollText and ZoomReveal move with the scroll; the others are plain, still elements that keep
 * the props they had when they used to animate.
 */

/** A heading or paragraph. A phrase in *asterisks* is shown as normal text. */
export function SplitWords({
  text,
  as: Tag = "h1",
  className = "",
}: {
  text: string;
  as?: ElementType;
  className?: string;
  delay?: number;
  stagger?: number;
  onView?: boolean;
}) {
  return <Tag className={className}>{text.replace(/\*/g, "")}</Tag>;
}

/** A card with the hover light and tilt (index.css). */
export function SpotCard({ children, className = "" }: { children: ReactNode; className?: string; tilt?: boolean }) {
  return <div className={`card card-hover ${className}`}>{children}</div>;
}

/** Renders its children unchanged. */
export function Magnetic({ children }: { children: ReactNode; strength?: number }) {
  return <>{children}</>;
}

/** A section header and a responsive grid of cards, rendered once. */
export function HorizontalScroll({ children, header }: { children: ReactNode; header?: ReactNode }) {
  return (
    <div className="wrap">
      {header}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </div>
  );
}

/** A statement paragraph: its words light up one after another as it is scrolled up the screen. */
export function ScrollText({ text, className = "" }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useScrollProgress(ref);
  // whole words, so Arabic letters stay joined
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <p ref={ref} className={`lit ${className}`} style={{ "--n": words.length } as CSSProperties}>
      {words.map((w, i) => (
        <span key={i} style={{ "--wi": i } as CSSProperties}>
          {w}{" "}
        </span>
      ))}
    </p>
  );
}

/** A block that grows into place when it scrolls into view (src/lib/reveal.ts). */
export function ZoomReveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`zoom-in rounded-[14px] ${className}`}>{children}</div>;
}
