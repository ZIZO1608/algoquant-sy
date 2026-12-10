// Small interface sounds, made with Web Audio (no audio files to download).
// On by default, quiet, and off for visitors who ask for reduced motion or are on lite mode.
// Visitors can switch them off from the header; the choice is remembered.
import { useSyncExternalStore } from "react";
import { isLite } from "./perf";

export type SoundName = "tap" | "hover" | "toggle" | "send" | "receive" | "success" | "error" | "buy" | "sell" | "win" | "loss";

const KEY = "aq_sound";
const VOLUME = 0.5;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const listeners = new Set<() => void>();

function defaultOn() {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || isLite()) return false;
  return true;
}
let enabled = (() => {
  try {
    const v = localStorage.getItem(KEY);
    return v === null ? defaultOn() : v === "on";
  } catch {
    return defaultOn();
  }
})();

export const soundOn = () => enabled;
export function setSound(on: boolean) {
  if (!on) play("toggle");
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* private mode */
  }
  listeners.forEach((f) => f());
  if (on) play("toggle");
}
export function useSoundOn() {
  return useSyncExternalStore(
    (f) => (listeners.add(f), () => listeners.delete(f)),
    () => enabled,
    () => false,
  );
}

function audio() {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  // iPhone: mix with music and respect the silent switch
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  if (nav.audioSession) nav.audioSession.type = "ambient";
  ctx = new AC();
  const soften = ctx.createBiquadFilter();
  soften.type = "lowpass";
  soften.frequency.value = 5200;
  master = ctx.createGain();
  master.gain.value = VOLUME;
  master.connect(soften).connect(ctx.destination);
  return ctx;
}

/** One short note: frequency glide from f1 to f2, quick attack, smooth decay. */
function note(f1: number, f2: number, at: number, dur: number, gain: number, type: OscillatorType = "sine") {
  const a = ctx!;
  const t = a.currentTime + at;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f1, t);
  if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master!);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

const SOUNDS: Record<SoundName, () => void> = {
  tap: () => note(1250, 720, 0, 0.05, 0.05, "triangle"),
  hover: () => note(2100, 2100, 0, 0.022, 0.008),
  toggle: () => (note(660, 660, 0, 0.07, 0.05), note(990, 990, 0.06, 0.09, 0.05)),
  send: () => note(420, 980, 0, 0.13, 0.045),
  receive: () => (note(1047, 1047, 0, 0.12, 0.04), note(1319, 1319, 0.08, 0.16, 0.035)),
  success: () => [523, 659, 784, 1047].forEach((f, i) => note(f, f, i * 0.075, 0.22, 0.045)),
  error: () => (note(330, 250, 0, 0.16, 0.05, "triangle"), note(250, 200, 0.12, 0.18, 0.04, "triangle")),
  buy: () => (note(660, 660, 0, 0.07, 0.05), note(880, 880, 0.06, 0.12, 0.05)),
  sell: () => (note(880, 880, 0, 0.07, 0.05), note(660, 660, 0.06, 0.12, 0.05)),
  win: () => [784, 988, 1319].forEach((f, i) => note(f, f, i * 0.07, 0.2, 0.045)),
  loss: () => (note(392, 392, 0, 0.12, 0.045), note(311, 311, 0.1, 0.2, 0.04)),
};

let last = 0;
export function play(name: SoundName) {
  if (!enabled || typeof window === "undefined") return;
  const now = performance.now();
  if (name === "hover" && now - last < 90) return;
  last = now;
  const a = audio();
  if (!a) return;
  if (a.state === "suspended") a.resume().catch(() => {});
  try {
    SOUNDS[name]();
  } catch {
    /* audio not available */
  }
}

/**
 * Plays a tap on every button and link, and a faint tick when the mouse moves onto a button.
 * An element can choose its own sound with data-sound="send" (or "none" for silence).
 */
export function installSounds() {
  if (typeof window === "undefined" || (window as unknown as { __aqSound?: boolean }).__aqSound) return;
  (window as unknown as { __aqSound?: boolean }).__aqSound = true;
  const target = (e: Event) => (e.target as Element | null)?.closest?.<HTMLElement>("a,button,[role=button],summary,label[for],select");
  document.addEventListener(
    "pointerdown",
    (e) => {
      const el = target(e);
      if (!el || (el as HTMLButtonElement).disabled) return;
      const s = el.closest<HTMLElement>("[data-sound]")?.dataset.sound;
      if (s === "none") return;
      play((s as SoundName) || "tap");
    },
    { capture: true, passive: true },
  );
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  document.addEventListener(
    "mouseover",
    (e) => {
      const el = (e.target as Element | null)?.closest?.(".btn-primary,.btn-ghost,.btn");
      if (!el || el.contains(e.relatedTarget as Node | null)) return;
      play("hover");
    },
    { passive: true },
  );
}
