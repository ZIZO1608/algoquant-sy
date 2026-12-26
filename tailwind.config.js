const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // the values are in src/index.css (:root): each site's admin has its own set
        ink: { DEFAULT: v("ink"), 2: v("ink-2"), 3: v("ink-3"), line: v("ink-line") },
        aq: { DEFAULT: v("aq"), light: v("aq-light"), soft: v("aq-soft"), strong: v("aq-strong"), deep: v("aq-deep"), navy: v("aq-navy") },
        mute: v("mute"),
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', "system-ui", "sans-serif"],
        ar: ['"IBM Plex Sans Arabic"', "system-ui", "sans-serif"],
        arhead: ['"IBM Plex Sans Arabic"', "system-ui", "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "monospace"],
      },
      // small motion used as utility classes (the rest is in src/index.css): overlays (menus, chat panel) fade in, the chat typing dots and the home page's price strip
      keyframes: {
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        // the price strip: its two copies move by one copy
        strip: { to: { transform: "translateX(-50%)" } },
        typing: { "0%, 100%": { opacity: "0.25" }, "50%": { opacity: "1" } },
        "msg-in": { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        "pop-in": { from: { opacity: "0", transform: "translateY(-8px) scale(0.98)" }, to: { opacity: "1", transform: "none" } },
      },
      animation: {
        "fade-in": "fade-in 120ms ease-out",
        strip: "strip 60s linear infinite",
        typing: "typing 1s ease-in-out infinite",
        "msg-in": "msg-in 220ms ease-out both",
        "pop-in": "pop-in 180ms cubic-bezier(0.2, 0.7, 0.2, 1) both",
      },
    },
  },
  plugins: [],
};
