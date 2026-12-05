import { motion, useInView, useMotionValue, useScroll, useSpring, useTransform, animate, type MotionValue } from "framer-motion";
import { useEffect, useRef, useState, type ElementType, type MouseEvent, type ReactNode } from "react";

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Splits a heading into words that rise out of a mask one after another.
 * Words (not letters) so Arabic letters keep their joined shapes.
 * Wrap a phrase in *asterisks* to give it the brand gradient.
 */
export function SplitWords({
  text,
  as: Tag = "h1",
  className = "",
  delay = 0,
  stagger = 0.06,
  onView = false,
}: {
  text: string;
  as?: ElementType;
  className?: string;
  delay?: number;
  stagger?: number;
  onView?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });
  const show = onView ? inView : true;
  const parts = text.split(/(\*[^*]+\*)/g).filter(Boolean);
  let i = 0;
  return (
    <Tag ref={ref} className={className} aria-label={text.replace(/\*/g, "")}>
      {parts.map((part, pi) => {
        const accent = part.startsWith("*");
        const words = part.replace(/\*/g, "").split(/\s+/).filter(Boolean);
        return (
          <span key={pi} className={accent ? "text-gradient" : undefined} aria-hidden>
            {words.map((w) => {
              const n = i++;
              return (
                <span key={n} className="inline-block overflow-hidden pb-[0.12em] align-bottom" style={{ marginInlineEnd: "0.26em" }}>
                  <motion.span
                    className={`inline-block ${accent ? "text-gradient" : ""}`}
                    initial={{ y: "105%", rotate: 4, opacity: 0 }}
                    animate={show ? { y: 0, rotate: 0, opacity: 1 } : undefined}
                    transition={{ duration: 0.8, delay: delay + n * stagger, ease: EASE }}
                  >
                    {w}
                  </motion.span>
                </span>
              );
            })}
          </span>
        );
      })}
    </Tag>
  );
}

/** Thin brand-colored bar at the top that fills as the page scrolls. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const x = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.3 });
  return <motion.div style={{ scaleX: x }} className="fixed inset-x-0 top-0 z-[60] h-[2px] origin-[0%] bg-gradient-to-r from-aq-deep via-aq to-cyan-300 rtl:origin-[100%]" />;
}

/** Slow moving light blobs behind a section. Pure CSS animation, GPU friendly. */
export function Aurora({ className = "" }: { className?: string }) {
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden>
      <div className="aurora-blob left-[-10%] top-[-20%] h-[520px] w-[520px] bg-aq/40" />
      <div className="aurora-blob aurora-2 right-[-12%] top-[5%] h-[460px] w-[460px] bg-cyan-400/25" />
      <div className="aurora-blob aurora-3 bottom-[-30%] left-[30%] h-[420px] w-[620px] bg-[#10407a]/60" />
    </div>
  );
}

/** Moves its child up/down as the section scrolls past (parallax). */
export function Parallax({ children, speed = 0.25, className = "" }: { children: ReactNode; speed?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [`${speed * 100}px`, `${-speed * 100}px`]);
  return (
    <motion.div ref={ref} style={{ y }} className={className}>
      {children}
    </motion.div>
  );
}

