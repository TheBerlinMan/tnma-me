// About me, shown in the carousel's place. Exactly the carousel's 400px tall:
// the photo fills the height and the text starts at its top edge (and scrolls
// if it runs longer, on narrower desktops). Below lg there's no room side by
// side, so the photo and text stack inside the same 400px box, which scrolls.

export const ABOUT_PHOTO = "/about.webp";

const AboutSection = () => (
  <div className="no-scrollbar flex h-[400px] flex-col gap-8 overflow-y-auto lg:flex-row lg:gap-12 lg:overflow-visible">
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
    {/* On narrower desktops the text can run past 400px; its scrollbar stays
        visible there so it doesn't look cut off. */}
    <div className="flex max-w-[26rem] flex-col gap-3 text-base font-light text-black lg:h-full lg:overflow-y-auto">
      <p>
        I was born in New Jersey, I moved to NYC when I was 18, and now I
        live in Brazil. My family is from the former Soviet Union, and
        I&apos;m Jewish.
      </p>
      <p>
        I enjoy doing a lot of different things.
      </p>
      <p>
        I admire great design, passionate people, and nature.
      </p>
      <p>
        Dancing, watching movies, and working with my hands are the ways
        I&apos;ve learned to step outside of my brain.
      </p>
      <p>
        All I ever really want to be doing is creating something, helping
        somebody, or admiring something.
      </p>
      <p>
        All these things are individually meaningless, but they are the
        sum total of who I am and I think about that every day.
      </p>
    </div>
  </div>
);

export default AboutSection;
