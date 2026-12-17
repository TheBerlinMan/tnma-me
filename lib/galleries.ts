// The galleries (Photography, Drawings, Sewing) that open in place of the
// landing-page carousel.
// Each one is a single R2 bucket; its folders are shown in this order.

export type GalleryView = "photography" | "drawings" | "sewing";

export type Gallery = { label: string; bucket: string; folders: string[] };

export const galleries: Record<GalleryView, Gallery> = {
  photography: {
    label: "Photography",
    bucket: "myphotos",
    folders: ["ilike1", "ilike2", "ilike3", "ilike4"],
  },
  drawings: {
    label: "Drawings",
    bucket: "mydrawings",
    folders: ["AnxietySeries", "CangalhaSeries"],
  },
  sewing: {
    label: "Sewing",
    bucket: "mydesigns",
    folders: ["Sewing"],
  },
};

export const galleryViews = Object.keys(galleries) as GalleryView[];

// Every nav section that opens in the carousel's place: About, Contact,
// Support and Commission, plus the galleries.
export type InfoView = "about" | "contact" | "support" | "commission";
export type SectionView = InfoView | GalleryView;

const infoViews: InfoView[] = ["about", "contact", "support", "commission"];

export const isSectionView = (value: unknown): value is SectionView =>
  typeof value === "string" &&
  (value in galleries || (infoViews as string[]).includes(value));

/** Every section in nav order (top to bottom), for swiping through them. */
export const sectionOrder: SectionView[] = [...infoViews, ...galleryViews];

/** The landing page with a section already open. */
export const sectionHref = (view: SectionView) => `/?view=${view}`;
