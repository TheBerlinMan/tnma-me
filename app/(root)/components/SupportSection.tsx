import { ArrowUpRight } from "lucide-react";

// TODO: the real donation page (Ko-fi, Buy Me a Coffee, Patreon…).
const SUPPORT_URL = "#";

/**
 * Support, shown in the carousel's place: a few words and a button out to the
 * donation page, exactly the carousel's 400px tall, centred side to side in
 * the space from lg up (like About).
 */
const SupportSection = () => (
  <div className="flex h-[400px] max-w-md flex-col gap-3 font-light text-black lg:mx-auto">
    {/* TODO: placeholder text */}
    <p>
      If you like what I make and want to see more of it, you can support my
      work here.
    </p>
    <p>Every bit helps me keep making things. Thank you.</p>
    <a
      href={SUPPORT_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-3 inline-flex w-full items-center justify-center gap-1 border border-gray-300 px-3 py-2 text-base md:text-sm transition-colors hover:border-black hover:bg-black hover:text-white"
    >
      Support my work
      <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden="true" />
    </a>
  </div>
);

export default SupportSection;
