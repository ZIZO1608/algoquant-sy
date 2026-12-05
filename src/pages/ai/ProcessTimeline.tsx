import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SectionHead } from "../../components/ui";
import { steps } from "../../content/ai";
import { l, useI18n } from "../../lib/i18n";

const EASE = [0.22, 1, 0.36, 1] as const;
const NODE = 48; // node circle size in px; the line runs through its center

/** Big step number on the left that rolls like an odometer, with the step's name and a 5-part progress bar. */
function Tracker({ active }: { active: number }) {
  const { t } = useI18n();
  const shown = Math.max(0, active);
  const step = steps[shown];
  return (
    <div className="mt-10 hidden rounded-3xl border border-ink-line bg-ink-2/50 p-7 lg:block">
      <div className="flex items-end gap-3" dir="ltr">
        <div className="relative h-[92px] overflow-hidden">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={shown}
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "-100%", opacity: 0 }}
              transition={{ duration: 0.5, ease: EASE }}
              className="block bg-gradient-to-b from-white to-aq-soft bg-clip-text text-[92px] font-extrabold leading-none tracking-tight text-transparent"
            >
              0{shown + 1}
            </motion.span>
          </AnimatePresence>
        </div>
        <span className="mb-3 text-xl font-bold text-mute">/ 0{steps.length}</span>
      </div>
      <div className="relative mt-4 h-[64px] overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={shown} initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -24, opacity: 0 }} transition={{ duration: 0.4, ease: EASE }}>
            <p className="text-xl font-extrabold text-aq-light">{t(step.name)}</p>
            <p className="mt-1 text-sm text-mute">{t(step.desc)}</p>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="mt-5 flex gap-1.5">
        {steps.map((_, i) => (
          <span key={i} className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-ink-line">
            <motion.span
              className="absolute inset-0 origin-[0%] rounded-full bg-gradient-to-r from-aq to-cyan-300 shadow-[0_0_10px_#089bfb] rtl:origin-[100%]"
              animate={{ scaleX: i <= active ? 1 : 0 }}
              transition={{ duration: 0.5, ease: EASE }}
            />
          </span>
        ))}
      </div>
    </div>
  );
}

function StepNode({ i, state }: { i: number; state: "todo" | "active" | "done" }) {
  return (
    <span className="absolute -start-16 top-1/2 -translate-y-1/2" style={{ width: NODE, height: NODE }}>
      {/* one-off light burst when the step becomes active */}
      <AnimatePresence>
        {state === "active" && (
          <motion.span
            key="burst"
            initial={{ scale: 0.6, opacity: 0.9 }}
            animate={{ scale: 2.4, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9, ease: "easeOut" }}
            className="absolute inset-0 rounded-full border-2 border-cyan-300"
          />
        )}
      </AnimatePresence>
      {state === "active" && <span className="absolute -inset-1.5 animate-ping rounded-full bg-aq/20 [animation-duration:2s]" />}
      <motion.span
        animate={{
          scale: state === "active" ? 1.12 : 1,
          backgroundColor: state === "done" ? "#089bfb" : state === "active" ? "#0b2c52" : "#050b18",
          borderColor: state === "todo" ? "#1b3456" : "#4cb8ff",
          boxShadow: state === "todo" ? "0 0 0 rgba(8,155,251,0)" : "0 0 26px rgba(8,155,251,0.65)",
        }}
        transition={{ duration: 0.45, ease: EASE }}
        className="relative grid h-full w-full place-items-center rounded-full border-2 text-sm font-extrabold"
      >
        <AnimatePresence mode="wait" initial={false}>
          {state === "done" ? (
            <motion.span key="check" initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: "spring", damping: 14, stiffness: 300 }}>
              <Check size={20} strokeWidth={3} className="text-white" />
            </motion.span>
          ) : (
            <motion.span key="num" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} className={state === "active" ? "text-white" : "text-mute"} dir="ltr">
              0{i + 1}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.span>
    </span>
  );
}

