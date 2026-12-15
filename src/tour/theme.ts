import type { TourConfig } from "./site-tour";

/** Brand colours from tailwind.config.js: the primary button blue on the ink cards. */
export const theme: TourConfig["theme"] = {
  accent: "#0670d0", // aq.strong, same as .btn-primary
  surface: "#0d1a31", // ink.3
  soft: "#1b3456", // ink.line
  text: "#ffffff",
  muted: "#8ea6c7", // mute
  radius: "14px",
  mode: "dark",
};
