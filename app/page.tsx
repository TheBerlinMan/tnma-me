import { ListObjectsV2Command } from "@aws-sdk/client-s3";
import { unstable_cache } from "next/cache";
import { s3 } from "@/lib/utils";
import imageVariants from "@/lib/image-variants.json";
import { galleries, galleryViews, isSectionView, type GalleryView } from "@/lib/galleries";
import HomeContent, { type GalleryImages } from "@/app/(root)/components/HomeContent";
import type { CarouselSource } from "@/app/(root)/components/ArtCarousel";

// Render per request so the carousel order reshuffles on every visit; the R2
// listings themselves are cached below, so no R2 round trip happens per view.
export const dynamic = "force-dynamic";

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
  { revalidate: 3600 }
);

/** One gallery's images, folder by folder. An unreachable folder is left out. */
async function listGallery(view: GalleryView): Promise<GalleryImages> {
  const { bucket, folders } = galleries[view];
  const lists = await Promise.all(
    folders.map((folder) =>
      listFolder(bucket, folder).catch((error) => {
        console.error(`Error listing ${bucket}/${folder}:`, error);
        return [] as string[];
      })
    )
  );
  return { bucket, keys: lists.flat() };
}

function shuffle<T>(arr: T[]): T[] {
  const shuffled = [...arr];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

const Home = async ({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[] }>;
}) => {
  const { view } = await searchParams;
  const initialView = isSectionView(view) ? view : "carousel";

  const lists = await Promise.all(galleryViews.map(listGallery));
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
    />
  );
};

export default Home;
