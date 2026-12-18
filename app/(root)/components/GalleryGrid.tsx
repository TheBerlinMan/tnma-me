"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useImageZoom, ZoomOverlay } from "@/app/(root)/components/ImageZoom";
import { dialogOpen } from "@/lib/dialog-open";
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
const COLUMN = CELL + GAP; // one column plus the gap after it
// Columns shown at once: six, fewer only where six don't fit.
const MAX_COLUMNS = 6;
// Six columns need 808px and the space beside the nav can be a pixel or two
// short; up to this much is let overflow (clipped) rather than drop a column.
const FIT_TOLERANCE = 8;
// Roughly the first screenful: eight columns of three.
export const FIRST_SCREEN_COUNT = ROWS * 8;
// How many columns one arrow-key press moves the grid.
const ARROW_COLUMNS = 3;

/** The grid's shape: whole columns and rows of cells (`cellW` × `cellH`). */
type Layout = { columns: number; rows: number; cellW: number; cellH: number };

/** Desktop (md and up): three rows of 128px squares, as many whole columns
 * (up to six) as fit the width. */
const desktopLayout = (width: number): Layout => ({
  columns: Math.min(MAX_COLUMNS, Math.max(1, Math.floor((width + GAP + FIT_TOLERANCE) / COLUMN))),
  rows: ROWS,
  cellW: CELL,
  cellH: CELL,
});

/** Small screens: fill the whole space given (the phone's height below the
 * logo). Cells near 128px across, sized so whole columns fill the width
 * exactly and whole rows the height (so nearly, not exactly, square). */
const mobileLayout = (width: number, height: number): Layout => {
  const columns = Math.max(1, Math.round((width + GAP) / COLUMN));
  const cellW = (width - (columns - 1) * GAP) / columns;
  const rows = Math.max(1, Math.round((height + GAP) / (cellW + GAP)));
  const cellH = (height - (rows - 1) * GAP) / rows;
  return { columns, rows, cellW, cellH };
};

/**
 * A horizontally scrolling grid of small images (a photography, drawings or
 * sewing gallery) that takes the carousel's place. Sideways trackpad swipes
 * and the left/right arrow keys move it sideways (an up/down swipe switches
 * section; see useVerticalSwipe), and while there's more to the right, an
 * arrow over the bottom-right image (veiled, so the photo shows through)
 * moves it on a screenful. Clicking an image
 * grows it out of its cell to fill the grid's space; clicking it again (or
 * Escape) shrinks it back (see ImageZoom). With `onPick` (admin edit mode),
 * clicking an image picks it instead.
 */
