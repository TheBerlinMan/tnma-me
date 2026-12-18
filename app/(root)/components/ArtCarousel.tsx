"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { apiImageUrl, variantUrl } from "@/lib/r2-images";
import { useImageZoom, ZoomOverlay } from "@/app/(root)/components/ImageZoom";

const FRAME_HEIGHT = 400;
const SCROLL_SPEED = 90; // pixels per second
const FRAME_GAP = 18;
const THUMBNAIL_HEIGHT = 800;
const PLACEHOLDER_WIDTH = 375;
const EAGER_IMAGE_COUNT = 6;

export type CarouselSource = {
  key: string;
  bucket: string;
};

type CarouselImage = CarouselSource & {
  displayWidth: number;
};

const ArtCarousel = ({
  images: sources,
  onPick,
}: {
  images: CarouselSource[];
  /** Admin edit mode: clicking an image picks it instead of zooming. */
  onPick?: (bucket: string, key: string) => void;
}) => {
  const [images, setImages] = useState<CarouselImage[]>(() =>
    sources.map((img) => ({ ...img, displayWidth: PLACEHOLDER_WIDTH }))
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(0);
  const rafRef = useRef<number>(0);
  const pausedRef = useRef(false);
  // Paused while an image is open, so it can shrink back to where it was.
  const zoomPausedRef = useRef(false);
  const stripWidthRef = useRef(0);

  // Images whose pre-generated variant failed to load (uploaded since the last
  // `npm run images`); these fall back to resizing on demand.
  const [failedKeys, setFailedKeys] = useState<Set<string>>(() => new Set());

  const markFailed = useCallback((key: string) => {
    setFailedKeys((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));
  }, []);

  const getThumbnailUrl = useCallback(
    (key: string, bucket: string) =>
      (failedKeys.has(key) ? null : variantUrl(bucket, key, "h800")) ??
      apiImageUrl(bucket, key, { h: THUMBNAIL_HEIGHT, q: 75 }),
    [failedKeys]
  );

  // A server-rendered image can fail before React attaches onError.
  useEffect(() => {
    trackRef.current
      ?.querySelectorAll<HTMLImageElement>("img[data-key]")
      .forEach((img) => {
        if (img.complete && img.naturalWidth === 0 && img.dataset.key) {
          markFailed(img.dataset.key);
        }
      });
  }, [markFailed]);

  const handleImageLoad = useCallback(
    (key: string, naturalWidth: number, naturalHeight: number) => {
      const displayWidth = Math.round(
        (naturalWidth / naturalHeight) * FRAME_HEIGHT
      );
      setImages((prev) =>
        prev.map((img) =>
          img.key === key && img.displayWidth !== displayWidth
            ? { ...img, displayWidth }
            : img
        )
      );
    },
    []
  );

  // Each image appears twice (the strip is doubled for the loop); use the
  // copy that's most in view.
  const visibleCopy = (index: number) => {
    const container = containerRef.current?.getBoundingClientRect();
    const copies = [...(trackRef.current?.querySelectorAll<HTMLElement>(`img[data-index="${index}"]`) ?? [])];
    if (!container) return copies[0] ?? null;
    let best: HTMLElement | null = null;
    // How many pixels of it are in view (negative when it's off screen, so a
    // copy is always picked even if none is showing)
    let bestShown = -Infinity;
    for (const el of copies) {
      const r = el.getBoundingClientRect();
      const shown = Math.min(r.right, container.right) - Math.max(r.left, container.left);
      if (shown > bestShown) {
        best = el;
        bestShown = shown;
      }
    }
    return best;
  };

  const { zoom, open, close, go, refit } = useImageZoom({
    containerRef,
    sourceFor: visibleCopy,
    count: images.length,
  });

  // Hold the strip still from opening until the image has shrunk back.
  useEffect(() => {
    zoomPausedRef.current = zoom !== null;
  }, [zoom]);

  useEffect(() => {
    if (!stripRef.current) return;

    const measure = () => {
      if (stripRef.current) {
        stripWidthRef.current = stripRef.current.offsetWidth;
      }
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stripRef.current);
    return () => observer.disconnect();
  }, [images]);

  useEffect(() => {
    if (images.length === 0) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reducedMotion) return;

    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const stripWidth = stripWidthRef.current;
      if (!pausedRef.current && !zoomPausedRef.current && trackRef.current && stripWidth > 0) {
        offsetRef.current -= SCROLL_SPEED * dt;
        if (offsetRef.current <= -stripWidth) {
          offsetRef.current += stripWidth;
        }
        trackRef.current.style.transform = `translate3d(${offsetRef.current}px, 0, 0)`;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [images.length]);

  const renderStrip = (stripKey: string) =>
    images.map((img, i) => (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        key={`${stripKey}-${img.key}-${i}`}
        src={getThumbnailUrl(img.key, img.bucket)}
        data-key={img.key}
        data-index={i}
        onError={() => markFailed(img.key)}
        alt=""
        width={img.displayWidth}
        height={FRAME_HEIGHT}
        className={`h-full md:h-[400px] w-auto shrink-0 cursor-pointer block ${
          onPick ? "transition-opacity hover:opacity-60" : ""
        }`}
        style={{ marginLeft: i === 0 ? 0 : FRAME_GAP }}
        draggable={false}
        loading={i < EAGER_IMAGE_COUNT ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={i < EAGER_IMAGE_COUNT ? "high" : "auto"}
        onLoad={(e) =>
          handleImageLoad(
            img.key,
            e.currentTarget.naturalWidth,
            e.currentTarget.naturalHeight
          )
        }
        onClick={() => {
          if (onPick) return onPick(img.bucket, img.key);
          zoomPausedRef.current = true;
          open(i);
        }}
      />
    ));

  if (images.length === 0) {
    return (
      <div className="h-full w-full animate-pulse md:h-[400px]" />
    );
  }

  // 400px tall from md up; on small screens, the full height of the space
  // it's given (the phone's height below the logo).
  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-x-hidden md:h-[400px]"
      onMouseEnter={() => {
        pausedRef.current = true;
      }}
      onMouseLeave={() => {
        pausedRef.current = false;
      }}
    >
      <div
        ref={trackRef}
        className="flex h-full items-center will-change-transform"
        style={{ transform: "translate3d(0, 0, 0)" }}
      >
        <div ref={stripRef} className="flex h-full shrink-0 items-center">
          {renderStrip("a")}
        </div>
        <div className="flex h-full shrink-0 items-center" aria-hidden="true">
          {renderStrip("b")}
        </div>
      </div>
      {zoom && (
        <ZoomOverlay
          zoom={zoom}
          total={images.length}
          // The strip already shows the 800px-tall copy, sharp at this size
          placeholderSrc={getThumbnailUrl(images[zoom.index].key, images[zoom.index].bucket)}
          close={close}
          onSwipe={go}
          onRatio={(ratio) => refit(zoom.index, ratio)}
        />
      )}
    </div>
  );
};

export default ArtCarousel;
