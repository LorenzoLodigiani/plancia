import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import "./globals.css";

export const metadata = { title: "Plancia" };
export const viewport = { width: "device-width", initialScale: 1 };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={cn("font-sans antialiased", GeistSans.variable, GeistMono.variable)}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
