import config from "./image-variants.json";

// Pre-generated, resized copies of every R2 image live next to the originals
// under `_variants/<variant>/<key>.webp` (see scripts/generate-image-variants.mjs)
// and are served straight from each bucket's public domain.

export type ImageVariant = keyof typeof config.variants;

const publicHosts: Record<string, string | undefined> = config.publicHosts;
const RESIZABLE = /\.(jpe?g|png|webp)$/i;

const encodeKey = (key: string) =>
  key.split("/").map(encodeURIComponent).join("/");

export const publicImageOrigins = Object.values(config.publicHosts).map(
  (host) => `https://${host}`
);

/** URL of a pre-generated variant, or null if this bucket/file can't have one. */
export function variantUrl(
  bucket: string,
  key: string,
  variant: ImageVariant
): string | null {
  const host = publicHosts[bucket];
  if (!host || !RESIZABLE.test(key)) return null;
  return `https://${host}/${config.prefix}/${variant}/${encodeKey(key)}.webp`;
}

/** On-demand resize through /api/image. Slow; only a fallback for images that
 * have no pre-generated variants yet. */
export function apiImageUrl(
  bucket: string,
  key: string,
  size: { w?: number; h?: number; q?: number } = {}
): string {
  const params = new URLSearchParams({ key, bucket });
  if (size.w) params.set("w", String(size.w));
  if (size.h) params.set("h", String(size.h));
  if (size.q) params.set("q", String(size.q));
  return `/api/image?${params}`;
}

/** Small square-grid thumbnail: the pre-generated 480px-wide copy (sharp at
 * 128px even on 3x screens), else an on-demand resize. Always the same URL for
 * an image, so thumbnails fetched ahead of time are reused. */
export function thumbnailUrl(bucket: string, key: string): string {
  return variantUrl(bucket, key, "w480") ?? thumbnailFallbackUrl(bucket, key);
}

/** The on-demand resize of a thumbnail whose pre-generated copy is missing. */
export function thumbnailFallbackUrl(bucket: string, key: string): string {
  return apiImageUrl(bucket, key, { w: 480, q: 75 });
}

/** An image filling the 400px-tall section: the pre-generated 800px-tall copy
 * (sharp on 2x screens), else an on-demand resize. */
export function sectionImageUrl(bucket: string, key: string): string {
  return variantUrl(bucket, key, "h800") ?? sectionImageFallbackUrl(bucket, key);
}

/** The on-demand resize of a section image whose pre-generated copy is missing. */
export function sectionImageFallbackUrl(bucket: string, key: string): string {
  return apiImageUrl(bucket, key, { h: 800, q: 80 });
}

const GRID_VARIANTS = ["w480", "w640", "w960"] as const;

/** Smallest grid variant that covers the requested pixel width. */
export function gridVariant(width: number): ImageVariant {
  return (
    GRID_VARIANTS.find((name) => config.variants[name].width >= width) ?? "w960"
  );
}
