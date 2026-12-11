import type { ElementType, ReactNode } from "react";

/*
 * Layout helpers that used to animate. They now render plain, still elements with the same props,
 * so every page shows all of its content on first paint and nothing moves on scroll.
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

/** A plain card. */
export function SpotCard({ children, className = "" }: { children: ReactNode; className?: string; tilt?: boolean }) {
  return <div className={`card ${className}`}>{children}</div>;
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

/** A statement paragraph. */
export function ScrollText({ text, className = "" }: { text: string; className?: string; total?: number; blur?: boolean }) {
  return <p className={className}>{text}</p>;
}

/** A plain block. */
export function ZoomReveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[14px] ${className}`}>{children}</div>;
}
