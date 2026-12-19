/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: "#060911",
          900: "#0b101d",
          800: "#11182b",
          700: "#1a243d",
        },
      },
    },
  },
  plugins: [],
};
