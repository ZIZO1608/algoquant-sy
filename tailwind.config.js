/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "#050b18", 2: "#081f3b", 3: "#0d1a31", line: "#1b3456" },
        aq: { DEFAULT: "#089bfb", light: "#4cb8ff", soft: "#77c7fa", deep: "#0566c4", navy: "#10407a" },
        mute: "#8ea6c7",
      },
      fontFamily: {
        // Montserrat first everywhere: it has no Arabic letters, so Arabic falls through to Readex Pro / Alexandria,
        // while Latin text and digits keep the same look on Arabic pages
        sans: ["Montserrat Variable", "Readex Pro Variable", "system-ui", "sans-serif"],
        ar: ["Montserrat Variable", "Readex Pro Variable", "sans-serif"],
        arhead: ["Montserrat Variable", "Alexandria Variable", "sans-serif"],
      },
      keyframes: {
        marquee: { from: { transform: "translateX(0)" }, to: { transform: "translateX(-50%)" } },
      },
      animation: { marquee: "marquee 40s linear infinite" },
    },
  },
  plugins: [],
};
