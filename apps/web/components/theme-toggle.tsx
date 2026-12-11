"use client";

import { useEffect, useState } from "react";
import { MoonIcon, SunIcon } from "./icons";

export const THEME_KEY = "logbeam-theme";

/** Runs before first paint (see layout) so a saved choice never flashes the wrong theme. */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

type Theme = "light" | "dark";

/** Fired on window when the theme is changed from somewhere other than the toggle (the command palette). */
const THEME_EVENT = "logbeam:theme";

const currentTheme = (): Theme => (getComputedStyle(document.documentElement).colorScheme.includes("dark") ? "dark" : "light");

/** Sets and remembers the theme. */
export function applyTheme(next: Theme) {
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // Private browsing: the choice just lasts for this page.
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** Flips light and dark. */
export function toggleTheme() {
  applyTheme(currentTheme() === "dark" ? "light" : "dark");
}

/** Switches between light and dark. Without a saved choice the page follows the system setting. */
export function ThemeToggle({ quiet = false }: { /** A borderless icon button, for the sidebar. Otherwise a top-bar tile (`.bar-btn`). */ quiet?: boolean }) {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    const read = () => setTheme(currentTheme());
    read();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", read);
    window.addEventListener(THEME_EVENT, read);
    return () => {
      mq.removeEventListener("change", read);
      window.removeEventListener(THEME_EVENT, read);
    };
  }, []);

  function toggle() {
    applyTheme(theme === "dark" ? "light" : "dark");
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      title={theme === "dark" ? "Light theme" : "Dark theme"}
      className={quiet ? "icon-btn" : "bar-btn"}
    >
      {theme === "dark" ? <SunIcon /> : theme === "light" ? <MoonIcon /> : <span className="size-4" />}
    </button>
  );
}
