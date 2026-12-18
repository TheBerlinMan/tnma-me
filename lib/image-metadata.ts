// What the admin upload and edit popups read and write for an R2 image.
// Shared by the browser and the server, so nothing here touches R2.

/** The HTTP headers R2 stores with a file, which it sends back when the file
 * is served. All editable. */
export type HttpFields = {
  contentType: string;
  cacheControl: string;
  contentDisposition: string;
  contentLanguage: string;
};

/** A change to a file's metadata: its headers and its custom key/value pairs
 * (R2's "custom metadata", sent as x-amz-meta-* headers). */
export type MetadataEdit = {
  http: HttpFields;
  custom: [string, string][];
};

/** Everything known about one image, for the edit popup. */
export type ImageDetails = {
  bucket: string;
  key: string;
  /** Read-only: what R2 keeps about the file itself. */
  size: number;
  lastModified: string | null;
  etag: string | null;
  contentEncoding: string | null;
  expires: string | null;
  width: number | null;
  height: number | null;
  /** Editable. */
  http: HttpFields;
  custom: [string, string][];
  /** Read-only: what's written inside the photo (EXIF, GPS, IPTC, XMP), as
   * label/value pairs. */
  embedded: [string, string][];
};

export const EMPTY_HTTP: HttpFields = {
  contentType: "",
  cacheControl: "",
  contentDisposition: "",
  contentLanguage: "",
};

export const HTTP_FIELD_LABELS: Record<keyof HttpFields, string> = {
  contentType: "Content-Type",
  cacheControl: "Cache-Control",
  contentDisposition: "Content-Disposition",
  contentLanguage: "Content-Language",
};

/** Custom fields offered as one-click additions. Any other key works too. */
export const SUGGESTED_FIELDS = [
  "title",
  "caption",
  "alt",
  "date",
  "location",
  "series",
  "medium",
  "camera",
  "film",
  "notes",
];

/** R2/S3 metadata keys travel as HTTP header names, so keep them simple:
 * lowercase letters, digits and hyphens. */
export const isValidMetaKey = (key: string) => /^[a-z0-9][a-z0-9-]*$/.test(key);

/** Total size R2 allows for one file's custom metadata. */
export const MAX_METADATA_BYTES = 2048;

/** What's wrong with an edit's custom fields, checked before sending (the
 * server checks again, size included). Empty rows are left out on save. */
export function customProblem(custom: [string, string][]): string | null {
  const seen = new Set<string>();
  for (const [key] of custom) {
    if (!key) continue;
    if (!isValidMetaKey(key)) return `"${key}": names take lowercase letters, digits and hyphens.`;
    if (seen.has(key)) return `"${key}" is there twice.`;
    seen.add(key);
  }
  return null;
}

/** An edit as it's sent: empty custom rows dropped, values trimmed. */
export const cleanEdit = (edit: MetadataEdit): MetadataEdit => ({
  http: edit.http,
  custom: edit.custom
    .filter(([key]) => key.trim() !== "")
    .map(([key, value]) => [key.trim(), value.trim()]),
});
