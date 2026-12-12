import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

// The presentation build's root layout (pages-presentation): with
// NEXT_PUBLIC_PRESENTATION=true, next.config.ts makes only *.presentation.tsx
// files routes, so app/layout.tsx doesn't apply. The same page shell, without
// Vercel Analytics, which has no endpoint on GitHub Pages.

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Cognitive Tours",
  description: "Navigate code, intent, and understanding together",
};

export default function PresentationLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
