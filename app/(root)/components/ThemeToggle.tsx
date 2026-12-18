"use client";

import { useEffect } from "react";
import { Moon, Sun } from "lucide-react";
import { THEME_STORAGE_KEY as STORAGE_KEY } from "@/lib/theme";

const setDark = (dark: boolean) => document.documentElement.classList.toggle("dark", dark);

/**
 * The light/dark switch: a moon in light mode, a sun in dark (shown by CSS,
 * so it's right from the first paint). The choice is remembered; until one is
 * made, the page keeps following the device's setting as it changes.
 */
const ThemeToggle = ({ className = "", size = 20 }: { className?: string; size?: number }) => {
  useEffect(() => {
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      try {
        if (localStorage.getItem(STORAGE_KEY)) return;
      } catch {}
      setDark(system.matches);
    };
    system.addEventListener("change", onChange);
    return () => system.removeEventListener("change", onChange);
  }, []);

  const toggle = () => {
    const dark = !document.documentElement.classList.contains("dark");
    try {
      localStorage.setItem(STORAGE_KEY, dark ? "dark" : "light");
    } catch {}
    // A soft crossfade between the two, where the browser can do one.
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reducedMotion && document.startViewTransition) {
      document.startViewTransition(() => setDark(dark));
    } else {
      setDark(dark);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Switch between light and dark mode"
      title="Light / dark"
      className={`cursor-pointer p-2.5 text-black ${className}`}
    >
      <Moon size={size} strokeWidth={2.25} aria-hidden="true" className="block dark:hidden" />
      <Sun size={size} strokeWidth={2.25} aria-hidden="true" className="hidden dark:block" />
    </button>
  );
};

export default ThemeToggle;
