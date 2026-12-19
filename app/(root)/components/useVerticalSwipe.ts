"use client";

import { useEffect, useRef } from "react";
import { dialogOpen } from "@/lib/dialog-open";

// How far a swipe has to travel before it counts, in pixels of scroll.
const THRESHOLD = 60;
// After a switch, nothing else can switch for this long: a single swipe's
// speed wobbles while the fingers are still moving, and that wobble used to
// pass for a new swipe and skip a second section. Its events are swallowed.
const LOCK_MS = 450;
// A swipe is over once the scroll events (including the trackpad's coasting
// after the fingers lift) have stopped for this long.
const QUIET_MS = 200;
// A new swipe can start before the last one's coasting has stopped, with no
// pause in between: the events just pick up speed again. Coasting only ever
// slows, so speeding up from its slowest by this much (3x, and at least
// SURGE_MIN px) means fingers are moving again.
const SURGE_FACTOR = 3;
const SURGE_MIN = 20;

/** Whether something under the pointer (or the page) would scroll this way. */
function scrollsInside(target: EventTarget | null, dy: number): boolean {
  for (let el = target instanceof Element ? target : null; el && el !== document.body; el = el.parentElement) {
    const { overflowY } = getComputedStyle(el);
    if (!/(auto|scroll)/.test(overflowY) || el.scrollHeight <= el.clientHeight + 1) continue;
    if (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
  }
  const page = document.scrollingElement;
  if (!page) return false;
  return dy > 0 ? page.scrollTop + window.innerHeight < page.scrollHeight - 1 : page.scrollTop > 0;
}

/**
 * Calls `onSwipe(1)` for a swipe up on a trackpad (or the wheel turned
 * towards you) and `onSwipe(-1)` for a swipe down: once per gesture, however
 * many scroll events it sends. The down and up arrow keys do the same
 * (down for 1, up for -1), once per press. Anything that can scroll that way
 * (a long message, the page on a short window) scrolls instead.
 */
export function useVerticalSwipe(onSwipe: (direction: 1 | -1) => void) {
  const onSwipeRef = useRef(onSwipe);
  onSwipeRef.current = onSwipe;

  useEffect(() => {
    let travelled = 0;
    // The direction this gesture already switched in (0 if it hasn't yet).
    let handled: 0 | 1 | -1 = 0;
    // Since the lock ended: the fastest event, and the slowest once it began
    // coasting (fallen to half the fastest).
    let peak = 0;
    let floor = Infinity;
    // When the last switch happened (for LOCK_MS).
    let switchedAt = 0;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    // Trackpad swiping is for the desktop layout only (Tailwind's md and up);
    // on the mobile layout the wheel just scrolls the page.
    const desktop = window.matchMedia("(min-width: 768px)");

    const endSoon = () => {
      clearTimeout(quiet);
      quiet = setTimeout(() => {
        travelled = 0;
        handled = 0;
      }, QUIET_MS);
    };

    const onWheel = (e: WheelEvent) => {
      // Pinch-zoom arrives as a wheel event with ctrlKey; sideways swipes
      // belong to the grids; with a popup open, scrolling is the popup's.
      if (!desktop.matches || e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || dialogOpen()) return;
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY; // lines → px
      const speed = Math.abs(dy);
      const direction = dy > 0 ? 1 : -1;

      if (handled) {
        if (e.timeStamp - switchedAt < LOCK_MS) {
          // Too soon after the switch to be a new swipe: swallow it, and
          // only start watching the coasting's speed once the lock is over.
          e.preventDefault();
          endSoon();
          return;
        }
        const fresh =
          direction !== handled ||
          (floor < Infinity && speed >= Math.max(floor * SURGE_FACTOR, floor + SURGE_MIN));
        if (!fresh) {
          // Still this swipe's coasting: swallow it, so it doesn't scroll
          // whatever has just rolled in under the pointer.
          e.preventDefault();
          endSoon();
          peak = Math.max(peak, speed);
          if (speed <= peak / 2) floor = Math.min(floor, speed);
          return;
        }
        handled = 0;
        travelled = 0;
      }

      if (scrollsInside(e.target, dy)) {
        travelled = 0;
        return;
      }
      e.preventDefault();
      endSoon();

      // Turning back before it counted starts over in the new direction.
      if (Math.sign(travelled) === -direction) travelled = 0;
      travelled += dy;
      if (Math.abs(travelled) >= THRESHOLD) {
        handled = direction;
        peak = 0;
        floor = Infinity;
        switchedAt = e.timeStamp;
        onSwipeRef.current(direction);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      // Holding the key down shouldn't race through every section, and
      // modified arrows (selecting text, jumping to the top) keep their job.
      if (e.repeat || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]") || dialogOpen()) return;
      const dy = e.key === "ArrowDown" ? 1 : -1;
      if (scrollsInside(target, dy)) return;
      e.preventDefault();
      onSwipeRef.current(dy);
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      clearTimeout(quiet);
    };
  }, []);
}