const GalleryGrid = ({
  bucket,
  images,
  onPick,
}: {
  bucket: string;
  images: string[];
  onPick?: (bucket: string, key: string) => void;
}) => {
  const outerRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  // How many whole columns to show, and (on small screens) rows and cell size.
  // Only whole columns, so the right edge is clean and the arrow sits exactly
  // on the bottom-right cell.
  const [layout, setLayout] = useState<Layout | null>(null);
  const { rows, cellW, cellH } = layout ?? desktopLayout(Infinity);
  const columns = layout?.columns ?? null;
  const pitch = cellW + GAP; // one column plus the gap after it
  const gridHeight = rows * cellH + (rows - 1) * GAP;
  // Whether there's more of the grid to the right (shows the arrow).
  const [hasMore, setHasMore] = useState(false);
  // Images whose pre-generated thumbnail failed to load (uploaded since the
  // last `npm run images`); these fall back to resizing on demand.
  const [failedKeys, setFailedKeys] = useState<Set<string>>(() => new Set());
  const markFailed = useCallback((key: string) => {
    setFailedKeys((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));
  }, []);
  // The same for the large copy shown when an image is open.
  const [failedLarge, setFailedLarge] = useState<Set<string>>(() => new Set());

  const { zoom, open, close, go, refit } = useImageZoom({
    containerRef: wrapperRef,
    sourceFor: (index) =>
      scrollerRef.current?.querySelector<HTMLElement>(`[data-index="${index}"]`) ?? null,
    count: images.length,
  });

  // Swiping through the open images: scroll the grid behind along, keeping
  // the shown image's cell in view, so closing shrinks it back into its cell.
  const zoomIndex = zoom?.index;
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (zoomIndex === undefined || !scroller) return;
    const cell = scroller.querySelector<HTMLElement>(`[data-index="${zoomIndex}"]`);
    if (!cell) return;
    const view = scroller.getBoundingClientRect();
    const r = cell.getBoundingClientRect();
    if (r.left < view.left) scroller.scrollLeft += r.left - view.left;
    else if (r.right > view.right) scroller.scrollLeft += r.right - view.right;
  }, [zoomIndex]);

  // Fit the grid to the space available (before it's first painted), and keep
  // it fitted on resize.
  useLayoutEffect(() => {
    const outer = outerRef.current;
    if (!outer) return;
    const mobile = window.matchMedia("(max-width: 767px)");
    const fit = () => {
      const next =
        mobile.matches && outer.clientHeight > 0
          ? mobileLayout(outer.clientWidth, outer.clientHeight)
          : desktopLayout(outer.clientWidth);
      setLayout((prev) =>
        prev &&
        prev.columns === next.columns &&
        prev.rows === next.rows &&
        prev.cellW === next.cellW &&
        prev.cellH === next.cellH
          ? prev
          : next
      );
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(outer);
    return () => observer.disconnect();
  }, []);

  // Track whether anything is left to the right, as the grid scrolls or the
  // number of visible columns changes.
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const update = () => setHasMore(el.scrollLeft < el.scrollWidth - el.clientWidth - 1);
    update();
    el.addEventListener("scroll", update, { passive: true });
    return () => el.removeEventListener("scroll", update);
  }, [layout, images.length]);

  // The arrow: move on a screenful less one column, so the column under the
  // arrow comes round to the left and the image it veiled shows clearly.
  const nextScreen = () =>
    scrollerRef.current?.scrollBy({
      left: Math.max(1, (columns ?? 1) - 1) * pitch,
      behavior: "smooth",
    });

  // Left/right arrow keys scroll the grid, except while an image is open or
  // someone is typing.
  const isOpen = zoom !== null;
  useEffect(() => {
    if (isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]") || dialogOpen()) return;
      e.preventDefault();
      scrollerRef.current?.scrollBy({
        left: (e.key === "ArrowRight" ? 1 : -1) * ARROW_COLUMNS * pitch,
        behavior: "smooth",
      });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, pitch]);

  if (images.length === 0) {
    return (
      <div className="flex items-center font-light text-gray-500" style={{ height: HEIGHT }}>
        Nothing to show here right now.
      </div>
    );
  }

  const zoomKey = zoom ? images[zoom.index] : null;

  return (
    // On small screens, as tall as the space it's given (see mobileLayout).
    <div ref={outerRef} className="w-full max-md:h-full">
      <div
        ref={wrapperRef}
        className="relative"
        style={{ height: gridHeight, width: columns ? columns * pitch - GAP : "100%" }}
      >
        <div
          ref={scrollerRef}
          // overscroll-x-contain stops a swipe past the end from triggering the
          // browser's back/forward gesture; the snap settles a scroll on a
          // column edge, keeping the arrow lined up with a cell.
          className="no-scrollbar overflow-x-auto overflow-y-hidden overscroll-x-contain snap-x snap-proximity"
          style={{ height: gridHeight }}
        >
          <div
            className="grid grid-flow-col w-max"
            style={{
              gridTemplateRows: `repeat(${rows}, ${cellH}px)`,
              gridAutoColumns: `${cellW}px`,
              gap: GAP,
            }}
          >
            {images.map((key, i) => (
              <button
                key={key}
                type="button"
                data-index={i}
                onClick={() => (onPick ? onPick(bucket, key) : open(i))}
                aria-label={onPick ? `Edit image ${i + 1}` : `Open image ${i + 1}`}
                className={`relative snap-start overflow-hidden rounded-sm bg-gray-100 cursor-pointer ${
                  onPick ? "transition-opacity hover:opacity-60" : ""
                }`}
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

        {/* The arrow, over the bottom-right image behind a white veil so the
            photo still shows through. */}
        {hasMore && (
          <button
            type="button"
            onClick={nextScreen}
            aria-label="Show more"
            className="absolute bottom-0 right-0 flex items-center justify-center rounded-sm bg-white/70 text-black transition-colors hover:bg-white/85 cursor-pointer"
            style={{ width: cellW, height: cellH }}
          >
            <ArrowRight size={28} strokeWidth={1.25} aria-hidden="true" />
          </button>
        )}

        {zoom && zoomKey && (
          <ZoomOverlay
            zoom={zoom}
            total={images.length}
            placeholderSrc={failedKeys.has(zoomKey) ? thumbnailFallbackUrl(bucket, zoomKey) : thumbnailUrl(bucket, zoomKey)}
            src={failedLarge.has(zoomKey) ? sectionImageFallbackUrl(bucket, zoomKey) : sectionImageUrl(bucket, zoomKey)}
            onSrcError={() => setFailedLarge((prev) => (prev.has(zoomKey) ? prev : new Set(prev).add(zoomKey)))}
            close={close}
            onSwipe={go}
            onRatio={(ratio) => refit(zoom.index, ratio)}
          />
        )}
      </div>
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
