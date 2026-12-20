import { useEffect, useState } from "react";
import { useI18n, type L } from "../lib/i18n";

/** Shows its phrases one after another. Screen readers get them all once; with reduced motion the first one stays. */
export function TextCycle({ items, className = "", every = 2600 }: { items: L[]; className?: string; every?: number }) {
  const { t } = useI18n();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => document.visibilityState === "visible" && setI((n) => (n + 1) % items.length), every);
    return () => clearInterval(id);
  }, [items.length, every]);
  return (
    <span className={className}>
      <span className="sr-only">{items.map(t).join(", ")}</span>
      <span key={i} aria-hidden className="cycle-in">
        {t(items[i])}
      </span>
    </span>
  );
}