function StepCard({ i, state }: { i: number; state: "todo" | "active" | "done" }) {
  const { t, lang } = useI18n();
  const s = steps[i];
  const from = lang === "ar" ? -40 : 40;
  return (
    <motion.div
      initial={false}
      animate={{
        opacity: state === "todo" ? 0.35 : state === "done" ? 0.75 : 1,
        x: state === "todo" ? from : 0,
        filter: state === "todo" ? "blur(3px)" : "blur(0px)",
        scale: state === "active" ? 1 : 0.97,
      }}
      transition={{ duration: 0.6, ease: EASE }}
      className={`relative overflow-hidden rounded-2xl border p-6 transition-[border-color,box-shadow,background-color] duration-500 ${
        state === "active" ? "border-aq/60 bg-ink-3 shadow-[0_20px_70px_-25px_rgba(8,155,251,.7)]" : "border-ink-line bg-ink-3/70"
      }`}
    >
      {/* light sweep across the card when it activates */}
      <AnimatePresence>
        {state === "active" && (
          <motion.span
            key="sweep"
            initial={{ x: "-120%" }}
            animate={{ x: "120%" }}
            transition={{ duration: 1.1, ease: "easeInOut" }}
            className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-aq/20 to-transparent"
          />
        )}
      </AnimatePresence>
      <div className="relative flex items-start justify-between gap-4">
        <div>
          <h3 className="mb-1.5 text-lg font-bold">{t(s.name)}</h3>
          <p className="text-sm leading-relaxed text-mute">{t(s.desc)}</p>
        </div>
        <AnimatePresence>
          {state === "done" && (
            <motion.span initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="chip shrink-0">
              <Check size={12} /> {t(l("Done", "تم"))}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

/**
 * "From first call to launch" timeline. A glowing comet rides the line as you scroll;
 * each step lights up when the comet reaches it, then turns into a check once passed.
 */
export function ProcessTimeline() {
  const list = useRef<HTMLDivElement>(null);
  const nodes = useRef<(HTMLDivElement | null)[]>([]);
  const centers = useRef<number[]>([]);
  const [height, setHeight] = useState(0);
  const [active, setActive] = useState(-1);
  const reduce = useReducedMotion();

  // progress 0 → 1 while the list passes a line 60% down the screen, so the comet sits on that line
  const { scrollYProgress } = useScroll({ target: list, offset: ["start 60%", "end 60%"] });
  const progress = useSpring(scrollYProgress, { stiffness: 160, damping: 30, mass: 0.4 });
  const cometY = useTransform(progress, (p) => p * height);
  const fill = useTransform(progress, (p) => Math.min(1, Math.max(0, p)));

  useEffect(() => {
    const measure = () => {
      if (!list.current) return;
      setHeight(list.current.offsetHeight);
      centers.current = nodes.current.map((n) => (n ? n.offsetTop + n.offsetHeight / 2 : 0));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (list.current) ro.observe(list.current);
    return () => ro.disconnect();
  }, []);

  useMotionValueEvent(cometY, "change", (y) => {
    let idx = -1;
    centers.current.forEach((c, i) => {
      if (y >= c - 4) idx = i;
    });
    setActive(idx);
  });

  const stateOf = (i: number): "todo" | "active" | "done" => (reduce ? "done" : i < active ? "done" : i === active ? "active" : "todo");

  return (
    <section className="wrap mt-28 grid gap-12 lg:grid-cols-[1fr_1.2fr]">
      <div className="lg:sticky lg:top-32 lg:self-start">
        <SectionHead kicker={l("How we work", "كيف منشتغل")} title={l("From first call to launch", "من أول اتصال للإطلاق")} lead={l("Five clear steps. You always know what happens next.", "خمس خطوات واضحة. دايماً بتعرف شو الخطوة الجاية.")} />
        <Tracker active={reduce ? steps.length - 1 : active} />
      </div>

      <div ref={list} className="relative space-y-6 py-2 ps-16">
        {/* track + fill */}
        <div className="absolute inset-y-0 start-[23px] w-[2px] rounded-full bg-ink-line" />
        <motion.div style={{ scaleY: reduce ? 1 : fill }} className="absolute inset-y-0 start-[23px] w-[2px] origin-top rounded-full bg-gradient-to-b from-aq-deep via-aq to-cyan-300 shadow-[0_0_14px_#089bfb]" />

        {/* comet */}
        {!reduce && (
          <motion.div style={{ y: cometY }} className="pointer-events-none absolute start-[24px] top-0 z-10">
            <span className="absolute -top-24 left-1/2 h-24 w-[3px] -translate-x-1/2 rounded-full bg-gradient-to-b from-transparent via-aq/60 to-cyan-200 blur-[1px] rtl:left-auto rtl:right-1/2 rtl:translate-x-1/2" />
            <span className="absolute left-1/2 top-0 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-aq/30 blur-md rtl:left-auto rtl:right-1/2 rtl:translate-x-1/2" />
            <span className="absolute left-1/2 top-0 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_12px_4px_rgba(119,199,250,.95)] rtl:left-auto rtl:right-1/2 rtl:translate-x-1/2" />
          </motion.div>
        )}

        {steps.map((_, i) => (
          <div key={i} ref={(el) => void (nodes.current[i] = el)} className="relative">
            <StepNode i={i} state={stateOf(i)} />
            <StepCard i={i} state={stateOf(i)} />
          </div>
        ))}
      </div>
    </section>
  );
}
