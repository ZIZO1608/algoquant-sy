import { motion, useMotionValue, useSpring } from "framer-motion";
import { useEffect, useState } from "react";

const INTERACTIVE = "a, button, [role='button'], [role='option'], [role='combobox'], label, summary, select";
// places where the real cursor is more useful: typing, and the trading chart's crosshair
const NATIVE = "input, textarea, [contenteditable='true'], .cursor-crosshair, iframe";

/**
 * Brand cursor: a glowing dot that tracks the mouse exactly and a ring that trails on a spring.
 * The ring grows over links and buttons and squeezes on click. Mouse only; touch devices and
 * reduced-motion visitors keep the normal cursor.
 */
export function BrandCursor() {
  const [enabled] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [mode, setMode] = useState<"idle" | "hover" | "native" | "hidden">("hidden");
  const [down, setDown] = useState(false);
  const x = useMotionValue(-100);
  const y = useMotionValue(-100);
  const rx = useSpring(x, { damping: 28, stiffness: 380, mass: 0.5 });
  const ry = useSpring(y, { damping: 28, stiffness: 380, mass: 0.5 });

  useEffect(() => {
    if (!enabled) return;
    document.documentElement.classList.add("brand-cursor");
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      x.set(e.clientX);
      y.set(e.clientY);
      const el = e.target as Element | null;
      setMode(el?.closest?.(NATIVE) ? "native" : el?.closest?.(INTERACTIVE) ? "hover" : "idle");
    };
    const leave = () => setMode("hidden");
    // relatedTarget is null when the mouse leaves the window or moves into an embedded iframe
    const out = (e: PointerEvent) => !e.relatedTarget && leave();
    const press = () => setDown(true);
    const release = () => setDown(false);
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerout", out);
    window.addEventListener("pointerdown", press);
    window.addEventListener("pointerup", release);
    window.addEventListener("blur", leave);
    return () => {
      document.documentElement.classList.remove("brand-cursor");
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerout", out);
      window.removeEventListener("pointerdown", press);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("blur", leave);
    };
  }, [enabled, x, y]);

  if (!enabled) return null;
  const visible = mode === "idle" || mode === "hover";
  const hover = mode === "hover";

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[200]">
      <motion.div style={{ x: rx, y: ry }} className="absolute left-0 top-0">
        <motion.div
          animate={{
            scale: !visible ? 0.4 : down ? 0.75 : hover ? 1.55 : 1,
            opacity: visible ? 1 : 0,
            backgroundColor: hover ? "rgba(8,155,251,0.14)" : "rgba(8,155,251,0)",
            borderColor: hover ? "rgba(119,199,250,0.9)" : "rgba(76,184,255,0.55)",
          }}
          transition={{ type: "spring", damping: 22, stiffness: 300 }}
          className="-ml-[18px] -mt-[18px] h-9 w-9 rounded-full border-[1.5px] shadow-[0_0_18px_rgba(8,155,251,0.35)] backdrop-blur-[1px]"
        />
      </motion.div>
      <motion.div style={{ x, y }} className="absolute left-0 top-0">
        <motion.div
          animate={{ scale: !visible ? 0 : hover ? 0.5 : down ? 1.4 : 1, opacity: visible ? 1 : 0 }}
          transition={{ duration: 0.15 }}
          className="-ml-1 -mt-1 h-2 w-2 rounded-full bg-cyan-200 shadow-[0_0_10px_2px_rgba(76,184,255,0.9)]"
        />
      </motion.div>
    </div>
  );
}
