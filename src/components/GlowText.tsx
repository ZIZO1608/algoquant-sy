import type { ElementType } from "react";

/** Text in the given tag. A phrase in *asterisks* is shown as normal text. (Kept for the trading pages.) */
export function GlowText({
  text,
  as: Tag = "span",
  className = "",
}: {
  text: string;
  as?: ElementType;
  className?: string;
  delay?: number;
  stagger?: number;
  duration?: number;
  maxDuration?: number;
}) {
  return <Tag className={className}>{text.replace(/\*/g, "")}</Tag>;
}
