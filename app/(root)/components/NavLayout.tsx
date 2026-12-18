"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import Header from "@/app/(root)/components/Header";
import { SocialLinks } from "@/app/(root)/components/Icons";
import ThemeToggle from "@/app/(root)/components/ThemeToggle";
import { galleries, galleryViews, sectionHref, type SectionView } from "@/lib/galleries";

// const websiteItems = [
//   { label: "tnma.me", href: "https://tnma.me" },
//   { label: "tnma.studio", href: "https://tnma.studio" },
//   { label: "doma.studio", href: "https://doma.studio" },
// ];

/** How long the mobile menu takes to close; keep equal to .menu-out in
 * globals.css. */
const MENU_CLOSE_MS = 350;

type NavLayoutProps = {
  children: React.ReactNode;
  /** Photography, Drawings, Sewing, About, Contact and Support open in the
   * carousel's place instead of loading a page. */
  onSectionClick: (section: SectionView) => void;
  activeSection?: SectionView;
  onLogoClick?: () => void;
  /** The page's own path (/ or /admin), which the links point under. */
  homeHref?: string;
};

/**
 * The landing page shell: the left-hand nav (logo, makings, about/contact)
 * beside the carousel or whichever section is open in its place.
 */
const NavLayout = ({
  children,
  onSectionClick,
  activeSection,
  onLogoClick,
  homeHref = "/",
}: NavLayoutProps) => {
  const menuRef = useRef<HTMLDialogElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // Closing plays the opening in reverse (see .menu-out) before the menu
  // actually closes.
  const [menuClosing, setMenuClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(closeTimer.current), []);
  const openMenu = () => {
    clearTimeout(closeTimer.current);
    setMenuClosing(false);
    if (!menuRef.current?.open) menuRef.current?.showModal();
    setMenuOpen(true);
  };
  const closeMenu = () => {
    const menu = menuRef.current;
    if (!menu?.open || menuClosing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      menu.close();
      return;
    }
    setMenuClosing(true);
    closeTimer.current = setTimeout(() => menu.close(), MENU_CLOSE_MS);
  };

  // While the menu is open the page behind it stays put, and growing the
  // window to the desktop layout (where the links are always out) closes it.
  useEffect(() => {
    if (!menuOpen) return;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    const desktop = window.matchMedia("(min-width: 768px)");
    const onChange = () => desktop.matches && menuRef.current?.close();
    desktop.addEventListener("change", onChange);
    return () => {
      root.style.overflow = before;
      desktop.removeEventListener("change", onChange);
    };
  }, [menuOpen]);

  // A real link (so it can be opened in a new tab or shared), but a plain
  // click opens the section in place (and closes the menu, if it's open).
  const sectionLink = (section: SectionView, label: string) => (
    <Link
      key={section}
      href={sectionHref(section, homeHref)}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onSectionClick(section);
        closeMenu();
      }}
      aria-current={activeSection === section ? "page" : undefined}
      data-label={label}
      // The open section is bold. The invisible, zero-height bold copy (::after)
      // makes every link as wide as its bold version, so turning bold never
      // shifts the column or the content beside it.
      className={`inline-flex flex-col after:invisible after:h-0 after:overflow-hidden after:font-medium after:content-[attr(data-label)] ${
        activeSection === section ? "font-medium" : "hover:underline"
      }`}
    >
      {label}
    </Link>
  );

  const aboutContact = (
    <div className="flex flex-col items-start font-light">
      {/* <Link href="https://tnma.studio" className="hover:underline">View my store</Link> */}
      {sectionLink("about", "About")}
      {sectionLink("contact", "Contact")}
      {sectionLink("support", "Support")}
    </div>
  );

  const makings = (
    <div className="flex flex-col items-start font-light">
      {galleryViews.map((gallery) => sectionLink(gallery, galleries[gallery].label))}
      {/* {websiteItems.map((item) => (
        <Link key={item.label} href={item.href} className="hover:underline group">
          <span className="hidden group-hover:inline text-gray-500 text-xs">https://www.</span>{item.label}
        </Link>
      ))} */}
      {/* The only link that leaves the site; the arrow says so */}
      <Link href="https://software.tnma.me" className="inline-flex items-center gap-0.5 hover:underline">
        Software
        <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden="true" />
        <span className="sr-only">(opens software.tnma.me)</span>
      </Link>
    </div>
  );

  // The menu button (bottom right) and close button (top right, level with
  // the logo): their 24px icons flush with the page's padding, with a 44px
  // tap target around them.
  const cornerButtonClass = "absolute right-[14px] z-10 p-2.5 cursor-pointer";

  return (
    // Small screens: at least the phone's visible height (dvh, which leaves out
    // the browser's toolbars), so the content can fill down to the bottom.
    <div className="relative min-h-dvh md:min-h-screen flex flex-col md:justify-center p-6 md:p-24">
      {/* Small screens: the links live behind this button, in the bottom
          right under the social icons */}
      <button
        type="button"
        onClick={openMenu}
        aria-label="Open menu"
        aria-expanded={menuOpen}
        aria-controls="nav-menu"
        className={`${cornerButtonClass} bottom-[14px] md:hidden`}
      >
        <Menu size={24} strokeWidth={2.25} aria-hidden="true" />
      </button>
      {/* Light/dark, small screens: just above the menu button (centered on
          it, spaced like the social icons). From md up it's at the top of the
          icons column beside the content (see Icons). */}
      <ThemeToggle className="absolute bottom-[50px] right-4 z-10 md:hidden" />
      {/* The menu: covers the page, keeping the logo where it was, with the
          close button in the top right, the links in the bottom right and
          the social icons in the bottom left */}
      <dialog
        id="nav-menu"
        ref={menuRef}
        onClose={() => {
          clearTimeout(closeTimer.current);
          setMenuOpen(false);
          setMenuClosing(false);
        }}
        // Escape: close softly too, rather than at once.
        onCancel={(e) => {
          e.preventDefault();
          closeMenu();
        }}
        aria-label="Menu"
        className={`${menuClosing ? "menu-out pointer-events-none " : ""}menu-in fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-white p-6 text-black backdrop:bg-transparent md:hidden`}
      >
        <button
          type="button"
          onClick={closeMenu}
          aria-label="Close menu"
          autoFocus
          className={`${cornerButtonClass} top-[15px]`}
        >
          <X size={24} strokeWidth={2.25} aria-hidden="true" />
        </button>
        <div className="menu-rise absolute bottom-6 left-6">
          <SocialLinks />
        </div>
        <Header
          onLogoClick={() => {
            onLogoClick?.();
            closeMenu();
          }}
          logoHref={homeHref}
        />
        {/* No hover underline here: the tap that opened the menu lands right
            where Support appears, and phones keep that "hover" stuck on */}
        <nav className="menu-rise absolute bottom-6 right-6 text-right text-lg [&_a:hover]:no-underline [&_div]:items-end [&_div]:gap-2">
          <div className="mb-8">{makings}</div>
          {aboutContact}
        </nav>
      </dialog>
      {/* From md up the row is only as tall as its content, so both columns
          stretch to the content's height and the links can sit at its bottom;
          the page then centers it vertically. */}
      <div className="flex-1 md:flex-none flex flex-col md:flex-row md:gap-16">
        {/* Left column: logo and (from md up) the makings links at the top;
            About, Contact and Support at the bottom, level with
            the content's bottom edge */}
        <div className="flex flex-col md:shrink-0">
          {/* Small screens: close above the content (8px, like the gaps
              between thumbnails) */}
          <Header onLogoClick={onLogoClick} logoHref={homeHref} className="mb-2 md:mb-8" />
          <div className="hidden md:block fade-in">{makings}</div>
          <div className="hidden md:block mt-auto fade-in">{aboutContact}</div>
        </div>
        {/* Right column: the page's content (on small screens the links are
            in the menu instead) */}
        <div className="min-w-0 flex-1 flex flex-col fade-in">{children}</div>
      </div>
    </div>
  );
};

export default NavLayout;
