import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Noto_Sans } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { ClockToggle } from "@/components/ClockToggle";
import { LanguagePicker } from "@/components/LanguagePicker";
import { Trans } from "@/components/Trans";
import { themeScript } from "@/components/theme";
import { ThemeToggle } from "@/components/ThemeToggle";
import "./globals.css";

const notoSans = Noto_Sans({
  variable: "--font-noto-sans",
  subsets: ["latin"],
});

const barlowCondensed = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: { default: "Nextrak", template: "%s | Nextrak" },
  description: "Missed your train? Here's how you can still get there.",
  applicationName: "Nextrak",
};

export const viewport: Viewport = {
  themeColor: "#F5C400",
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-US"
      // The script below may change the theme before React takes over.
      data-theme="light"
      suppressHydrationWarning
      className={`${notoSans.variable} ${barlowCondensed.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b-4 border-ink">
          <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-2 px-4 sm:gap-3">
            <Link
              href="/"
              className="flex min-h-14 items-center gap-1.5 font-display text-2xl font-bold uppercase tracking-wide sm:gap-2 sm:text-3xl"
            >
              {/* Decorative: the name is written beside it. */}
              <Image src="/logo.png" alt="" width={36} height={36} loading="eager" />
              Nextrak
            </Link>
            <p className="ms-auto hidden font-display text-lg font-semibold uppercase tracking-widest sm:block">
              <Trans text="Mind the gap" />
            </p>
            <div className="flex shrink-0 gap-1.5 sm:gap-2">
              <ClockToggle />
              <ThemeToggle />
              <LanguagePicker />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6">{children}</main>
        <footer className="mx-auto w-full max-w-2xl px-4 pb-8 pt-4 text-sm">
          <Trans text="Hackathon demo. Not affiliated with Indian Railways. No booking or ticketing." />
          <span className="mt-1 block">
            <Trans
              text="Station list: {wikipedia}, {license}. More stations and locations © {osm}."
              parts={{
                wikipedia: (
                  <a className="underline" href="https://en.wikipedia.org/wiki/List_of_railway_stations_in_India" target="_blank" rel="noreferrer">
                    Wikipedia
                  </a>
                ),
                license: (
                  <a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
                    CC BY-SA 4.0
                  </a>
                ),
                osm: (
                  <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                    OpenStreetMap contributors
                  </a>
                ),
              }}
            />
          </span>
        </footer>
      </body>
    </html>
  );
}
