// Light / dark mode: a "dark" class on <html>, remembered in localStorage.
// (index.html sets it before the first paint, so there is no white flash.)

import { useEffect, useState } from "react";

export function useTheme() {
  const [theme, setTheme] = useState(() => (document.documentElement.classList.contains("dark") ? "dark" : "light"));

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("inboxiq-theme", theme);
  }, [theme]);

  return { theme, toggle: () => setTheme((t) => (t === "dark" ? "light" : "dark")) };
}
