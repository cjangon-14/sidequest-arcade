// theme-init.js sets the starting theme; this handles changes after that.
export const getTheme = () => document.documentElement.dataset.theme;

export function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    // Stored as a plain string because theme-init.js reads it before modules load.
    localStorage.setItem("sidequest:theme", theme);
  } catch { /* storage blocked: applies to this page only */ }
  document.dispatchEvent(new CustomEvent("sidequest:theme", { detail: theme }));
}

export const toggleTheme = () => setTheme(getTheme() === "dark" ? "light" : "dark");
