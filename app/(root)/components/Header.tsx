"use client";

import React, { useState, useCallback } from "react";
import Link from "next/link";

// 12-step color wheel, in wheel order: the complement of index i is i + 6.
const palette = [
  "#8f3b2f", // Brick (red)
  "#9c4f34", // Terracotta (red-orange)
  "#975727", // Burnt orange (orange)
  "#b5823a", // Amber (yellow-orange)
  "#c2a24e", // Ochre (yellow)
  "#666731", // Olive (yellow-green)
  "#4a6340", // Moss (green)
  "#3f665e", // Muted teal (blue-green)
  "#3e566b", // Slate (blue)
  "#4d4867", // Dusk (blue-violet)
  "#5b4462", // Plum (violet)
  "#6f3a4f", // Mulberry (red-violet)
];

const randomIndex = () => Math.floor(Math.random() * palette.length);

const Header = ({
  onLogoClick,
  logoHref = "/",
}: { onLogoClick?: () => void; logoHref?: string } = {}) => {
  const [colorIndex, setColorIndex] = useState(0);
  const [hovered, setHovered] = useState(false);

  const handleEnter = useCallback(() => {
    setColorIndex(randomIndex());
    setHovered(true);
  }, []);

  const handleLeave = useCallback(() => {
    setHovered(false);
  }, []);

  const logoColor = palette[colorIndex];
  const dateColor = palette[(colorIndex + palette.length / 2) % palette.length];

  return (
    <header className="mb-8">
      <div className="inline-block cursor-pointer">
        <Link
          href={logoHref}
          aria-label="TNMA"
          onClick={onLogoClick}
          onMouseEnter={handleEnter}
          onMouseLeave={handleLeave}
          className="block -ml-1 w-[80px] h-[26px] bg-black transition-colors duration-200"
          style={{
            backgroundColor: hovered ? logoColor : undefined,
            maskImage: "url(/tnma.svg)",
            WebkitMaskImage: "url(/tnma.svg)",
            maskSize: "contain",
            WebkitMaskSize: "contain",
            maskRepeat: "no-repeat",
            WebkitMaskRepeat: "no-repeat",
            maskPosition: "left center",
            WebkitMaskPosition: "left center",
          }}
        />
        <div
          className="text-sm text-gray-500 transition-colors duration-200"
          style={{ color: hovered ? dateColor : undefined }}
          onMouseEnter={handleEnter}
          onMouseLeave={handleLeave}
        >
          <p>b. 03131996</p>
        </div>
      </div>
    </header>
  );
};

export default Header;