/** Card with a glow that follows the mouse and a slight 3D tilt. */
export function SpotCard({ children, className = "", tilt = true }: { children: ReactNode; className?: string; tilt?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const srx = useSpring(rx, { stiffness: 200, damping: 20 });
  const sry = useSpring(ry, { stiffness: 200, damping: 20 });

  const move = (e: MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.style.setProperty("--mx", `${px * 100}%`);
    el.style.setProperty("--my", `${py * 100}%`);
    if (tilt) {
      rx.set((0.5 - py) * 6);
      ry.set((px - 0.5) * 6);
    }
  };
  const leave = () => {
    rx.set(0);
    ry.set(0);
  };

  return (
    <motion.div
      ref={ref}
      onMouseMove={move}
      onMouseLeave={leave}
      style={{ rotateX: srx, rotateY: sry, transformPerspective: 900 }}
      className={`spot-card group/spot ${className}`}
    >
      {children}
    </motion.div>
  );
}

/** Button/link that leans toward the cursor. */
export function Magnetic({ children, strength = 0.3 }: { children: ReactNode; strength?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const x = useSpring(0, { stiffness: 220, damping: 15 });
  const y = useSpring(0, { stiffness: 220, damping: 15 });
  return (
    <motion.span
      ref={ref}
      className="inline-block"
      style={{ x, y }}
      onMouseMove={(e) => {
        const r = ref.current!.getBoundingClientRect();
        x.set((e.clientX - r.left - r.width / 2) * strength);
        y.set((e.clientY - r.top - r.height / 2) * strength);
      }}
      onMouseLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </motion.span>
  );
}

/** Number that counts up when it scrolls into view. Non-numeric values show as-is. */
export function CountUp({ value, className = "" }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const m = value.match(/^(\D*)(\d[\d,]*)(.*)$/);
  const target = m ? Number(m[2].replace(/,/g, "")) : 0;
  const [shown, setShown] = useState(m ? `${m[1]}0${m[3]}` : value);
  useEffect(() => {
    if (!inView || !m) return;
    const c = animate(0, target, {
      duration: 1.6,
      ease: EASE,
      onUpdate: (v) => setShown(`${m[1]}${Math.round(v).toLocaleString("en-US")}${m[3]}`),
    });
    return () => c.stop();
  }, [inView]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span ref={ref} className={`tabular-nums ${className}`} dir="ltr">
      {shown}
    </span>
  );
}

/** Vertical timeline whose line fills as you scroll through it. */
export function ScrollLine({ progress }: { progress: MotionValue<number> }) {
  const h = useTransform(progress, [0, 1], ["0%", "100%"]);
  return (
    <div className="absolute bottom-0 start-[19px] top-0 w-[2px] bg-ink-line">
      <motion.div style={{ height: h }} className="w-full bg-gradient-to-b from-aq via-aq-light to-cyan-300 shadow-[0_0_12px_#089bfb]" />
    </div>
  );
}

/** Text that scrolls horizontally at a speed tied to scroll position. */
export function ScrollMarquee({ children, speed = 300 }: { children: ReactNode; speed?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const x = useTransform(scrollYProgress, [0, 1], [0, -speed]);
  return (
    <div ref={ref} className="overflow-hidden" dir="ltr">
      <motion.div style={{ x }} className="flex w-max gap-10">
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Pinned section that scrolls its children sideways as you scroll down (desktop).
 * On small screens it becomes a normal vertical list, so nothing overlaps.
 */
export function HorizontalScroll({ children, header }: { children: ReactNode; header?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [dist, setDist] = useState(0);
  const [rtl, setRtl] = useState(false);
  useEffect(() => {
    const measure = () => {
      const t = track.current;
      if (!t) return;
      setRtl(document.documentElement.dir === "rtl");
      setDist(Math.max(0, t.scrollWidth - window.innerWidth + 64));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (track.current) ro.observe(track.current);
    window.addEventListener("resize", measure);
    const mo = new MutationObserver(measure);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["dir"] });
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const x = useTransform(scrollYProgress, [0, 1], [0, rtl ? dist : -dist]);
  const bar = useTransform(scrollYProgress, [0, 1], ["0%", "100%"]);
  return (
    <>
      <div className="wrap lg:hidden">
        {header}
        <div className="grid gap-4 sm:grid-cols-2">{children}</div>
      </div>
      <section ref={ref} className="relative hidden lg:block" style={{ height: `calc(100vh + ${dist}px)` }}>
        <div className="sticky top-0 flex h-screen flex-col justify-center overflow-hidden">
          <div className="wrap">{header}</div>
          <motion.div ref={track} style={{ x }} className="flex w-max gap-5 ps-[max(2rem,calc((100vw-72rem)/2+2rem))] pe-16">
            {children}
          </motion.div>
          <div className="wrap mt-10">
            <div className="h-[2px] w-full overflow-hidden rounded bg-ink-line">
              <motion.div style={{ width: bar }} className="h-full bg-gradient-to-r from-aq to-cyan-300" />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

/** Paragraph whose words light up one by one as it scrolls through the screen. */
export function ScrollText({ text, className = "" }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 85%", "end 45%"] });
  const words = text.split(/\s+/);
  return (
    <p ref={ref} className={`flex flex-wrap ${className}`} aria-label={text}>
      {words.map((w, i) => (
        <Word key={i} progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]}>
          {w}
        </Word>
      ))}
    </p>
  );
}
function Word({ children, progress, range }: { children: string; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.15, 1]);
  const color = useTransform(progress, [range[0], range[1]], ["#5b7598", "#ffffff"]);
  return (
    <motion.span aria-hidden style={{ opacity, color }} className="me-[0.28em]">
      {children}
    </motion.span>
  );
}

/** Block that opens from a rounded window to full size while scrolling in. */
export function ZoomReveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "center 60%"] });
  const scale = useTransform(scrollYProgress, [0, 1], [0.86, 1]);
  const radius = useTransform(scrollYProgress, [0, 1], [64, 24]);
  const opacity = useTransform(scrollYProgress, [0, 0.5], [0.3, 1]);
  return (
    <motion.div ref={ref} style={{ scale, borderRadius: radius, opacity }} className={`overflow-hidden ${className}`}>
      {children}
    </motion.div>
  );
}
