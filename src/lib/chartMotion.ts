// How every candle chart on the site moves: candles grow out of their own middle from left to right when a chart
// opens, and the ones that aren't under the pointer step back. Shared so the canvas and SVG charts feel the same.

/** How long one candle takes to grow, and how long until the last one starts. */
const GROW_MS = 450;
const SWEEP_MS = 420;
export const ENTER_MS = GROW_MS + SWEEP_MS;
/** How visible the other candles stay while one is picked. */
export const DIMMED = 0.45;

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** When candle `i` of `n` starts growing, in ms. */
export const enterDelay = (i: number, n: number) => (i / Math.max(1, n - 1)) * SWEEP_MS;

const easeOut = (x: number) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x));

/** How far candle `i` of `n` has grown (0 to 1), `elapsed` ms after the chart opened. */
export const enterAt = (elapsed: number, i: number, n: number) => easeOut(Math.max(0, elapsed - enterDelay(i, n)) / GROW_MS);

/** One frame of the dimming, from `now` towards `target`; lands exactly on it so a chart can stop drawing. */
export const dimStep = (now: number, target: number) => (Math.abs(target - now) < 0.02 ? target : now + (target - now) * 0.25);

/** A candle's own move, from its open to its close, in percent. */
export const candlePct = (o: number, c: number) => (o ? ((c - o) / o) * 100 : 0);
export const fmtPct = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}%`;
