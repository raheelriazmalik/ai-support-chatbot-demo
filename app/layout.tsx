import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import type { CSSProperties } from "react";
import { tenant } from "@/config/tenant";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: `${tenant.businessName} | AI Support Assistant Demo`,
  description: "An AI customer-support assistant that answers from the store's own data, cites sources, looks up orders and hands off to a human.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: tenant.brand.primaryColor,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const brandVars = {
    "--brand": tenant.brand.primaryColor,
    "--brand-text": tenant.brand.primaryTextColor,
  } as CSSProperties;

  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`} style={brandVars}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
