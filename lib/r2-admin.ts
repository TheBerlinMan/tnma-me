// R2 operations behind the admin popups: signing uploads, rewriting a file's
// metadata, reading everything known about an image, and making its resized
// copies. Server only; every caller checks the admin session first (see
// app/admin/r2-actions.ts).

import {
  CopyObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import exifr from "exifr";
import sharp from "sharp";
import { s3 } from "@/lib/utils";
import { decodeValue, encodeValue } from "@/lib/r2-metadata-encoding";
import variantConfig from "@/lib/image-variants.json";
import { galleries, galleryViews } from "@/lib/galleries";
import {
  EMPTY_HTTP,
  isValidMetaKey,
  MAX_METADATA_BYTES,
  type ImageDetails,
  type MetadataEdit,
} from "@/lib/image-metadata";

// A client for signing upload URLs only. Newer SDKs add a checksum of an empty
// body to signed PUT URLs unless told not to, which R2 then rejects.
const signer = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

const RESIZABLE = /\.(jpe?g|png|webp)$/i;
const VARIANT_PREFIX = `${variantConfig.prefix}/`;

// ---- Where things may go -------------------------------------------------

/** The buckets and folders the galleries show: the only places the admin
 * tools read or write. */
export function isGalleryFolder(bucket: string, folder: string): boolean {
  return galleryViews.some(
    (v) => galleries[v].bucket === bucket && galleries[v].folders.includes(folder)
  );
}

/** An image the admin may edit: in a gallery folder, and not a resized copy. */
export function isEditableKey(bucket: string, key: string): boolean {
  const slash = key.indexOf("/");
  return (
    slash > 0 &&
    !key.startsWith(VARIANT_PREFIX) &&
    !key.includes("..") &&
    isGalleryFolder(bucket, key.slice(0, slash))
  );
}

/** A plain file name: no folders, nothing hidden, nothing odd. */
export function cleanFileName(name: string): string | null {
  const base = name.split(/[\\/]/).pop()?.trim() ?? "";
  if (!base || base.startsWith(".") || base.length > 200) return null;
  if (/[\u0000-\u001f\u007f]/.test(base)) return null;
  return base;
}

const copySource = (bucket: string, key: string) =>
  `${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;

/** Checks an edit, returning what's wrong with it (or null). */
export function problemWith(edit: MetadataEdit): string | null {
  const seen = new Set<string>();
  let bytes = 0;
  for (const [key, value] of edit.custom) {
    if (!isValidMetaKey(key)) {
      return `"${key}" can't be a metadata name: use lowercase letters, digits and hyphens.`;
    }
    if (seen.has(key)) return `"${key}" appears twice.`;
    seen.add(key);
    bytes += key.length + encodeValue(value).length;
  }
  if (bytes > MAX_METADATA_BYTES) {
    return `That's ${bytes} bytes of metadata; R2 allows ${MAX_METADATA_BYTES}.`;
  }
  if (!edit.http.contentType.trim()) return "Content-Type can't be empty.";
  return null;
}

// ---- Upload --------------------------------------------------------------

export async function exists(bucket: string, key: string): Promise<boolean> {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch (error) {
    if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) {
      return false;
    }
    throw error;
  }
}

/** A URL the browser can PUT one file to, straight into R2, for 15 minutes. */
export async function signUpload(bucket: string, key: string, contentType: string) {
  return getSignedUrl(
    signer,
    new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType }),
    { expiresIn: 15 * 60 }
  );
}

// ---- Metadata ------------------------------------------------------------

/**
 * Replaces a file's headers and custom metadata. R2 can't change metadata in
 * place, so the file is copied onto itself with the new metadata (the bytes
 * don't change, but its last-modified time does). Content-Encoding and
 * Expires, which the popup doesn't edit, are kept.
 */
export async function writeMetadata(bucket: string, key: string, edit: MetadataEdit) {
  const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
  const optional = (value: string) => value.trim() || undefined;
  await s3.send(
    new CopyObjectCommand({
      Bucket: bucket,
      Key: key,
      CopySource: copySource(bucket, key),
      MetadataDirective: "REPLACE",
      ContentType: edit.http.contentType.trim(),
      CacheControl: optional(edit.http.cacheControl),
      ContentDisposition: optional(edit.http.contentDisposition),
      ContentLanguage: optional(edit.http.contentLanguage),
      ContentEncoding: head.ContentEncoding,
      Expires: head.Expires,
      Metadata: Object.fromEntries(
        edit.custom.map(([k, v]) => [k, encodeValue(v)])
      ),
    })
  );
}

// ---- Reading an image ----------------------------------------------------

/** How much of the file to read for what's written inside it: EXIF and
 * friends sit near the start. */
