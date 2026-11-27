import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { ReactNode } from "react";
import { LangProvider } from "@/components/plancia/lang";
import { getLang } from "@/lib/lang";
import { cn } from "@/lib/utils";
import "./globals.css";

export const metadata = { title: "Plancia" };
export const viewport = { width: "device-width", initialScale: 1 };

export default async function Layout({ children }: { children: ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang} className={cn("font-sans antialiased", GeistSans.variable, GeistMono.variable)}>
      <body className="min-h-dvh">
        <LangProvider lang={lang}>{children}</LangProvider>
      </body>
    </html>
  );
}
