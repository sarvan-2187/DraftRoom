import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Instrument_Serif, Anton } from "next/font/google";

// Carousel fonts. next/font downloads them at build time and serves them locally, so the desktop app works offline.
const serif = Instrument_Serif({ weight: "400", style: ["normal", "italic"], subsets: ["latin"], variable: "--font-serif", display: "swap" });
const display = Anton({ weight: "400", subsets: ["latin"], variable: "--font-display", display: "swap" });
import "./globals.css";

export const metadata: Metadata = {
  title: "Draftroom",
  description: "Draft with Claude, schedule, approve, and publish LinkedIn posts.",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#0a0a0a", colorScheme: "dark light" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} ${serif.variable} ${display.variable}`}>
      <body>{children}</body>
    </html>
  );
}
