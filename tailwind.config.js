/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        terracotta: { 400: "#d9825f", 500: "#c4623c", 600: "#a64d2b" },
        saffron: { 400: "#ffb347", 500: "#f59e0b" },
        gully: { 900: "#10201a", 800: "#16302a", 700: "#1d4036" },
        usdc: { 500: "#2775ca", 600: "#1f62ab" },
        sand: { 50: "#fbf6ee", 100: "#f4ead9", 200: "#e8d6b8" },
      },
      fontFamily: {
        sans: ["Inter", "Noto Sans", "Noto Sans Devanagari", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
