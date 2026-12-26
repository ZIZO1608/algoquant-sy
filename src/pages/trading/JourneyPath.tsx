import { useRef } from "react";
import { useScrollProgress } from "../../lib/scrollProgress";

// A chart line that draws itself through the steps of "Your path" while the visitor scrolls. Decoration: it shows no
// real price, and it goes down as well as up on purpose.

/** x and y in percent of the box. The line passes through every step's marker. */
const LINE: [number, number][] = [
  [0, 86], [3, 80], [8, 70], [12, 78], [17, 58], [22, 66], [27, 54], [32, 62], [38, 44], [43, 56], [50, 40],
  [55, 50], [60, 36], [65, 46], [73, 28], [78, 40], [84, 26], [90, 34], [97, 14], [100, 12],
];
const STEPS = [3, 27, 50, 73, 97];

const yAt = (x: number) => {
  const i = Math.max(1, LINE.findIndex(([px]) => px >= x));
  const [x0, y0] = LINE[i - 1];
  const [x1, y1] = LINE[i];
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
};
const points = LINE.map((p) => p.join(",")).join(" ");
const moveHead = (el: HTMLElement, p: number) => el.style.setProperty("--y", `${yAt(p * 100).toFixed(2)}%`);

export function JourneyPath() {
  const ref = useRef<HTMLDivElement>(null);
  useScrollProgress(ref, moveHead);
  return (
    // on Arabic pages the line runs from the right, like the steps under it
    <div ref={ref} aria-hidden className="journey-path relative mb-8 h-28 rtl:-scale-x-100 sm:h-40">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <polyline points={points} fill="none" stroke="#1b3456" strokeWidth="1.5" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
      </svg>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="journey-drawn absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="journey-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#089bfb" stopOpacity="0.28" />
            <stop offset="1" stopColor="#089bfb" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={`0,100 ${points} 100,100`} fill="url(#journey-fill)" />
        <polyline points={points} fill="none" stroke="#4cb8ff" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {STEPS.map((x, i) => (
        <span key={x} className="journey-step num" style={{ left: `${x}%`, top: `${yAt(x)}%`, "--at": x / 100 } as React.CSSProperties}>
          <span className="rtl:-scale-x-100">{i + 1}</span>
        </span>
      ))}
      <span className="journey-head" />
    </div>
  );
}
