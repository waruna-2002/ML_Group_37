/** @type {import('tailwindcss').Config} */

// Map a CSS variable holding RGB channels to a colour that supports opacity
const token = (name) => `rgb(var(--${name}-rgb) / <alpha-value>)`;

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        page: token("bg-page"),
        sidebar: token("bg-sidebar"),
        card: token("bg-card"),
        line: token("border-card"),
        ink: token("text-primary"),
        muted: token("text-secondary"),
        navbg: token("nav-active-bg"),
        navtext: token("nav-active-text"),
        brand: token("accent-primary"),
        "brand-hover": token("accent-primary-hover"),
        healthy: token("accent-healthy"),
        "healthy-hover": token("accent-healthy-hover"),
        coral: token("accent-coral"),
        defect: token("accent-defect"),
        warn: token("accent-warn"),
      },
      keyframes: {
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(10px) scale(0.99)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        splashSweep: {
          "0%": { width: "0%" },
          "100%": { width: "100%" },
        },
        slowSpin: {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
      },
      animation: {
        "fade-up": "fadeUp 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards",
        "splash-sweep": "splashSweep 1.05s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        "slow-spin": "slowSpin 10s linear infinite",
      },
    },
  },
  plugins: [],
};
