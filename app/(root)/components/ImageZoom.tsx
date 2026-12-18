"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

// Opening an image in place, used by the landing carousel and the gallery
// grids: the image grows out of where it sits to fill its section (the whole
// image, as large as fits, centered on white), and shrinks back into place
// when clicked again or on Escape.

/** How long an image takes to grow out of (or shrink back into) its spot. */
const ZOOM_MS = 450;

type Rect = { left: number; top: number; width: number; height: number };

export type Zoom = {
  index: number;
  /** Where the image sits in the section (grows from / shrinks back to). */
  from: Rect;
  /** The whole image, fitted into the section. */
  to: Rect;
  phase: "opening" | "open" | "closing";
  /** Closing with its spot out of view (after swiping to another image):
   * it fades out where it is instead of shrinking off somewhere unseen. */
  fade?: boolean;
};

type ZoomOptions = {
  /** The section the image fills; also what positions are measured against. */
  containerRef: React.RefObject<HTMLElement | null>;
  /** The on-screen element showing an image (an img, or an element holding one). */
  sourceFor: (index: number) => HTMLElement | null;
  /** How many images there are (swiping wraps around from last to first). */
  count: number;
};

const imgOf = (el: HTMLElement | null) =>
  el instanceof HTMLImageElement ? el : el?.querySelector("img") ?? null;

export function useImageZoom({ containerRef, sourceFor, count }: ZoomOptions) {
  const [zoom, setZoom] = useState<Zoom | null>(null);
  // The latest sourceFor, without making the callbacks below change identity
  const sourceForRef = useRef(sourceFor);
  sourceForRef.current = sourceFor;

  const rectOf = useCallback(
    (el: HTMLElement | null): Rect => {
      const container = containerRef.current;
      if (!el || !container) return { left: 0, top: 0, width: 0, height: 0 };
      const r = el.getBoundingClientRect();
      const c = container.getBoundingClientRect();
      return { left: r.left - c.left, top: r.top - c.top, width: r.width, height: r.height };
    },
    [containerRef]
  );

  // An image of this shape (width / height), as large as fits, centered.
  const fit = useCallback(
    (ratio: number): Rect => {
      const areaW = containerRef.current?.clientWidth ?? 0;
      const areaH = containerRef.current?.clientHeight ?? 0;
      const width = Math.min(areaW, areaH * ratio);
      const height = width / ratio;
      return { left: (areaW - width) / 2, top: (areaH - height) / 2, width, height };
    },
    [containerRef]
  );

  // Fitted by the on-screen copy's shape (square until that has loaded; see
  // refit).
  const fitted = useCallback(
    (index: number): Rect => {
      const img = imgOf(sourceForRef.current(index));
      return fit(img && img.naturalWidth ? img.naturalWidth / img.naturalHeight : 1);
    },
    [fit]
  );

  /** The open image has loaded and turned out this shape: fit it to that
   * (an image swiped to may not have loaded on the page yet). */
  const refit = useCallback(
    (index: number, ratio: number) =>
      setZoom((z) => {
        if (!z || z.index !== index || z.phase === "closing") return z;
        const to = fit(ratio);
        return Math.abs(to.width - z.to.width) < 0.5 && Math.abs(to.height - z.to.height) < 0.5
          ? z
          : { ...z, to };
      }),
    [fit]
  );

  /** Swiping: show the next (1) or previous (-1) image in the open one's place. */
  const go = useCallback(
    (delta: 1 | -1) =>
      setZoom((z) => {
        if (!z || z.phase !== "open" || count < 2) return z;
        const index = (z.index + delta + count) % count;
        return { ...z, index, to: fitted(index) };
      }),
    [count, fitted]
  );

  const open = useCallback(
    (index: number) => {
      const from = rectOf(sourceForRef.current(index));
      setZoom({ index, from, to: fitted(index), phase: "opening" });
    },
    [rectOf, fitted]
  );

  const close = useCallback(() => {
    if (!zoom || zoom.phase === "closing") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setZoom(null);
      return;
    }
    const from = rectOf(sourceForRef.current(zoom.index));
    // Its spot is out of view (the carousel has moved on from it): fade.
    const areaW = containerRef.current?.clientWidth ?? 0;
    const areaH = containerRef.current?.clientHeight ?? 0;
    const fade =
      from.width === 0 ||
      from.left + from.width <= 0 ||
      from.left >= areaW ||
      from.top + from.height <= 0 ||
      from.top >= areaH;
    setZoom({ ...zoom, from, fade, phase: "closing" });
  }, [zoom, rectOf, containerRef]);

  // Finish closing once the shrink has had time to play. A timer, not the
  // end of the animation: an image whose size doesn't change (a carousel
  // image is already full height) never fires one, which left it stuck.
  useEffect(() => {
    if (zoom?.phase !== "closing") return;
    const id = setTimeout(() => setZoom(null), ZOOM_MS + 50);
    return () => clearTimeout(id);
  }, [zoom?.phase]);

  // Start growing on the frame after the image is placed over its spot.
  useLayoutEffect(() => {
    if (zoom?.phase !== "opening") return;
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() =>
        setZoom((z) => (z && z.phase === "opening" ? { ...z, phase: "open" } : z))
      );
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [zoom?.phase]);

  const isOpen = zoom !== null && zoom.phase !== "closing";

  // Keep the open image fitted if the window is resized.
  useEffect(() => {
    if (!isOpen) return;
    const onResize = () => setZoom((z) => (z ? { ...z, to: fitted(z.index) } : z));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [isOpen, fitted]);

  // Escape closes (never while someone is typing).
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key !== "Escape") return;
      e.preventDefault();
      close();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, close]);

  return { zoom, open, close, go, refit };
}

