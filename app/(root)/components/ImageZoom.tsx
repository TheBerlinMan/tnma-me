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
};

type ZoomOptions = {
  /** The section the image fills; also what positions are measured against. */
  containerRef: React.RefObject<HTMLElement | null>;
  /** The on-screen element showing an image (an img, or an element holding one). */
  sourceFor: (index: number) => HTMLElement | null;
};

const imgOf = (el: HTMLElement | null) =>
  el instanceof HTMLImageElement ? el : el?.querySelector("img") ?? null;

export function useImageZoom({ containerRef, sourceFor }: ZoomOptions) {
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

  const fitted = useCallback(
    (index: number): Rect => {
      const img = imgOf(sourceForRef.current(index));
      const ratio = img && img.naturalWidth ? img.naturalWidth / img.naturalHeight : 1;
      const areaW = containerRef.current?.clientWidth ?? 0;
      const areaH = containerRef.current?.clientHeight ?? 0;
      const width = Math.min(areaW, areaH * ratio);
      const height = width / ratio;
      return { left: (areaW - width) / 2, top: (areaH - height) / 2, width, height };
    },
    [containerRef]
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
    setZoom({ ...zoom, from, phase: "closing" });
  }, [zoom, rectOf]);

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

  return { zoom, open, close };
}

type ZoomOverlayProps = {
  zoom: Zoom;
  total: number;
  /** Already loaded (the image as it sat in the gallery); shown at once. */
  placeholderSrc: string;
  /** A sharper copy that fades in over it when ready, if different. */
  src?: string;
  onSrcError?: () => void;
  close: () => void;
};

/** The open image and the white that fades in behind it. Fills the section. */
export function ZoomOverlay({
  zoom,
  total,
  placeholderSrc,
  src,
  onSrcError,
  close,
}: ZoomOverlayProps) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const expanded = zoom.phase === "open";

  return (
    <div
      // Only while open: once it starts shrinking, the cursor goes back to
      // normal and clicks pass through to whatever is underneath.
      className={`absolute inset-0 z-10 select-none ${
        zoom.phase === "closing" ? "pointer-events-none" : "cursor-zoom-out"
      }`}
      role="dialog"
      aria-label={`Image ${zoom.index + 1} of ${total}`}
      onClick={close}
    >
      {/* White fades in over the section as the image grows */}
      <div
        className="absolute inset-0 bg-white transition-opacity ease-out motion-reduce:transition-none"
        style={{ opacity: expanded ? 1 : 0, transitionDuration: `${ZOOM_MS}ms` }}
      />
      {/* The image box moves from the image's spot to the fitted one. Its
          image stays cropped to fill the box, so a cropped thumbnail opens up
          as the box takes on the image's own shape. */}
      <div
        className="absolute overflow-hidden rounded-sm transition-[left,top,width,height] motion-reduce:transition-none"
        style={{
          ...(zoom.phase === "open" ? zoom.to : zoom.from),
          transitionDuration: `${ZOOM_MS}ms`,
          transitionTimingFunction: "cubic-bezier(0.2, 0, 0, 1)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={placeholderSrc}
          alt={src ? "" : `Image ${zoom.index + 1}`}
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
        />
        {src && src !== placeholderSrc && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={src}
            src={src}
            onLoad={() => setLoadedSrc(src)}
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
