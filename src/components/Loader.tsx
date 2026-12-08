import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { isLite } from "../lib/perf";

/**
 * Branded intro, shown once per browser session. Kept short (under a second) because it sits in front of
 * the page on a visitor's first visit, which is the visit Google measures. Slow phones skip it.
 */
const SHOW_MS = 650;
export function Loader() {
  const [show, setShow] = useState(() => {
    if (isLite()) return false;
    try {
      return !sessionStorage.getItem("aq_loaded");
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (!show) return;
    const id = setTimeout(() => {
      setShow(false);
      try {
        sessionStorage.setItem("aq_loaded", "1");
      } catch {
        /* storage blocked */
      }
    }, SHOW_MS);
    return () => clearTimeout(id);
  }, [show]);

  const letters = "AlgoQuant".split("");

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="loader"
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-ink"
          exit={{ clipPath: "circle(0% at 50% 50%)" }}
          initial={{ clipPath: "circle(150% at 50% 50%)" }}
          transition={{ duration: 0.5, ease: [0.76, 0, 0.24, 1] }}
        >
          <div className="glow absolute inset-0" />
          <motion.div
            className="relative"
            initial={{ scale: 0.4, rotate: -120, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <motion.span
              className="absolute inset-[-28px] rounded-full border border-aq/40"
              animate={{ scale: [1, 1.35], opacity: [0.8, 0] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }}
            />
            <img src="/brand/algoquant-icon-192.png" alt="" className="h-24 w-24 drop-shadow-[0_0_30px_rgba(8,155,251,.8)]" />
          </motion.div>
          <div className="relative mt-8 flex overflow-hidden text-3xl font-extrabold tracking-tight" dir="ltr">
            {letters.map((ch, i) => (
              <motion.span
                key={i}
                initial={{ y: "110%" }}
                animate={{ y: 0 }}
                transition={{ delay: 0.1 + i * 0.03, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className={i >= 4 ? "text-aq-light" : ""}
              >
                {ch}
              </motion.span>
            ))}
          </div>
          <motion.div className="relative mt-6 h-[2px] w-40 overflow-hidden rounded bg-ink-line">
            <motion.div className="h-full bg-aq" initial={{ width: 0 }} animate={{ width: "100%" }} transition={{ duration: SHOW_MS / 1000, ease: "easeInOut" }} />
          </motion.div>
          <motion.img
            src="/brand/orbex-powered-white.svg"
            alt="Powered by Orbex"
            className="relative mt-6 h-4 opacity-70"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.7 }}
            transition={{ delay: 0.25 }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
