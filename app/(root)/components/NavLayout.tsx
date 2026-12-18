"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import Header from "@/app/(root)/components/Header";
import { galleries, galleryViews, sectionHref, type SectionView } from "@/lib/galleries";

// const websiteItems = [
//   { label: "tnma.me", href: "https://tnma.me" },
//   { label: "tnma.studio", href: "https://tnma.studio" },
//   { label: "doma.studio", href: "https://doma.studio" },
// ];

type NavLayoutProps = {
  children: React.ReactNode;
  /** Photography, Drawings, Sewing, About, Contact, Support and Commission open in the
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
  // A real link (so it can be opened in a new tab or shared), but a plain
  // click opens the section in place.
  const sectionLink = (section: SectionView, label: string) => (
    <Link
      key={section}
      href={sectionHref(section, homeHref)}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onSectionClick(section);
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
      {sectionLink("commission", "Commission")}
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

  return (
    <div className="min-h-screen flex flex-col md:justify-center p-6 md:p-24">
      {/* From md up the row is only as tall as its content, so both columns
          stretch to the content's height and the links can sit at its bottom;
          the page then centers it vertically. */}
      <div className="flex-1 md:flex-none flex flex-col md:flex-row md:gap-16">
        {/* Left column: logo and (from md up) the makings links at the top;
            About, Contact, Support and Commission at the bottom, level with
            the content's bottom edge */}
        <div className="flex flex-col md:shrink-0">
          <Header onLogoClick={onLogoClick} logoHref={homeHref} />
          <div className="hidden md:block fade-in">{makings}</div>
          <div className="hidden md:block mt-auto fade-in">{aboutContact}</div>
        </div>
        {/* Right column: the page's content (the links drop below it on small screens) */}
        <div className="min-w-0 flex-1 flex flex-col fade-in">
          {children}
          <div className="md:hidden mt-12">
            <div className="mb-6">{makings}</div>
            {aboutContact}
          </div>
        </div>
      </div>
    </div>
  );
};

export default NavLayout;
