import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import type { ReactNode } from "react";
import { ThemeSync } from "@/components/theme";
import { PAGE_COLOR, THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });

const description =
  "Confidential payroll on BNB Smart Chain. Salaries, totals and spending limits stay encrypted, even while the contract checks them.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3210"),
  title: { default: "VEILPAY: confidential payroll on BNB Chain", template: "%s | VEILPAY" },
  description,
  openGraph: { title: "Your payroll. Your numbers. Nobody else's.", description, siteName: "VEILPAY", type: "website" },
  twitter: { card: "summary_large_image", title: "Your payroll. Your numbers. Nobody else's.", description },
};

export const viewport: Viewport = { themeColor: [
    { media: "(prefers-color-scheme: light)", color: PAGE_COLOR.light },
    { media: "(prefers-color-scheme: dark)", color: PAGE_COLOR.dark },
  ], width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The script below sets the theme before React starts, so the server cannot know it.
    <html lang="en" className={archivo.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head>
      <body><ThemeSync />{children}</body>
    </html>
  );
}
