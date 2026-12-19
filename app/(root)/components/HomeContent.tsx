"use client";

import { useEffect, useState, type ComponentType } from "react";
import ArtCarousel, { type CarouselSource } from "@/app/(root)/components/ArtCarousel";
import Icons from "@/app/(root)/components/Icons";
import NavLayout from "@/app/(root)/components/NavLayout";
import GalleryGrid, { preloadThumbnails } from "@/app/(root)/components/GalleryGrid";
import AboutSection, { ABOUT_PHOTO } from "@/app/(root)/components/AboutSection";
import ContactSection from "@/app/(root)/components/ContactSection";
import SupportSection from "@/app/(root)/components/SupportSection";
import { useVerticalSwipe } from "@/app/(root)/components/useVerticalSwipe";
import { galleryViews, sectionHref, sectionOrder, type GalleryView, type SectionView } from "@/lib/galleries";
import { dialogOpen } from "@/lib/dialog-open";
import type { EditTarget } from "@/app/admin/EditModal";
import type AdminToolsComponent from "@/app/admin/AdminTools";
import type { PokeLog } from "@/lib/pokes";

export type GalleryImages = { bucket: string; keys: string[] };

type HomeView = "carousel" | SectionView;

// Swiping moves through these in turn: the carousel, then the nav top to bottom.
const swipeOrder: HomeView[] = ["carousel", ...sectionOrder];

type HomeContentProps = {
  carouselImages: CarouselSource[];
  /** Every image of each gallery, in gallery order. */
  galleries: Record<GalleryView, GalleryImages>;
  initialView: HomeView;
  /** The page's own path (/ or /admin), which its links and address keep. */
  homeHref?: string;
  /** Admin mode (/admin, behind the password): adds the admin tools. */
  admin?: boolean;
  /** Admin mode: the pokes so far (Support's "Poke me"). */
  pokes?: PokeLog | null;
};

