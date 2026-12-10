import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Poppins } from "next/font/google";
import ThemeProvider from "@/components/providers/theme-provider";
import LocalModeBanner from "@/components/games/local-mode-banner";

// Oulu2026-brändikirja: Poppins (Poppins26) on digitaalisten sisältöjen kirjasin.
const poppins = Poppins({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800", "900"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Oulu2026 -pikkujouluvisa",
  description: "Oulu2026 -pikkujouluvisa",
};

// Mobiili: koko näyttö lovineen, selaimen palkki brändin tummansinisenä
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#002350",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fi">
      <body className={poppins.className}>
        <LocalModeBanner />
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
