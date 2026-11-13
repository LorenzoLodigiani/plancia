import Link from "next/link";
import type { ReactNode } from "react";

/** Per le pagine fuori da un workspace (scelta del workspace, profilo). */
export function PaginaSemplice({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-2.5 px-4">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="inline-flex size-7 items-center justify-center rounded-sm bg-foreground font-mono text-sm font-semibold text-background">P</span>
            <span className="text-sm font-semibold">Plancia</span>
          </Link>
        </div>
      </header>
      <main className="mx-auto grid max-w-3xl gap-6 px-4 py-8">{children}</main>
    </div>
  );
}
