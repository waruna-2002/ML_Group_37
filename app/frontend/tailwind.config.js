/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        fern: {
          950: "#0A1412",
          900: "#17322E",
          850: "#132623",
          800: "#27524B",
          600: "#4D7B73",
          400: "#8FB8AE",
          100: "#DCEBE6",
          50: "#EFF6F3",
        },
        tomato: "#E05A47",
        harvest: "#D99B26",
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
