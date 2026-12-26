import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Noto_Sans } from "next/font/google";
import Link from "next/link";
import { ClockToggle } from "@/components/ClockToggle";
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
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-US"
      className={`${notoSans.variable} ${barlowCondensed.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b-4 border-ink">
          <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-4">
            <Link
              href="/"
              className="flex min-h-14 items-center font-display text-3xl font-bold uppercase tracking-wide"
            >
              Nextrak
            </Link>
            <p className="ml-auto hidden font-display text-lg font-semibold uppercase tracking-widest sm:block">
              Mind the gap
            </p>
            <ClockToggle />
          </div>
        </header>
        <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6">{children}</main>
        <footer className="mx-auto w-full max-w-2xl px-4 pb-8 pt-4 text-sm">
          Hackathon demo. Not affiliated with Indian Railways. No booking or ticketing.
          <span className="mt-1 block">
            Station list:{" "}
            <a
              className="underline"
              href="https://en.wikipedia.org/wiki/List_of_railway_stations_in_India"
              target="_blank"
              rel="noreferrer"
            >
              Wikipedia
            </a>
            ,{" "}
            <a
              className="underline"
              href="https://creativecommons.org/licenses/by-sa/4.0/"
              target="_blank"
              rel="noreferrer"
            >
              CC BY-SA 4.0
            </a>
            . More stations and locations ©{" "}
            <a
              className="underline"
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              OpenStreetMap contributors
            </a>
            .
          </span>
        </footer>
      </body>
    </html>
  );
}
