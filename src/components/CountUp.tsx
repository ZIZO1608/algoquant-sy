import { useEffect, useRef } from "react";
import { reducedMotion } from "../lib/chartMotion";

const MS = 1100;

/** Text with a number in it ("300+ markets", "$48.2k"): the number counts up once, when it comes into view. */
export function CountUp({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const done = useRef(false);

  useEffect(() => {
    const node = ref.current?.firstChild;
    // a change of language: the clean-up below has just put the old text back
    if (node) node.nodeValue = text;
    const found = text.match(/\d[\d,]*(?:\.\d+)?/);
    if (!node || !found || done.current || reducedMotion() || typeof IntersectionObserver === "undefined") return;
    const [num] = found;
    const end = Number(num.replace(/,/g, ""));
    const decimals = num.split(".")[1]?.length ?? 0;
    const write = (v: number) => {
      const n = v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: num.includes(",") });
      node.nodeValue = text.replace(num, () => n);
    };
    let raf = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        done.current = true;
        const start = performance.now();
        const frame = (now: number) => {
          const x = Math.min(1, Math.max(0, now - start) / MS);
          if (x < 1) {
            write(end * (1 - (1 - x) ** 4));
            raf = requestAnimationFrame(frame);
          } else node.nodeValue = text;
        };
        raf = requestAnimationFrame(frame);
      },
      { threshold: 0.6 },
    );
    io.observe(ref.current!);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      node.nodeValue = text;
    };
  }, [text]);

  return <span ref={ref} className="tabular-nums">{text}</span>;
}
