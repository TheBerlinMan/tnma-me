"use client";

import { useLayoutEffect, useRef } from "react";

// About me, shown in the carousel's place. Exactly the carousel's 400px tall:
// the photo on the left fills the height, and the text on the right runs the
// full height, narrowed until it does (and scrolls if it runs longer even at
// full width, on narrower desktops); the pair sits centred in the space.
// Below lg there's no room side by side, so the photo and text stack inside
// the same 400px box, which scrolls.

export const ABOUT_PHOTO = "/about.webp";

// Narrowest the text column may get, however short the text.
const MIN_TEXT_WIDTH = 160;

/**
 * Side by side (lg and up), narrows the text column to the least width at
 * which the text still fits its 400px height, so it runs top to bottom
 * beside the photo. Refits when the space changes or the font arrives.
 */
function useFitTextHeight() {
  const outerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const outer = outerRef.current;
    const text = textRef.current;
    if (!outer || !text) return;
    const sideBySide = window.matchMedia("(min-width: 1024px)");

    const fits = (width: number) => {
      text.style.width = `${width}px`;
      return text.scrollHeight <= text.clientHeight;
    };

    const fit = () => {
      text.style.width = "";
      if (!sideBySide.matches) return;
      const widest = text.clientWidth;
      // Too long even at full width: leave it to scroll.
      if (text.scrollHeight > text.clientHeight) return;
      let lo = MIN_TEXT_WIDTH; // may not fit
      let hi = widest; // fits
      if (fits(lo)) return;
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        if (fits(mid)) hi = mid;
        else lo = mid;
      }
      text.style.width = `${hi}px`;
    };

    fit();
    let lastWidth = outer.clientWidth;
    const observer = new ResizeObserver(() => {
      if (outer.clientWidth === lastWidth) return;
      lastWidth = outer.clientWidth;
      fit();
    });
    observer.observe(outer);
    sideBySide.addEventListener("change", fit);
    document.fonts?.ready.then(fit);
    return () => {
      observer.disconnect();
      sideBySide.removeEventListener("change", fit);
    };
  }, []);

  return { outerRef, textRef };
}

const AboutSection = () => {
  const { outerRef, textRef } = useFitTextHeight();

  return (
    <div
      ref={outerRef}
      // Small screens: the phone's full height (not 400px), so the text shows
      // below the photo; it scrolls if it runs longer.
      className="no-scrollbar flex flex-col gap-8 overflow-y-auto max-md:h-full md:h-[400px] lg:flex-row lg:justify-center lg:gap-12 lg:overflow-visible"
    >
      {/* A plain img so the copy fetched ahead of time is reused as-is */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={ABOUT_PHOTO}
        alt="Me in profile, wearing yellow sunglasses and a white t-shirt, carrying a green bag"
        width={300}
        height={400}
        className="h-[400px] w-auto shrink-0 self-start rounded-sm"
        decoding="async"
      />
      {/* On narrower desktops the text can run past 400px; its scrollbar
          stays visible there so it doesn't look cut off. Otherwise whatever
          is left short of a whole line goes evenly between the paragraphs,
          so the last line sits on the bottom edge. */}
      <div
        ref={textRef}
        className="flex max-w-[26rem] flex-col gap-3 text-base font-light text-black lg:h-full lg:justify-between lg:overflow-y-auto"
      >
        <p>
          I was born in Paterson, New Jersey. My family is from the former
          Soviet Union and I&apos;m Jewish. I moved to NYC when I was 18, but
          now I&apos;m 30 and I also live in Brazil.
        </p>
        <p>
          I admire great design, passionate people, and nature.
        </p>
        <p>
          Dancing, watching movies, and working with my hands are the ways
          I&apos;ve learned to step outside of my brain.
        </p>
        <p>
          All I ever really want to be doing is creating, helping somebody, or
          admiring something.
        </p>
        <p>
          These things are individually meaningless, but they are the sum
          total of who I am and I think about that every day.
        </p>
      </div>
    </div>
  );
};

export default AboutSection;
