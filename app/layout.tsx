import type { Metadata } from "next";
import { Jost } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { preconnect } from "react-dom";
import { publicImageOrigins } from "@/lib/r2-images";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

// Load Jost font with all available weights
const jost = Jost({
  subsets: ["latin"],
  display: "swap",
  weight: ["100", "200", "300", "400", "500", "600", "700", "800", "900"],
  variable: "--font-jost",
});

export const metadata: Metadata = {
  title: "TNMA",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Gallery images come straight from the R2 public domains; open those
  // connections while the page is still loading.
  publicImageOrigins.forEach((origin) => preconnect(origin));

  return (
    // suppressHydrationWarning: THEME_SCRIPT may add "dark" to the class
    // before React loads.
    <html lang="en" className={jost.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className={`min-h-screen font-sans ${jost.className}`}>
        <main className="min-h-screen max-w-[1200px] mx-auto w-full">{children}</main>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}


