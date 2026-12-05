import { motion, stagger, useAnimate, useInView, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform, useVelocity, animate, type MotionValue } from "framer-motion";
import { useCallback, useEffect, useRef, useState, type ElementType, type MouseEvent, type ReactNode } from "react";
import { GlowText } from "./GlowText";
import { isLite, isLowPower } from "../lib/perf";

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Heading with the glow-on-arrival reveal (see <GlowText>).
 * Wrap a phrase in *asterisks* to give it the accent color.
 */
export function SplitWords({
  text,
  as = "h1",
  className = "",
  delay = 0,
}: {
  text: string;
  as?: ElementType;
  className?: string;
  delay?: number;
  stagger?: number;
  onView?: boolean;
}) {
  return <GlowText text={text} as={as} className={className} delay={delay} />;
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
    <motion.div ref={ref} style={isLite() ? undefined : { y }} className={className}>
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

/**
 * Endless horizontal loop for marquees. Moves on its own at `speed` px/s (negative = other way),
 * runs faster and flips direction with page scroll, and eases down while `slow` is set (hover).
 * Render the content twice inside each track, put `bind` on every track that should move together
 * and `copyRef` on the first copy.
 *
 * The movement is a browser (Web Animations) animation, so the GPU runs it without JavaScript on
 * every frame. Scrolling and hover only change its playback rate.
 */
export function useLoopX(speed: number) {
  const copyRef = useRef<HTMLDivElement>(null);
  const tracks = useRef(new Set<HTMLElement>());
  const anims = useRef<Animation[]>([]);
  const reduce = useReducedMotion();
  const { scrollY } = useScroll();
  const velocity = useSpring(useVelocity(scrollY), { damping: 50, stiffness: 400 });
  const boost = useTransform(velocity, [-1500, 0, 1500], [-4, 0, 4], { clamp: false });
  const skewX = useTransform(velocity, [-2500, 2500], [7, -7]);
  const dir = useRef(1);
  const pace = useRef(1);
  const paceAnim = useRef<{ stop: () => void } | null>(null);
  const visible = useRef(true);

  const bind = useCallback((el: HTMLElement | null) => {
    if (el) tracks.current.add(el);
  }, []);

  const applyRate = useCallback(() => {
    // round so the tail of the scroll spring doesn't send hundreds of tiny changes
    const rate = Math.round(dir.current * (1 + Math.abs(boost.get())) * pace.current * 20) / 20;
    for (const a of anims.current) if (a.playbackRate !== rate) a.updatePlaybackRate(rate);
  }, [boost]);

  // (re)build the loop whenever the content width changes
  useEffect(() => {
    const el = copyRef.current;
    if (!el || reduce) return;
    let lastWidth = 0;
    const build = () => {
      const w = el.offsetWidth;
      if (!w || w === lastWidth) return;
      lastWidth = w;
      const progress = anims.current[0] ? Number(anims.current[0].currentTime ?? 0) / Number(anims.current[0].effect?.getTiming().duration ?? 1) : 0;
      anims.current.forEach((a) => a.cancel());
      const duration = (w / Math.abs(speed)) * 1000;
      const keyframes = speed > 0 ? [{ transform: "translateX(0)" }, { transform: `translateX(${-w}px)` }] : [{ transform: `translateX(${-w}px)` }, { transform: "translateX(0)" }];
      anims.current = [...tracks.current].map((t) => {
        const a = t.animate(keyframes, { duration, iterations: Infinity });
        a.currentTime = (progress % 1) * duration;
        if (!visible.current) a.pause();
        return a;
      });
      applyRate();
    };
    build();
    const ro = new ResizeObserver(build);
    ro.observe(el);
    return () => {
      ro.disconnect();
      anims.current.forEach((a) => a.cancel());
      anims.current = [];
    };
  }, [speed, reduce, applyRate]);

  // stop when off screen. Watch the row's frame, not the moving copy, which slides out of view by design.
  useEffect(() => {
    const frame = copyRef.current?.parentElement?.parentElement;
    if (!frame) return;
    const io = new IntersectionObserver(([e]) => {
      visible.current = e.isIntersecting;
      for (const a of anims.current) (e.isIntersecting ? a.play() : a.pause());
    }, { rootMargin: "100px" });
    io.observe(frame);
    return () => io.disconnect();
  }, []);

  // page scroll speeds it up and sets the direction; this only runs while the page is scrolling
  useEffect(
    () =>
      boost.on("change", (b) => {
        if (b < -0.05) dir.current = -1;
        else if (b > 0.05) dir.current = 1;
        applyRate();
      }),
    [boost, applyRate],
  );

  return {
    bind,
    // the skew is drawn by JavaScript every scroll frame, so phones and lite mode skip it
    skewX: reduce || isLowPower() ? 0 : skewX,
    copyRef,
    slow: (on: boolean) => {
      paceAnim.current?.stop();
      paceAnim.current = animate(pace.current, on ? 0.2 : 1, {
        duration: 0.6,
        ease: "easeOut",
        onUpdate: (v) => {
          pace.current = v;
          applyRate();
        },
      });
    },
  };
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

/**
 * "Text generate" reveal for statement paragraphs: when the text scrolls into view, each word
 * fades in from a blur, one after another, arriving in brand blue and settling to white.
 * The gap between words adapts so any length finishes in about `total` seconds.
 */
export function ScrollText({ text, className = "", total = 2.4, blur = true }: { text: string; className?: string; total?: number; blur?: boolean }) {
  const [scope, animateWords] = useAnimate();
  const inView = useInView(scope, { once: true, margin: "-15% 0px" });
  const reduce = useReducedMotion();
  const words = text.split(/\s+/).filter(Boolean);
  // a blur on every word is repainted each frame of the reveal, which phones can't keep up with
  const [soft] = useState(() => blur && !isLowPower());

  useEffect(() => {
    if (!inView) return;
    if (reduce) {
      animateWords("span", { opacity: 1, filter: "blur(0px)", color: "#ffffff" }, { duration: 0.3 });
      return;
    }
    const gap = Math.min(0.2, Math.max(0.03, (total - 0.8) / words.length));
    animateWords("span", soft ? { opacity: 1, filter: "blur(0px)", y: 0 } : { opacity: 1, y: 0 }, { duration: 0.8, delay: stagger(gap), ease: [0.22, 1, 0.36, 1] });
    // the blue tint lingers a little longer than the blur, then settles to white
    animateWords("span", { color: "#ffffff" }, { duration: 1.2, delay: stagger(gap, { startDelay: 0.3 }) });
  }, [inView, reduce, animateWords, total, words.length, soft]);

  return (
    <p ref={scope} className={className} aria-label={text}>
      {words.map((w, i) => (
        <motion.span
          key={i}
          aria-hidden
          className="me-[0.28em] inline-block"
          style={{ opacity: 0, filter: soft ? "blur(10px)" : "none", y: 6, color: "#4cb8ff" }}
        >
          {w}
        </motion.span>
      ))}
    </p>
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
