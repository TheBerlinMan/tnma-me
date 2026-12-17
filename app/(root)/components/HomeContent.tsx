"use client";

import { useEffect, useState } from "react";
import ArtCarousel, { type CarouselSource } from "@/app/(root)/components/ArtCarousel";
import Icons from "@/app/(root)/components/Icons";
import NavLayout from "@/app/(root)/components/NavLayout";
import GalleryGrid, { preloadThumbnails } from "@/app/(root)/components/GalleryGrid";
import AboutSection, { ABOUT_PHOTO } from "@/app/(root)/components/AboutSection";
import ContactSection from "@/app/(root)/components/ContactSection";
import SupportSection from "@/app/(root)/components/SupportSection";
import { useVerticalSwipe } from "@/app/(root)/components/useVerticalSwipe";
import { sectionHref, sectionOrder, type GalleryView, type SectionView } from "@/lib/galleries";

export type GalleryImages = { bucket: string; keys: string[] };

type HomeView = "carousel" | SectionView;

// Swiping moves through these in turn: the carousel, then the nav top to bottom.
const swipeOrder: HomeView[] = ["carousel", ...sectionOrder];

type HomeContentProps = {
  carouselImages: CarouselSource[];
  /** Every image of each gallery, in gallery order. */
  galleries: Record<GalleryView, GalleryImages>;
  initialView: HomeView;
};

const HomeContent = ({ carouselImages, galleries, initialView }: HomeContentProps) => {
  const [view, setView] = useState<HomeView>(initialView);
  // The section on its way out, kept on screen while it rolls away.
  const [leaving, setLeaving] = useState<HomeView | null>(null);
  // No entrance animation on first load, only when switching.
  const [switched, setSwitched] = useState(false);
  // A section clicked while a switch is still moving. It runs when the current
  // switch lands, rather than reversing the reel halfway (which made the two
  // sections jump and trade places).
  const [pending, setPending] = useState<HomeView | null>(null);
  // Where the reel is headed once any queued switch has run.
  const target = pending ?? view;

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
    window.history.replaceState(null, "", next === "carousel" ? "/" : sectionHref(next));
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
        return <ArtCarousel images={carouselImages} />;
      case "about":
        return <AboutSection />;
      case "contact":
        return <ContactSection />;
      case "support":
        return <SupportSection />;
      case "commission":
        return <ContactSection variant="commission" />;
      default:
        return <GalleryGrid bucket={galleries[v].bucket} images={galleries[v].keys} />;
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
    >
      {/* Carousel, or the open section in its place, with the icons stacked
          at its bottom right */}
      <div className="flex flex-row items-end gap-4 md:gap-6">
        {/* The window the sections roll through */}
        <div className="relative min-w-0 flex-1 overflow-hidden">
          {shown.map((v) => {
            const isLeaving = v !== view;
            return (
              <div
                key={v}
                className={
                  isLeaving
                    ? "slot-out absolute inset-x-0 top-0"
                    : switched
                      ? "slot-in"
                      : undefined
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
        <Icons />
      </div>
    </NavLayout>
  );
};

export default HomeContent;
