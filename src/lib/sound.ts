import { useEffect, useSyncExternalStore } from "react";

// Short, quiet interface sounds made with Web Audio (no files to download). Nothing plays before the visitor's first
// click or key (browsers don't allow it either), and one switch in the footer turns them all off.
type Tone = "save" | "remove" | "success" | "alert" | "open" | "hover" | "type";
type Sound = Tone | "page";
/** [frequency Hz, start s, length s] */
const NOTES: Record<Tone, [number, number, number][]> = {
  save: [[660, 0, 0.07], [990, 0.06, 0.1]],
  remove: [[520, 0, 0.07], [390, 0.06, 0.09]],
  success: [[523, 0, 0.1], [659, 0.09, 0.1], [784, 0.18, 0.2]],
  alert: [[880, 0, 0.12], [1175, 0.14, 0.2]],
  open: [[740, 0, 0.05]],
  hover: [[1250, 0, 0.03]],
  type: [[1900, 0, 0.018]],
};
/** The ones heard often are much quieter than the 0.05 of the others. */
const VOLUME: Partial<Record<Tone, number>> = { hover: 0.008, type: 0.009 };

/** The curtain between pages: a soft breath of air, noise through a filter that opens and closes. */
let noise: AudioBuffer | null = null;
function breath(ac: AudioContext, t0: number) {
  if (!noise) {
    noise = ac.createBuffer(1, Math.round(ac.sampleRate * 0.5), ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ac.createBufferSource();
  const band = ac.createBiquadFilter();
  const g = ac.createGain();
  src.buffer = noise;
  band.type = "bandpass";
  band.Q.value = 0.9;
  band.frequency.setValueAtTime(350, t0);
  band.frequency.exponentialRampToValueAtTime(1500, t0 + 0.2);
  band.frequency.exponentialRampToValueAtTime(500, t0 + 0.42);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.035, t0 + 0.16);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
  src.connect(band).connect(g).connect(ac.destination);
  src.start(t0);
  src.stop(t0 + 0.48);
}
const KEY = "aq_sound";
const read = () => {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
};
let on = read();
let ctx: AudioContext | null = null;
const subs = new Set<() => void>();

export function play(name: Sound) {
  if (!on || document.visibilityState !== "visible" || navigator.userActivation?.hasBeenActive === false) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const t0 = ctx.currentTime + 0.01;
    if (name === "page") return breath(ctx, t0);
    for (const [f, at, len] of NOTES[name]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(VOLUME[name] ?? 0.05, t0 + at + Math.min(0.012, len / 3));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
      o.connect(g).connect(ctx.destination);
      o.start(t0 + at);
      o.stop(t0 + at + len + 0.02);
    }
  } catch {
    /* no audio on this device */
  }
}
export function setSound(v: boolean) {
  on = v;
  try {
    localStorage.setItem(KEY, v ? "on" : "off");
  } catch {
    /* storage blocked */
  }
  subs.forEach((f) => f());
  if (v) play("save");
}
export const useSound = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => on, () => true);

const HOVERS = ".btn-primary, .btn-ghost, .btn, .card-hover, a.card, .nav-u, .menu-in > a, .logo-link";
/** One quiet tick when the mouse comes onto a button, a card or a menu link. Mouse only, one listener for the page. */
export function useHoverSound() {
  useEffect(() => {
    let over: Element | null = null;
    let last = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const el = (e.target as Element | null)?.closest?.(HOVERS) ?? null;
      if (el === over) return;
      over = el;
      // crossing a row of cards quickly must not rattle
      if (!el || e.timeStamp - last < 90) return;
      last = e.timeStamp;
      play("hover");
    };
    document.addEventListener("pointerover", move, { passive: true });
    return () => document.removeEventListener("pointerover", move);
  }, []);
}
