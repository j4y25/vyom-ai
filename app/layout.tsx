import type { Metadata, Viewport } from "next";
import { Geist, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#08090B",
  colorScheme: "dark",
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
  title: "VYOM AI — Intelligence Without Limits",
  description:
    "Original multilingual hybrid AI platform powered by VYOM Chat, VYOM Voice, VYOM Translate, and VYOM Intelligence with obsidian craft and budget-safe Sarvam AI & hybrid routing.",
  applicationName: "VYOM AI",
  keywords: [
    "VYOM AI",
    "Multilingual AI",
    "Sarvam AI",
    "Gujarati AI",
    "Hindi AI",
    "Voice AI",
    "Hybrid AI Platform",
  ],
  openGraph: {
    title: "VYOM AI — Intelligence Without Limits",
    description: "Indian roots. Global intelligence. Limitless possibilities.",
    type: "website",
    siteName: "VYOM AI",
    images: [{ url: "/brand/vyom-silver.svg", width: 512, height: 512, alt: "VYOM AI" }],
  },
  twitter: {
    card: "summary",
    title: "VYOM AI — Intelligence Without Limits",
    description: "One intelligence. Every language. Endless possibilities.",
  },
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${geist.variable} ${jetbrainsMono.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
