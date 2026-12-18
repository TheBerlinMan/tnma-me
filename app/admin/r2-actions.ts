"use server";

// The admin popups' calls to the server. Each one checks the /admin session
// first and only touches the galleries' own folders.

import { revalidateTag } from "next/cache";
import { isAdmin } from "@/lib/admin-auth";
import type { ImageDetails, MetadataEdit } from "@/lib/image-metadata";
import {
  cleanFileName,
  exists,
  isEditableKey,
  isGalleryFolder,
  makeVariants,
  problemWith,
  readDetails,
  signUpload,
  writeMetadata,
} from "@/lib/r2-admin";

type Failure = { ok: false; error: string };

const NOT_SIGNED_IN: Failure = { ok: false, error: "You're not logged in to /admin any more. Reload and log in." };

const failure = (error: unknown, what: string): Failure => {
  console.error(`/admin: ${what} failed:`, error);
  return { ok: false, error: `${what} failed: ${error instanceof Error ? error.message : String(error)}` };
};

/** Step 1 of an upload: checks the destination and name, and returns a URL the
 * browser PUTs the file to. */
export async function startUpload(input: {
  bucket: string;
  folder: string;
  fileName: string;
  contentType: string;
}): Promise<{ ok: true; key: string; url: string } | Failure> {
  if (!(await isAdmin())) return NOT_SIGNED_IN;
  if (!isGalleryFolder(input.bucket, input.folder)) {
    return { ok: false, error: "That folder isn't one of the galleries'." };
  }
  const name = cleanFileName(input.fileName);
  if (!name) return { ok: false, error: `"${input.fileName}" can't be used as a file name.` };
  const key = `${input.folder}/${name}`;
  try {
    if (await exists(input.bucket, key)) {
      return { ok: false, error: `${key} already exists. Rename the file to upload it alongside.` };
    }
    const url = await signUpload(input.bucket, key, input.contentType || "application/octet-stream");
    return { ok: true, key, url };
  } catch (error) {
    return failure(error, "Preparing the upload");
  }
}

/** Step 2, once the file is in R2: sets its metadata, makes its resized
 * copies, and refreshes the galleries' file lists. */
export async function finishUpload(input: {
  bucket: string;
  key: string;
  edit: MetadataEdit;
}): Promise<{ ok: true } | Failure> {
  if (!(await isAdmin())) return NOT_SIGNED_IN;
  if (!isEditableKey(input.bucket, input.key)) return { ok: false, error: "That isn't a gallery file." };
  const problem = problemWith(input.edit);
  if (problem) return { ok: false, error: problem };
  try {
    await writeMetadata(input.bucket, input.key, input.edit);
  } catch (error) {
    return failure(error, "Saving the metadata");
  }
  try {
    await makeVariants(input.bucket, input.key);
  } catch (error) {
    // The image still shows (resized on demand) until `npm run images`.
    console.error(`/admin: resized copies of ${input.bucket}/${input.key} failed:`, error);
  }
  revalidateTag("r2-listing");
  return { ok: true };
}

/** Everything known about one image, for the edit popup. */
export async function getImageDetails(input: {
  bucket: string;
  key: string;
}): Promise<{ ok: true; details: ImageDetails } | Failure> {
  if (!(await isAdmin())) return NOT_SIGNED_IN;
  if (!isEditableKey(input.bucket, input.key)) return { ok: false, error: "That isn't a gallery file." };
  try {
    return { ok: true, details: await readDetails(input.bucket, input.key) };
  } catch (error) {
    return failure(error, "Reading the image");
  }
}

/** Saves the edit popup's changes, then returns the image as it now is. */
export async function saveImageMetadata(input: {
  bucket: string;
  key: string;
  edit: MetadataEdit;
}): Promise<{ ok: true; details: ImageDetails } | Failure> {
  if (!(await isAdmin())) return NOT_SIGNED_IN;
  if (!isEditableKey(input.bucket, input.key)) return { ok: false, error: "That isn't a gallery file." };
  const problem = problemWith(input.edit);
  if (problem) return { ok: false, error: problem };
  try {
    await writeMetadata(input.bucket, input.key, input.edit);
    // A new title can move it in a gallery sorted by title.
    revalidateTag("r2-listing");
    return { ok: true, details: await readDetails(input.bucket, input.key) };
  } catch (error) {
    return failure(error, "Saving the metadata");
  }
}