const HomeContent = ({
  carouselImages,
  galleries,
  initialView,
  homeHref = "/",
  admin = false,
  pokes = null,
}: HomeContentProps) => {
  const [view, setView] = useState<HomeView>(initialView);
  // The section on its way out, kept on screen while it rolls away.
  const [leaving, setLeaving] = useState<HomeView | null>(null);
  // No entrance animation on first load, only when switching.
  const [switched, setSwitched] = useState(false);
  // Which way the reel runs: 1 when moving down the nav (the new section
  // rises from below), -1 when moving up it (the new section drops in from
  // above). The carousel counts as above every section.
  const [direction, setDirection] = useState<1 | -1>(1);
  // A section clicked while a switch is still moving. It runs when the current
  // switch lands, rather than reversing the reel halfway (which made the two
  // sections jump and trade places).
  const [pending, setPending] = useState<HomeView | null>(null);
  // Where the reel is headed once any queued switch has run.
  const target = pending ?? view;

  // Admin mode only: the upload popup; edit mode (the pencil), in which
  // clicking a photo opens its details instead of zooming; and the photo
  // being edited.
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [pokesOpen, setPokesOpen] = useState(false);
  const pick = editMode ? (bucket: string, key: string) => setEditing({ bucket, key }) : undefined;

  // The admin popups' code, fetched only in admin mode, so the public page
  // never downloads it.
  const [AdminTools, setAdminTools] = useState<ComponentType<
    React.ComponentProps<typeof AdminToolsComponent>
  > | null>(null);
  useEffect(() => {
    if (!admin) return;
    import("@/app/admin/AdminTools").then((m) => setAdminTools(() => m.default));
  }, [admin]);

  // Escape leaves edit mode (once no popup is open: Escape closes that first).
  useEffect(() => {
    if (!editMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !dialogOpen()) setEditMode(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editMode]);

  // Once the page has settled, fetch the About photo and the first screenful
  // of every gallery, so a section has its images the moment it rolls in
  // instead of empty squares.
  useEffect(() => {
    const preload = () => {
      new Image().src = ABOUT_PHOTO;
      Object.values(galleries).forEach((g) => preloadThumbnails(g.bucket, g.keys));
    };
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(preload, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(preload, 1500);
    return () => clearTimeout(id);
  }, [galleries]);

  const startSwitch = (from: HomeView, next: HomeView) => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setLeaving(reducedMotion ? null : from);
    setSwitched(!reducedMotion);
    setDirection(swipeOrder.indexOf(next) > swipeOrder.indexOf(from) ? 1 : -1);
    setView(next);
  };

  const goTo = (next: HomeView) => {
    if (next === target) return;
    if (leaving) {
      // Mid-switch: remember it (or forget it, if that's where we're going anyway)
      setPending(next === view ? null : next);
      return;
    }
    startSwitch(view, next);
  };

  const onSwitchEnd = () => {
    setLeaving(null);
    if (pending && pending !== view) startSwitch(view, pending);
    setPending(null);
  };

  // Switch, keeping the address in step so a reload or shared link shows the
  // same view.
  const show = (next: HomeView) => {
    goTo(next);
    window.history.replaceState(null, "", next === "carousel" ? homeHref : sectionHref(next, homeHref));
  };

  // Clicking a section opens it in the carousel's place; clicking it again
  // brings the carousel back.
  const toggleSection = (section: SectionView) =>
    show(target === section ? "carousel" : section);

  // A swipe up on the trackpad (or the down arrow key) moves to the next
  // section, a swipe down (or the up arrow) to the previous one, just as
  // clicking them would. It stops at either end.
  useVerticalSwipe((direction) => {
    const next = swipeOrder[swipeOrder.indexOf(target) + direction];
    if (next) show(next);
  });

  const renderView = (v: HomeView) => {
    switch (v) {
      case "carousel":
        return <ArtCarousel images={carouselImages} onPick={pick} />;
      case "about":
        return <AboutSection />;
      case "contact":
        return <ContactSection />;
      case "support":
        return (
          <SupportSection contactHref={sectionHref("contact", homeHref)} onContact={() => show("contact")} />
        );
      default:
        return <GalleryGrid bucket={galleries[v].bucket} images={galleries[v].keys} onPick={pick} />;
    }
  };

  // Keyed by view, so the outgoing section stays the same mounted component
  // (keeping its scroll position) while it animates away.
  const shown = leaving ? [leaving, view] : [view];

  return (
    <NavLayout
      activeSection={target === "carousel" ? undefined : target}
      onSectionClick={toggleSection}
      onLogoClick={() => goTo("carousel")}
      homeHref={homeHref}
    >
      {/* Carousel, or the open section in its place, with the icons stacked
          at its bottom right (and in admin mode, the admin tools at its top
          right). On small screens it runs down to the bottom of the phone,
          and the icons sit at its top right instead (the menu button takes
          the bottom right). */}
      <div className="flex flex-row items-end gap-4 max-md:flex-1 max-md:items-start md:gap-6">
        {/* The window the sections roll through. On small screens it's as tall
            as the space left (never less than the sections' 400px), and each
            section is laid over it, so the carousel can fill it. */}
        <div
          className="relative min-w-0 flex-1 overflow-hidden max-md:min-h-[400px] max-md:self-stretch"
          style={{ "--reel-dir": direction } as React.CSSProperties}
        >
          {shown.map((v) => {
            const isLeaving = v !== view;
            return (
              <div
                key={v}
                className={
                  isLeaving
                    ? "slot-out absolute inset-x-0 top-0 max-md:bottom-0"
                    : `max-md:absolute max-md:inset-0 ${switched ? "slot-in" : ""}`
                }
                aria-hidden={isLeaving || undefined}
                onAnimationEnd={
                  isLeaving
                    ? (e) => {
                        if (e.target === e.currentTarget) onSwitchEnd();
                      }
                    : undefined
                }
              >
                {renderView(v)}
              </div>
            );
          })}
        </div>
        <Icons
          admin={admin}
          onUpload={() => {
            setEditMode(false);
            setUploadOpen(true);
          }}
          onEdit={() => setEditMode((on) => !on)}
          editActive={editMode}
          pokeCount={admin && pokes ? pokes.count : undefined}
          onPokes={() => {
            setEditMode(false);
            setPokesOpen(true);
          }}
        />
      </div>
      {admin && AdminTools && (
        <AdminTools
          uploadOpen={uploadOpen}
          onCloseUpload={() => setUploadOpen(false)}
          defaultGallery={(galleryViews as string[]).includes(target) ? (target as GalleryView) : "photography"}
          onUploaded={(gallery) => show(gallery)}
          editMode={editMode}
          editing={editing}
          onCloseEdit={() => setEditing(null)}
          pokes={pokes}
          pokesOpen={pokesOpen}
          onClosePokes={() => setPokesOpen(false)}
        />
      )}
    </NavLayout>
  );
};

export default HomeContent;
