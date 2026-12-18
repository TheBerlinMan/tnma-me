import { HeadObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { unstable_cache } from "next/cache";
import { s3 } from "@/lib/utils";
import imageVariants from "@/lib/image-variants.json";
import { decodeValue } from "@/lib/r2-metadata-encoding";
import { readPokes } from "@/lib/pokes";
import { galleries, galleryViews, isSectionView, type GalleryView } from "@/lib/galleries";
import HomeContent, { type GalleryImages } from "@/app/(root)/components/HomeContent";
import type { CarouselSource } from "@/app/(root)/components/ArtCarousel";

const MAX_CAROUSEL_IMAGES = 40;

/** Every file in one bucket folder, in R2's (alphabetical) order. */
const listFolder = unstable_cache(
  async (bucket: string, folder: string): Promise<string[]> => {
    const data = await s3.send(
      new ListObjectsV2Command({ Bucket: bucket, Prefix: `${folder}/` })
    );
    return (data.Contents ?? [])
      .map((obj) => obj.Key)
      .filter(
        (key): key is string =>
          Boolean(key) &&
          !key!.endsWith("/") &&
          !key!.startsWith(`${imageVariants.prefix}/`)
      );
  },
  ["r2-folder-list"],
  // An admin upload refreshes the lists at once (revalidateTag "r2-listing").
  { revalidate: 3600, tags: ["r2-listing"] }
);

/** Each file's `title` metadata ("" if it has none). The listing doesn't
 * carry metadata, so this asks for each file's headers. Cached like the
 * listing, and refreshed with it when /admin saves or uploads. */
const readTitles = unstable_cache(
  async (bucket: string, keys: string[]): Promise<string[]> =>
    Promise.all(
      keys.map(async (key) => {
        try {
          const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
          return decodeValue(head.Metadata?.title ?? "").trim();
        } catch (error) {
          console.error(`Error reading the title of ${bucket}/${key}:`, error);
          return "";
        }
      })
    ),
  ["r2-titles"],
  { revalidate: 3600, tags: ["r2-listing"] }
);

const byNumberAware = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

/** Keys ordered by title; untitled ones last, by name. */
async function sortByTitle(bucket: string, keys: string[]): Promise<string[]> {
  const titles = await readTitles(bucket, keys);
  return keys
    .map((key, i) => ({ key, title: titles[i] }))
    .sort((a, b) =>
      a.title && b.title
        ? byNumberAware(a.title, b.title) || byNumberAware(a.key, b.key)
        : a.title
          ? -1
          : b.title
            ? 1
            : byNumberAware(a.key, b.key)
    )
    .map(({ key }) => key);
}

/** One gallery's images, folder by folder. An unreachable folder is left out. */
async function listGallery(view: GalleryView): Promise<GalleryImages> {
  const { bucket, folders, sortBy } = galleries[view];
  const lists = await Promise.all(
    folders.map((folder) =>
      listFolder(bucket, folder).catch((error) => {
        console.error(`Error listing ${bucket}/${folder}:`, error);
        return [] as string[];
      })
    )
  );
  const keys = lists.flat();
  return { bucket, keys: sortBy === "title" ? await sortByTitle(bucket, keys) : keys };
}

function shuffle<T>(arr: T[]): T[] {
  const shuffled = [...arr];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * The landing page: the carousel, or the section named by `view`, beside the
 * nav. Served at / and (behind the password, with `admin` on) at /admin;
 * `homeHref` is the page's own path, so its links and address stay there.
 */
const Landing = async ({
  view,
  homeHref = "/",
  admin = false,
}: {
  view?: string | string[];
  homeHref?: string;
  admin?: boolean;
}) => {
  const initialView = isSectionView(view) ? view : "carousel";

  const [lists, pokes] = await Promise.all([
    Promise.all(galleryViews.map(listGallery)),
    // Only /admin shows (or ever sends the page) the pokes.
    admin
      ? readPokes().catch((error) => {
          console.error("Reading the pokes failed:", error);
          return null;
        })
      : null,
  ]);
  const galleryImages = Object.fromEntries(
    galleryViews.map((v, i) => [v, lists[i]])
  ) as Record<GalleryView, GalleryImages>;

  // The carousel shows a shuffled sample of the photographs; each gallery grid
  // shows everything, in the same order as its own page.
  const photos = galleryImages.photography;
  const carouselImages: CarouselSource[] = shuffle(
    photos.keys.map((key) => ({ key, bucket: photos.bucket }))
  ).slice(0, MAX_CAROUSEL_IMAGES);

  return (
    <HomeContent
      carouselImages={carouselImages}
      galleries={galleryImages}
      initialView={initialView}
      homeHref={homeHref}
      admin={admin}
      pokes={pokes}
    />
  );
};

export default Landing;