const EMBEDDED_BYTES = 512 * 1024;

/** Turns one embedded tag's value into text (or null to leave it out). */
function asText(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (typeof value === "string") {
    const text = value.replace(/\u0000+$/g, "").trim();
    return text ? (text.length > 300 ? `${text.slice(0, 300)}…` : text) : null;
  }
  if (typeof value === "number") return Number.isFinite(value) ? String(Math.round(value * 1e6) / 1e6) : null;
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (ArrayBuffer.isView(value)) return `(${value.byteLength} bytes of data)`;
  if (Array.isArray(value)) {
    const parts = value.map(asText).filter((v): v is string => v !== null);
    return parts.length ? parts.join(", ").slice(0, 300) : null;
  }
  if (typeof value === "object") {
    const parts = Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => {
        const text = asText(v);
        return text === null ? null : `${k}: ${text}`;
      })
      .filter((v): v is string => v !== null);
    return parts.length ? parts.join("; ").slice(0, 300) : null;
  }
  return null;
}

async function readEmbedded(bucket: string, key: string) {
  const res = await s3.send(
    new GetObjectCommand({ Bucket: bucket, Key: key, Range: `bytes=0-${EMBEDDED_BYTES - 1}` })
  );
  const bytes = Buffer.from(await res.Body!.transformToByteArray());

  let width: number | null = null;
  let height: number | null = null;
  try {
    const meta = await sharp(bytes, { failOn: "none" }).metadata();
    width = meta.width ?? null;
    height = meta.height ?? null;
    // Photos turned sideways by their EXIF orientation show the other way up.
    if (meta.orientation && meta.orientation >= 5 && width && height) {
      [width, height] = [height, width];
    }
  } catch {
    // Not enough of the file to tell, or not an image sharp knows.
  }

  let embedded: [string, string][] = [];
  try {
    const tags = await exifr.parse(bytes, {
      tiff: true,
      exif: true,
      gps: true,
      iptc: true,
      xmp: true,
      jfif: true,
      ihdr: true,
      icc: false,
      interop: false,
      makerNote: false,
      mergeOutput: true,
      translateValues: true,
      reviveValues: true,
    });
    embedded = Object.entries((tags ?? {}) as Record<string, unknown>)
      .map(([label, value]) => [label, asText(value)] as const)
      .filter((entry): entry is [string, string] => entry[1] !== null);
  } catch {
    // No readable embedded metadata.
  }
  return { width, height, embedded };
}

export async function readDetails(bucket: string, key: string): Promise<ImageDetails> {
  const [head, inside] = await Promise.all([
    s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key })),
    readEmbedded(bucket, key).catch(() => ({ width: null, height: null, embedded: [] })),
  ]);
  return {
    bucket,
    key,
    size: head.ContentLength ?? 0,
    lastModified: head.LastModified?.toISOString() ?? null,
    etag: head.ETag?.replaceAll('"', "") ?? null,
    contentEncoding: head.ContentEncoding ?? null,
    expires: head.Expires?.toISOString() ?? null,
    width: inside.width,
    height: inside.height,
    http: {
      ...EMPTY_HTTP,
      contentType: head.ContentType ?? "",
      cacheControl: head.CacheControl ?? "",
      contentDisposition: head.ContentDisposition ?? "",
      contentLanguage: head.ContentLanguage ?? "",
    },
    custom: Object.entries(head.Metadata ?? {})
      .map(([k, v]) => [k, decodeValue(v)] as [string, string])
      .sort(([a], [b]) => a.localeCompare(b)),
    embedded: inside.embedded,
  };
}

// ---- Resized copies -------------------------------------------------------
// The same copies `npm run images` makes (see scripts/generate-image-variants
// .mjs, which this mirrors), so a new upload loads fast straight away.

export async function makeVariants(bucket: string, key: string): Promise<number> {
  if (!RESIZABLE.test(key)) return 0;
  const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  const source = Buffer.from(await res.Body!.transformToByteArray());
  const isPng = /\.png$/i.test(key);
  const specs = Object.entries(variantConfig.variants) as [
    string,
    { width?: number; height?: number; quality: number },
  ][];
  await Promise.all(
    specs.map(async ([name, spec]) => {
      const body = await sharp(source, { failOn: "none" })
        .rotate()
        .resize({ width: spec.width, height: spec.height, fit: "inside", withoutEnlargement: true })
        .webp({ quality: isPng ? Math.max(spec.quality, 90) : spec.quality, effort: 5 })
        .toBuffer();
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: `${VARIANT_PREFIX}${name}/${key}.webp`,
          Body: body,
          ContentType: "image/webp",
          CacheControl: "public, max-age=31536000, immutable",
        })
      );
    })
  );
  return specs.length;
}
