"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useImageZoom, ZoomOverlay } from "@/app/(root)/components/ImageZoom";
import {
  sectionImageFallbackUrl,
  sectionImageUrl,
  thumbnailFallbackUrl,
  thumbnailUrl,
} from "@/lib/r2-images";

// Three rows of square thumbnails fill exactly the carousel's 400px height:
// 3 × 128 + 2 × 8 = 400.
const ROWS = 3;
const CELL = 128;
const GAP = 8; // Keep equal to --reel-gap in globals.css
const HEIGHT = ROWS * CELL + (ROWS - 1) * GAP;
// Roughly the first screenful: eight columns of three.
export const FIRST_SCREEN_COUNT = ROWS * 8;
// How far one arrow-key press moves the grid: three columns.
const ARROW_STEP = (CELL + GAP) * 3;

/**
 * A horizontally scrolling grid of small images (a photography, drawings or
 * sewing gallery) that takes the carousel's place. Trackpad swipes, the mouse
 * wheel and the left/right arrow keys all move it sideways. Clicking an image
 * grows it out of its cell to fill the grid's space; clicking it again (or
 * Escape) shrinks it back (see ImageZoom).
 */
const GalleryGrid = ({ bucket, images }: { bucket: string; images: string[] }) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  // Images whose pre-generated thumbnail failed to load (uploaded since the
  // last `npm run images`); these fall back to resizing on demand.
  const [failedKeys, setFailedKeys] = useState<Set<string>>(() => new Set());
  const markFailed = useCallback((key: string) => {
    setFailedKeys((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));
  }, []);
  // The same for the large copy shown when an image is open.
  const [failedLarge, setFailedLarge] = useState<Set<string>>(() => new Set());

  const { zoom, open, close } = useImageZoom({
    containerRef: wrapperRef,
    sourceFor: (index) =>
      scrollerRef.current?.querySelector<HTMLElement>(`[data-index="${index}"]`) ?? null,
  });

  // Sideways trackpad swipes scroll natively; turn vertical wheel movement
  // into sideways movement too, until the grid reaches either end.
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = el.scrollWidth - el.clientWidth;
      const atStart = el.scrollLeft <= 0;
      const atEnd = el.scrollLeft >= max - 1;
      if ((e.deltaY < 0 && atStart) || (e.deltaY > 0 && atEnd)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Left/right arrow keys scroll the grid, except while an image is open or
  // someone is typing.
  const isOpen = zoom !== null;
  useEffect(() => {
    if (isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      scrollerRef.current?.scrollBy({
        left: e.key === "ArrowRight" ? ARROW_STEP : -ARROW_STEP,
        behavior: "smooth",
      });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  if (images.length === 0) {
    return (
      <div className="flex items-center font-light text-gray-500" style={{ height: HEIGHT }}>
        Nothing to show here right now.
      </div>
    );
  }

  const zoomKey = zoom ? images[zoom.index] : null;

  return (
    <div ref={wrapperRef} className="relative" style={{ height: HEIGHT }}>
      <div
        ref={scrollerRef}
        // overscroll-x-contain stops a swipe past the end from triggering the
        // browser's back/forward gesture.
        className="no-scrollbar overflow-x-auto overflow-y-hidden overscroll-x-contain"
        style={{ height: HEIGHT }}
      >
        <div
          className="grid grid-flow-col w-max"
          style={{
            gridTemplateRows: `repeat(${ROWS}, ${CELL}px)`,
            gridAutoColumns: `${CELL}px`,
            gap: GAP,
          }}
        >
          {images.map((key, i) => (
            <button
              key={key}
              type="button"
              data-index={i}
              onClick={() => open(i)}
              aria-label={`Open image ${i + 1}`}
              className="relative overflow-hidden rounded-sm bg-gray-100 cursor-pointer"
            >
              {/* A plain img with a fixed URL, so the copy fetched ahead of
                  time (see preloadThumbnails) is reused as-is */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={failedKeys.has(key) ? thumbnailFallbackUrl(bucket, key) : thumbnailUrl(bucket, key)}
                onError={() => markFailed(key)}
                alt=""
                width={CELL}
                height={CELL}
                loading={i < FIRST_SCREEN_COUNT ? "eager" : "lazy"}
                decoding="async"
                draggable={false}
                className="absolute inset-0 h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      </div>

      {zoom && zoomKey && (
        <ZoomOverlay
          zoom={zoom}
          total={images.length}
          placeholderSrc={failedKeys.has(zoomKey) ? thumbnailFallbackUrl(bucket, zoomKey) : thumbnailUrl(bucket, zoomKey)}
          src={failedLarge.has(zoomKey) ? sectionImageFallbackUrl(bucket, zoomKey) : sectionImageUrl(bucket, zoomKey)}
          onSrcError={() => setFailedLarge((prev) => (prev.has(zoomKey) ? prev : new Set(prev).add(zoomKey)))}
          close={close}
        />
      )}
    </div>
  );
};

export default GalleryGrid;

/** Fetch the first screenful of a gallery's thumbnails into the browser cache,
 * so the grid has its images the moment it rolls into view. */
export function preloadThumbnails(bucket: string, images: string[]) {
  for (const key of images.slice(0, FIRST_SCREEN_COUNT)) {
    const img = new Image();
    img.decoding = "async";
    img.src = thumbnailUrl(bucket, key);
  }
}
