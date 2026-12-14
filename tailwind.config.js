/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        szz: {
          // Tier 1: Soft Stone Neutral + Forest Matcha (RGB channels for alpha modifiers)
          crust: "rgb(var(--szz-crust-rgb) / <alpha-value>)",
          mantle: "rgb(var(--szz-mantle-rgb) / <alpha-value>)",
          base: "rgb(var(--szz-base-rgb) / <alpha-value>)",
          surface: {
            DEFAULT: "rgb(var(--szz-surface-0-rgb) / <alpha-value>)",
            0: "rgb(var(--szz-surface-0-rgb) / <alpha-value>)",
            1: "rgb(var(--szz-surface-1-rgb) / <alpha-value>)",
            2: "rgb(var(--szz-surface-2-rgb) / <alpha-value>)",
          },
          overlay: {
            DEFAULT: "rgb(var(--szz-overlay-0-rgb) / <alpha-value>)",
            0: "rgb(var(--szz-overlay-0-rgb) / <alpha-value>)",
            1: "rgb(var(--szz-overlay-1-rgb) / <alpha-value>)",
            2: "rgb(var(--szz-overlay-2-rgb) / <alpha-value>)",
          },
          text: "rgb(var(--szz-text-rgb) / <alpha-value>)",
          subtext: {
            DEFAULT: "rgb(var(--szz-subtext-1-rgb) / <alpha-value>)",
            1: "rgb(var(--szz-subtext-1-rgb) / <alpha-value>)",
            0: "rgb(var(--szz-subtext-0-rgb) / <alpha-value>)",
          },
          matcha: "rgb(var(--szz-matcha-rgb) / <alpha-value>)",
          "matcha-text": "rgb(var(--szz-matcha-text-rgb) / <alpha-value>)",
          amber: "rgb(var(--szz-amber-rgb) / <alpha-value>)",
          "amber-text": "rgb(var(--szz-amber-text-rgb) / <alpha-value>)",
          berry: "rgb(var(--szz-berry-rgb) / <alpha-value>)",
          "berry-text": "rgb(var(--szz-berry-text-rgb) / <alpha-value>)",

          // Tier 2: Semantic Border Aliases
          border: "rgb(var(--szz-border-rgb) / <alpha-value>)",
          "border-active": "rgb(var(--szz-border-active-rgb) / <alpha-value>)",
        },
      },
      fontFamily: {
        pixel: ["'MonaS12'", "ui-monospace", "'D2Coding'", "Consolas", "monospace"],
        mono: ["ui-monospace", "'D2Coding'", "Consolas", "monospace"],
      },
      spacing: {
        sidebar: "72px",
        "sidebar-expanded": "260px",
      },
      zIndex: {
        60: "60",
      },
    },
  },
  plugins: [],
}
