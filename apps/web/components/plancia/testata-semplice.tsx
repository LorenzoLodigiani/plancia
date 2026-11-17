import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Per le pagine fuori da un workspace (panoramica dei progetti, profilo). `larga` per la panoramica. */
export function PaginaSemplice({ children, larga = false }: { children: ReactNode; larga?: boolean }) {
  const larghezza = larga ? "max-w-6xl" : "max-w-3xl";
  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b bg-card">
        <div className={cn("mx-auto flex h-14 items-center gap-2.5 px-4 md:px-8", larghezza)}>
          <Link href="/" className="flex items-center gap-2.5">
            <span className="inline-flex size-7 items-center justify-center rounded-sm bg-foreground font-mono text-sm font-semibold text-background">P</span>
            <span className="text-sm font-semibold">Plancia</span>
          </Link>
        </div>
      </header>
      <main className={cn("mx-auto grid grid-cols-1 gap-6 px-4 py-8 md:px-8", larghezza)}>{children}</main>
    </div>
  );
}
