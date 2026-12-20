import { useSyncExternalStore } from "react";

// Short, quiet interface sounds made with Web Audio (no files to download). They only play after something the
// visitor did or asked for, never while browsing, and one switch turns them off.
type Sound = "save" | "remove" | "success" | "alert" | "open";
/** [frequency Hz, start s, length s] */
const NOTES: Record<Sound, [number, number, number][]> = {
  save: [[660, 0, 0.07], [990, 0.06, 0.1]],
  remove: [[520, 0, 0.07], [390, 0.06, 0.09]],
  success: [[523, 0, 0.1], [659, 0.09, 0.1], [784, 0.18, 0.2]],
  alert: [[880, 0, 0.12], [1175, 0.14, 0.2]],
  open: [[740, 0, 0.05]],
};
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
  if (!on || document.visibilityState !== "visible") return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const t0 = ctx.currentTime + 0.01;
    for (const [f, at, len] of NOTES[name]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(0.05, t0 + at + 0.012);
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
