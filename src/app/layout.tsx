import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Inter, Manrope, Noto_Sans_Devanagari } from "next/font/google";
import { AppProviders } from "@/components/providers";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-noto-devanagari",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "AnnaSetu — Surplus Food Rescue & Distribution Platform",
  description:
    "Connect surplus unserved food from weddings, caterers, and restaurants with verified NGOs and volunteers across India. Safe, traceable, and donation-first.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${manrope.variable} ${notoDevanagari.variable}`}
    >
      <body className="bg-[#F6F4EC] text-[#17231D] antialiased min-h-screen">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
