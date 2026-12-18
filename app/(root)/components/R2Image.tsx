"use client";

import Image, { type ImageLoaderProps, type ImageProps } from "next/image";
import { useCallback, useState } from "react";
import { apiImageUrl, gridVariant, variantUrl } from "@/lib/r2-images";

type R2ImageProps = Omit<ImageProps, "src" | "loader"> & {
  bucket: string;
  imageKey: string;
  /** Load the large lightbox variant instead of a grid thumbnail. */
  full?: boolean;
};

// next/image, but served from the pre-generated variants on the bucket's public
// domain. If a variant is missing (image uploaded since the last
// `npm run images`), it falls back to resizing on demand.
const R2Image = ({
  bucket,
  imageKey,
  full = false,
  alt,
  onError,
  ...props
}: R2ImageProps) => {
  const [variantFailed, setVariantFailed] = useState(false);
  const hasVariant =
    !variantFailed && variantUrl(bucket, imageKey, "w480") !== null;

  const loader = useCallback(
    ({ width, quality }: ImageLoaderProps) => {
      const variant = full ? "max2048" : gridVariant(width);
      const url = hasVariant ? variantUrl(bucket, imageKey, variant) : null;
      return (
        url ??
        apiImageUrl(
          bucket,
          imageKey,
          full
            ? { w: 2048, h: 2048, q: quality ?? 80 }
            : { w: Math.min(width, 960), q: quality ?? 75 }
        )
      );
    },
    [bucket, imageKey, full, hasVariant]
  );

  return (
    <Image
      {...props}
      alt={alt}
      key={hasVariant ? "variant" : "fallback"}
      src={`/${bucket}/${imageKey}`}
      loader={loader}
      onError={(event) => {
        if (hasVariant) setVariantFailed(true);
        else onError?.(event);
      }}
    />
  );
};

export default R2Image;
