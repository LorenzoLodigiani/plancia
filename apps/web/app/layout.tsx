import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "Plancia" };
export const viewport = { width: "device-width", initialScale: 1 };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="it">
      <body>{children}</body>
    </html>
  );
}
