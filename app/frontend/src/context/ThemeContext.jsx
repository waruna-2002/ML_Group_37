import React, { createContext, useContext, useEffect, useState } from "react";

// Context managing Dark AI Vision Studio default theme and Light Mode toggle
const ThemeContext = createContext({
  dark: true,
  toggleTheme: () => {},
});

export function ThemeProvider({ children }) {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem("tomatovision_theme");
    return saved ? saved === "dark" : true;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add("dark");
      localStorage.setItem("tomatovision_theme", "dark");
    } else {
      root.classList.remove("dark");
      localStorage.setItem("tomatovision_theme", "light");
    }
  }, [dark]);

  const toggleTheme = () => setDark((prev) => !prev);

  return (
    <ThemeContext.Provider value={{ dark, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
