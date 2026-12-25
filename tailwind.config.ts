import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: "#0F294A",
          "navy-light": "#1B3B65",
          royal: "#1D4ED8",
          "royal-hover": "#1E40AF",
          sky: "#0EA5E9",
          red: "#DC2626",
          yellow: "#FACC15",
          "yellow-dark": "#EAB308",
          emerald: "#059669",
          amber: "#D97706",
          canvas: "#F4F6FA",
        },
      },
      fontFamily: {
        sans: ["var(--font-plus-jakarta)", "Plus Jakarta Sans", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(15, 41, 74, 0.05), 0 1px 3px rgba(15, 41, 74, 0.04)",
        nav: "0 -4px 16px rgba(15, 41, 74, 0.06)",
      },
    },
  },
  plugins: [],
};

export default config;
