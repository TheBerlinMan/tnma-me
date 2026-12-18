/** Where a chosen theme is remembered ("light" or "dark"). Until there is
 * one, the page follows the device's setting. */
export const THEME_STORAGE_KEY = "theme";

/**
 * Run before the page first paints (app/layout.tsx puts it in <head>), so it
 * never flashes the wrong theme: the remembered choice, or the device's. Dark
 * mode is the "dark" class on <html> (see globals.css).
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");var d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d)}catch(e){}`;
