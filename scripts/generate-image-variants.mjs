#!/usr/bin/env node
// Pre-generates resized WebP copies of every image in the R2 buckets so the
// site can serve them straight from the buckets' public domains instead of
// resizing on demand.
//
//   npm run images                 generate whatever is missing or out of date
//   npm run images -- --dry-run    report what would be generated
//   npm run images -- --force      regenerate everything
//   npm run images -- --bucket myphotos
//
// Run it after uploading new images. Until you do, new images still show up:
// the site falls back to the on-demand /api/image route for them.
//
// Variants are written to `<prefix>/<variant>/<original key>.webp` in the same
// bucket (sizes live in lib/image-variants.json). Originals are never touched.
// Variants are served with a one-year immutable cache, so replacing an original
// under the same name needs a Cloudflare cache purge to show up everywhere.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  S3Client,
  ListObjectsV2Command,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import sharp from "sharp";

const root = fileURLToPath(new URL("..", import.meta.url));
const config = JSON.parse(
  readFileSync(`${root}lib/image-variants.json`, "utf8")
);
const PREFIX = `${config.prefix}/`;
const BUCKETS = ["myphotos", "mydrawings", "mydesigns"];
const CONCURRENCY = 6;
const RESIZABLE = /\.(jpe?g|png|webp)$/i;

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const force = args.includes("--force");
const bucketArg = args.includes("--bucket")
  ? args[args.indexOf("--bucket") + 1]
  : null;

try {
  process.loadEnvFile(`${root}.env.local`);
} catch {
  // Fall through: the variables may already be in the environment.
}
for (const name of ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"]) {
  if (!process.env[name]) {
    console.error(`Missing ${name} (expected in .env.local)`);
    process.exit(1);
  }
}

const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

async function listAll(bucket) {
  const objects = [];
  let token;
  do {
    const page = await s3.send(
      new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token })
    );
    objects.push(...(page.Contents ?? []));
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return objects;
}

async function renderVariant(source, sourceKey, spec) {
  const isPng = /\.png$/i.test(sourceKey);
  return sharp(source, { failOn: "none" })
    .rotate()
    .resize({
      width: spec.width,
      height: spec.height,
      fit: "inside",
      withoutEnlargement: true,
    })
    // PNGs here are screenshots and line art, where lossy artifacts show first.
    .webp({ quality: isPng ? Math.max(spec.quality, 90) : spec.quality, effort: 5 })
    .toBuffer();
}

async function processBucket(bucket) {
  const objects = await listAll(bucket);
  const existing = new Map(
    objects
      .filter((o) => o.Key.startsWith(PREFIX))
      .map((o) => [o.Key, o.LastModified])
  );
  const originals = objects.filter(
    (o) => !o.Key.startsWith(PREFIX) && !o.Key.endsWith("/")
  );
  const images = originals.filter((o) => RESIZABLE.test(o.Key));
  const skipped = originals.filter((o) => !RESIZABLE.test(o.Key));

  const jobs = [];
  for (const original of images) {
    const missing = Object.entries(config.variants).filter(([name]) => {
      const made = existing.get(`${PREFIX}${name}/${original.Key}.webp`);
      return force || !made || made < original.LastModified;
    });
    if (missing.length) jobs.push({ original, missing });
  }

  const sourceBytes = jobs.reduce((sum, j) => sum + j.original.Size, 0);
  console.log(
    `\n${bucket}: ${images.length} images, ${jobs.length} need variants` +
      ` (${(sourceBytes / 1e6).toFixed(0)} MB of originals to read)` +
      (skipped.length
        ? `; leaving ${skipped.length} non-resizable file(s) alone: ${skipped
            .slice(0, 5)
            .map((o) => o.Key)
            .join(", ")}${skipped.length > 5 ? ", …" : ""}`
        : "")
  );
  if (dryRun || jobs.length === 0) return { made: 0, failed: [] };

  let done = 0;
  let made = 0;
  let outBytes = 0;
  const failed = [];
  const queue = [...jobs];
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const { original, missing } = job;
      try {
        const res = await s3.send(
          new GetObjectCommand({ Bucket: bucket, Key: original.Key })
        );
        const source = Buffer.from(await res.Body.transformToByteArray());
        for (const [name, spec] of missing) {
          const key = `${PREFIX}${name}/${original.Key}.webp`;
          const body = await renderVariant(source, original.Key, spec);
          await s3.send(
            new PutObjectCommand({
              Bucket: bucket,
              Key: key,
              Body: body,
              ContentType: "image/webp",
              CacheControl: "public, max-age=31536000, immutable",
            })
          );
          made++;
          outBytes += body.length;
        }
      } catch (error) {
        failed.push(`${bucket}/${original.Key}: ${error.message}`);
      }
      done++;
      if (done % 20 === 0 || done === jobs.length) {
        console.log(`  ${bucket}: ${done}/${jobs.length} images`);
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  console.log(
    `  ${bucket}: wrote ${made} variants, ${(outBytes / 1e6).toFixed(1)} MB`
  );
  return { made, failed };
}

const failures = [];
for (const bucket of bucketArg ? [bucketArg] : BUCKETS) {
  try {
    const { failed } = await processBucket(bucket);
    failures.push(...failed);
  } catch (error) {
    failures.push(`${bucket}: ${error.message}`);
  }
}

if (failures.length) {
  console.error(`\n${failures.length} failure(s):`);
  for (const line of failures) console.error(`  ${line}`);
  process.exit(1);
}
console.log(dryRun ? "\nDry run: nothing written." : "\nDone.");
