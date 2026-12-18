/** Whether a popup (a modal <dialog>) is open. The page's own keyboard and
 * swipe controls stand down while one is, so typing or scrolling in it
 * doesn't move the page behind it. */
export const dialogOpen = (): boolean =>
  typeof document !== "undefined" && document.querySelector("dialog[open]") !== null;
