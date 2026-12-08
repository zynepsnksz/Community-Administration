import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

// latin-ext covers Turkish letters (ğ, ş, ı, İ).
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: "HSD Hitit Yönetim",
  description: "HSD Hitit kulübü iç yönetim sitesi",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={`${geistSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