// Swiping the open image (touch only): how far a drag has to go to switch
// image, or how fast a shorter flick has to be (px per ms).
const SWIPE_DISTANCE = 60;
const SWIPE_MIN_FLICK = 20;
const SWIPE_FLICK_SPEED = 0.4;
/** How long the image takes to slide out, and the next one to slide in. */
const SLIDE_MS = 220;
// Desktop (trackpad or arrow keys), on a much wider stage: the old image
// slides out slowly, fading as it goes, while the new one starts coming in
// almost at once (over it) and glides gently to a stop.
const DESKTOP_OUT_MS = 800;
const DESKTOP_OUT_EASE = "cubic-bezier(0.45, 0, 0.55, 1)";
const DESKTOP_IN_DELAY = 60;
const DESKTOP_IN_MS = 1000;
const DESKTOP_IN_EASE = "cubic-bezier(0.3, 0, 0.2, 1)";
// The trackpad: how far a sideways swipe scrolls before it switches image,
// and how long its scroll events must stop for before the next swipe counts.
const WHEEL_THRESHOLD = 40;
const WHEEL_QUIET_MS = 200;

type ZoomOverlayProps = {
  zoom: Zoom;
  total: number;
  /** Already loaded (the image as it sat in the gallery); shown at once. */
  placeholderSrc: string;
  /** A sharper copy that fades in over it when ready, if different. */
  src?: string;
  onSrcError?: () => void;
  close: () => void;
  /** Swiped (touch): show the next (1) or previous (-1) image. */
  onSwipe?: (delta: 1 | -1) => void;
  /** The shown image has loaded, and is this shape (width / height). */
  onRatio?: (ratio: number) => void;
};

/**
 * Where the open image is in a swipe: following the finger ("drag"), sliding
 * out or in or springing back ("slide", `animate` while it moves), or still
 * ("idle"). `x` is how far it's moved sideways.
 */
type Slide = {
  mode: "idle" | "drag" | "slide";
  x: number;
  animate: boolean;
  /** How long the move takes (SLIDE_MS unless set), its easing, and how long
   * it waits before starting. */
  ms?: number;
  ease?: string;
  delay?: number;
};
const still: Slide = { mode: "idle", x: 0, animate: false };

/** Desktop: a copy of the image being switched away from, sliding out
 * (`leaving` once it's on its way) while the new one comes in. */
type Ghost = { rect: Rect; src: string; x: number; leaving: boolean };

