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
        sans: ["Montserrat", "Readex Pro", "system-ui", "sans-serif"],
        ar: ["Readex Pro", "Montserrat", "sans-serif"],
        arhead: ["Alexandria", "Montserrat", "sans-serif"],
      },
      keyframes: {
        marquee: { from: { transform: "translateX(0)" }, to: { transform: "translateX(-50%)" } },
      },
      animation: { marquee: "marquee 40s linear infinite" },
    },
  },
  plugins: [],
};
