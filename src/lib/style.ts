import { useSyncExternalStore } from "react";
import type { LabTf, Tf } from "../content/indicators";
import { l, type L } from "./i18n";

/**
 * What kind of trader the visitor is. One choice for the whole site: every list of buy and sell follows it, so a market
 * never shows two answers at once. Day trading unless they pick the other; remembered on this device.
 */
export type Style = "day" | "swing";
export const STYLES: Style[] = ["day", "swing"];
export const STYLE_NAME: Record<Style, L> = { day: l("Day trader", "متداول يومي"), swing: l("Long-term", "طويل الأمد") };
/** The charts each style is worked out from. The same as MODES in server/signals.mjs. */
export const STYLE_TFS: Record<Style, Tf[]> = { day: ["H1"], swing: ["H4", "D1"] };
/** In the Indicator Lab a day trader also has the fast charts. */
export const STYLE_LAB_TFS: Record<Style, LabTf[]> = { day: ["M5", "M30", "H1"], swing: ["H4", "D1"] };
export const styleOf = (tf: LabTf): Style => (tf === "H4" || tf === "D1" ? "swing" : "day");
/** How long a trade is followed at most. The same as LIFE in server/signals.mjs. */
export const HOLD: Record<Tf, L> = { H1: l("within a day", "خلال يوم"), H4: l("up to a week", "لحد أسبوع"), D1: l("up to a month", "لحد شهر") };
export const CHART: Record<Tf, L> = { H1: l("1-hour chart", "شارت الساعة"), H4: l("4-hour chart", "شارت 4 ساعات"), D1: l("daily chart", "شارت اليوم") };

const KEY = "aq_style";
let style: Style | null = null;
const listeners = new Set<() => void>();
export const getStyle = (): Style => {
  if (!style) {
    try {
      style = localStorage.getItem(KEY) === "swing" ? "swing" : "day";
    } catch {
      style = "day";
    }
  }
  return style;
};
export function setStyle(next: Style) {
  if (next === getStyle()) return;
  style = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* storage blocked: the choice lasts until the page closes */
  }
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
export const useStyle = () => useSyncExternalStore(subscribe, getStyle, (): Style => "day");
