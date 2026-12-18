// "Poke me" (Support): every poke is counted in a small JSON file in R2,
// mydesigns/_admin/pokes.json. That bucket has no public address, so the file
// is only read by the server (for /admin). Server only.

import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { s3 } from "@/lib/utils";

const BUCKET = "mydesigns";
const KEY = "_admin/pokes.json";

/** How many recent pokes keep their name and time. */
const RECENT = 100;
export const MAX_POKE_NAME = 200;

export type Poke = { name: string; at: string };
export type PokeLog = { count: number; recent: Poke[] };

const EMPTY: PokeLog = { count: 0, recent: [] };

const status = (error: unknown) =>
  (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;

async function read(): Promise<{ log: PokeLog; etag: string | null }> {
  try {
    const res = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: KEY }));
    const parsed = JSON.parse((await res.Body?.transformToString()) ?? "{}") as Partial<PokeLog>;
    return {
      log: {
        count: typeof parsed.count === "number" ? parsed.count : 0,
        recent: Array.isArray(parsed.recent) ? parsed.recent : [],
      },
      etag: res.ETag ?? null,
    };
  } catch (error) {
    if (status(error) === 404) return { log: EMPTY, etag: null };
    throw error;
  }
}

/** The count and recent pokes. */
export const readPokes = async (): Promise<PokeLog> => (await read()).log;

/**
 * Counts one poke. The file is only written if nobody else wrote it since it
 * was read (else read again and retry), so pokes at the same moment all
 * count.
 */
export async function addPoke(name: string): Promise<void> {
  for (let attempt = 0; attempt < 10; attempt++) {
    // After a clash, wait a moment (longer each time, and random, so the
    // pokes that clashed don't clash again).
    if (attempt > 0) await new Promise((r) => setTimeout(r, Math.random() * 100 * attempt));
    const { log, etag } = await read();
    const next: PokeLog = {
      count: log.count + 1,
      recent: [{ name, at: new Date().toISOString() }, ...log.recent].slice(0, RECENT),
    };
    try {
      await s3.send(
        new PutObjectCommand({
          Bucket: BUCKET,
          Key: KEY,
          Body: JSON.stringify(next),
          ContentType: "application/json",
          CacheControl: "no-store",
          ...(etag ? { IfMatch: etag } : { IfNoneMatch: "*" }),
        })
      );
      return;
    } catch (error) {
      // Someone else's poke landed first: go again.
      if (status(error) === 412) continue;
      throw error;
    }
  }
  throw new Error("Too many pokes at once.");
}
