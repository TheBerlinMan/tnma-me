import Link from "next/link";

const Header = ({
  onLogoClick,
  logoHref = "/",
  className = "mb-8",
}: {
  onLogoClick?: () => void;
  logoHref?: string;
  /** Its spacing (by default 32px below it). */
  className?: string;
} = {}) => (
  <header className={className}>
    <div className="inline-block">
      <Link
        href={logoHref}
        aria-label="TNMA"
        onClick={onLogoClick}
        className="block -ml-1 w-[80px] h-[26px] bg-black"
        style={{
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
      <div className="text-sm text-gray-500">
        <p>b. 03131996</p>
      </div>
    </div>
  </header>
);

export default Header;
