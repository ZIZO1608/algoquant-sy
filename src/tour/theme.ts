import type { TourConfig } from "./site-tour";

/** The colours of the page (src/index.css), so the tour follows each admin's look. */
export const theme: TourConfig["theme"] = {
  accent: "rgb(var(--aq-strong))", // aq.strong, same as .btn-primary
  surface: "rgb(var(--ink-3))", // ink.3
  soft: "rgb(var(--ink-line))", // ink.line
  text: "#ffffff",
  muted: "rgb(var(--mute))", // mute
  radius: "14px",
  mode: "dark",
};
