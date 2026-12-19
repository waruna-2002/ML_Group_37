/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        carbon: {
          950: "#09090b",
          900: "#111114",
          850: "#16161a",
          800: "#1c1c22",
        },
      },
      keyframes: {
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(12px) scale(0.985)" },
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
        "fade-up": "fadeUp 0.48s cubic-bezier(0.16, 1, 0.3, 1) forwards",
        "splash-sweep": "splashSweep 1.05s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        "slow-spin": "slowSpin 10s linear infinite",
      },
    },
  },
  plugins: [],
};
