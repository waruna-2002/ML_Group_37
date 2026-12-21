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
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        cardIn: {
          "0%": { opacity: "0", transform: "translateY(14px) scale(0.985)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        modalIn: {
          "0%": { opacity: "0", transform: "translateY(8px) scale(0.96)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        popIn: {
          "0%": { opacity: "0", transform: "scale(0.88)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        scanSweep: {
          "0%": { top: "4%", opacity: "0" },
          "12%": { opacity: "0.9" },
          "88%": { opacity: "0.9" },
          "100%": { top: "94%", opacity: "0" },
        },
        pulseRing: {
          "0%": { transform: "scale(0.8)", opacity: "0.75" },
          "100%": { transform: "scale(2.2)", opacity: "0" },
        },
        vtitleIn: {
          "0%": { opacity: "0", transform: "translateY(-42vh)" },
          "70%": { opacity: "1", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        vtitleOut: {
          "0%": { opacity: "1", transform: "translateY(0)" },
          "100%": { opacity: "0", transform: "translateY(42vh)" },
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
        "fade-up": "fadeUp 0.34s cubic-bezier(0.16, 1, 0.3, 1) both",
        "card-in": "cardIn 0.44s cubic-bezier(0.16, 1, 0.3, 1) both",
        "modal-in": "modalIn 0.24s cubic-bezier(0.16, 1, 0.3, 1) both",
        "pop-in": "popIn 0.26s cubic-bezier(0.16, 1, 0.3, 1) both",
        "scan-sweep": "scanSweep 2.2s ease-in-out infinite",
        "pulse-ring": "pulseRing 1.8s cubic-bezier(0, 0, 0.2, 1) infinite",
        "vtitle-in": "vtitleIn 0.56s cubic-bezier(0.16, 1, 0.3, 1) both",
        "vtitle-out": "vtitleOut 0.42s cubic-bezier(0.4, 0, 1, 1) both",
        "splash-sweep": "splashSweep 1.05s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        "slow-spin": "slowSpin 10s linear infinite",
      },
    },
  },
  plugins: [],
};