/** The open image and the white that fades in behind it. Fills the section. */
export function ZoomOverlay({
  zoom,
  total,
  placeholderSrc,
  src,
  onSrcError,
  close,
  onSwipe,
  onRatio,
}: ZoomOverlayProps) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const expanded = zoom.phase === "open";

  const rootRef = useRef<HTMLDivElement>(null);
  const [slide, setSlide] = useState<Slide>(still);
  const [ghost, setGhost] = useState<Ghost | null>(null);
  // The touch being tracked: where and when it started, and whether it has
  // turned out sideways (a swipe) or up/down (left alone).
  const touch = useRef<{ x: number; y: number; t: number; axis: "x" | "y" | null } | null>(null);
  // A swipe just ended: ignore the click it may set off (which would close).
  const swiped = useRef(false);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((id) => clearTimeout(id)), []);
  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  // Slide the image out towards where the finger went, switch image, and
  // slide the new one in from the other side.
  const slideTo = (delta: 1 | -1) => {
    if (!onSwipe) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onSwipe(delta);
      setSlide(still);
      return;
    }
    const width = rootRef.current?.clientWidth ?? 0;
    // Placed off the other side, without moving there, then from the next
    // frame sliding in.
    const slideIn = (motion: Pick<Slide, "ms" | "ease" | "delay">) => {
      setSlide({ mode: "slide", x: delta * width, animate: false });
      requestAnimationFrame(() =>
        requestAnimationFrame(() => setSlide({ mode: "slide", x: 0, animate: true, ...motion }))
      );
      later((motion.delay ?? 0) + (motion.ms ?? SLIDE_MS) + 50, () => setSlide(still));
    };

    if (window.matchMedia("(min-width: 768px)").matches) {
      // Desktop: the old image (as a copy) and the new one move together.
      setGhost({
        rect: zoom.to,
        src: src && loadedSrc === src ? src : placeholderSrc,
        x: 0,
        leaving: false,
      });
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          setGhost((g) => g && { ...g, x: -delta * width, leaving: true })
        )
      );
      later(DESKTOP_OUT_MS + 50, () => setGhost(null));
      onSwipe(delta);
      slideIn({ ms: DESKTOP_IN_MS, ease: DESKTOP_IN_EASE, delay: DESKTOP_IN_DELAY });
      return;
    }

    // Phones: slide out towards where the finger went, switch, slide in.
    setSlide({ mode: "slide", x: -delta * width, animate: true });
    later(SLIDE_MS, () => {
      onSwipe(delta);
      slideIn({});
    });
  };

  const canSwipe = !!onSwipe && total > 1 && zoom.phase === "open" && slide.mode !== "slide";

  // Desktop: a sideways two-finger swipe on the trackpad, or the left/right
  // arrow keys, do the same. Read through a ref, so the listeners below are
  // added once but always see the latest state.
  const latest = useRef({ canSwipe, slideTo });
  latest.current = { canSwipe, slideTo };
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    // One switch per swipe however many scroll events it sends (including
    // its coasting): after switching, wait for the events to stop.
    let travelled = 0;
    let done = false;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      // Keeps the browser's back/forward swipe from firing as well.
      e.preventDefault();
      clearTimeout(quiet);
      quiet = setTimeout(() => {
        travelled = 0;
        done = false;
      }, WHEEL_QUIET_MS);
      if (done || !latest.current.canSwipe) return;
      if (Math.sign(travelled) === -Math.sign(e.deltaX)) travelled = 0;
      travelled += e.deltaX;
      if (Math.abs(travelled) >= WHEEL_THRESHOLD) {
        done = true;
        // Fingers moving left (content moving left) shows the next image.
        latest.current.slideTo(travelled > 0 ? 1 : -1);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      if (!e.repeat && latest.current.canSwipe) latest.current.slideTo(e.key === "ArrowRight" ? 1 : -1);
    };
    root.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    return () => {
      root.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      clearTimeout(quiet);
    };
  }, []);

  const onTouchStart = (e: React.TouchEvent) => {
    if (!canSwipe || e.touches.length !== 1) {
      touch.current = null;
      return;
    }
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY, t: performance.now(), axis: null };
  };

  const onTouchMove = (e: React.TouchEvent) => {
    const start = touch.current;
    if (!start) return;
    if (e.touches.length !== 1) {
      // A second finger (pinching): not a swipe.
      touch.current = null;
      setSlide(still);
      return;
    }
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;
    if (!start.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 8) {
      start.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }
    if (start.axis === "x") setSlide({ mode: "drag", x: dx, animate: false });
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start || start.axis !== "x") return;
    swiped.current = true;
    later(400, () => (swiped.current = false));
    const dx = e.changedTouches[0].clientX - start.x;
    const speed = Math.abs(dx) / Math.max(1, performance.now() - start.t);
    if (
      Math.abs(dx) >= SWIPE_DISTANCE ||
      (Math.abs(dx) >= SWIPE_MIN_FLICK && speed >= SWIPE_FLICK_SPEED)
    ) {
      slideTo(dx < 0 ? 1 : -1);
    } else {
      // Not far or fast enough: spring back.
      setSlide({ mode: "slide", x: 0, animate: true });
      later(SLIDE_MS + 50, () => setSlide(still));
    }
  };

  // Closing with its spot out of view: fade where it is.
  const fading = zoom.phase === "closing" && zoom.fade;
  const ease = "cubic-bezier(0.2, 0, 0, 1)";
  const transition =
    slide.mode === "idle"
      ? ["left", "top", "width", "height", "opacity"].map((p) => `${p} ${ZOOM_MS}ms ${ease}`).join(", ")
      : slide.animate
        ? `transform ${slide.ms ?? SLIDE_MS}ms ${slide.ease ?? ease} ${slide.delay ?? 0}ms`
        : "none";

  const reportRatio = (img: HTMLImageElement) => {
    if (img.naturalWidth && img.naturalHeight) onRatio?.(img.naturalWidth / img.naturalHeight);
  };

  return (
    <div
      ref={rootRef}
      // Only while open: once it starts shrinking, the cursor goes back to
      // normal and clicks pass through to whatever is underneath. Sideways
      // touch drags are the swipe's (touch-pan-y); pinching still zooms.
      className={`absolute inset-0 z-10 select-none touch-pan-y touch-pinch-zoom ${
        zoom.phase === "closing" ? "pointer-events-none" : "cursor-zoom-out"
      }`}
      role="dialog"
      aria-label={`Image ${zoom.index + 1} of ${total}`}
      onClick={() => {
        if (swiped.current) return;
        close();
      }}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={() => {
        touch.current = null;
        if (slide.mode === "drag") setSlide(still);
      }}
    >
      {/* White fades in over the section as the image grows */}
      <div
        className="absolute inset-0 bg-white transition-opacity ease-out motion-reduce:transition-none"
        style={{ opacity: expanded ? 1 : 0, transitionDuration: `${ZOOM_MS}ms` }}
      />
      {/* Desktop: the image just switched away from, sliding out slowly and
          fading, under the new one coming in */}
      {ghost && zoom.phase === "open" && (
        <div
          aria-hidden="true"
          className="absolute overflow-hidden"
          style={{
            ...ghost.rect,
            transform: `translateX(${ghost.x}px)`,
            opacity: ghost.leaving ? 0 : 1,
            transition: ghost.leaving
              ? `transform ${DESKTOP_OUT_MS}ms ${DESKTOP_OUT_EASE}, opacity ${DESKTOP_OUT_MS}ms ease-in`
              : "none",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={ghost.src} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
        </div>
      )}
      {/* The image box moves from the image's spot to the fitted one. Its
          image stays cropped to fill the box, so a cropped thumbnail opens up
          as the box takes on the image's own shape. While swiping it also
          moves sideways with the finger. */}
      <div
        className="absolute overflow-hidden motion-reduce:!transition-none"
        style={{
          ...(zoom.phase === "open" || fading ? zoom.to : zoom.from),
          opacity: fading ? 0 : 1,
          transform: slide.x ? `translateX(${slide.x}px)` : undefined,
          transition,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={placeholderSrc}
          src={placeholderSrc}
          onLoad={(e) => reportRatio(e.currentTarget)}
          alt={src ? "" : `Image ${zoom.index + 1}`}
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
        />
        {src && src !== placeholderSrc && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={src}
            src={src}
            onLoad={(e) => {
              setLoadedSrc(src);
              reportRatio(e.currentTarget);
            }}
            onError={onSrcError}
            alt={`Image ${zoom.index + 1}`}
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover transition-opacity duration-200"
            style={{ opacity: loadedSrc === src ? 1 : 0 }}
          />
        )}
      </div>
    </div>
  );
}
