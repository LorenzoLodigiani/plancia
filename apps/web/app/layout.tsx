import type { ReactNode } from "react";

export const metadata = { title: "Plancia" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="it">
      <body>{children}</body>
    </html>
  );
}
