import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { LangSwitch } from "./lang";
import { MarkBadge } from "./mark";

/** For pages outside a workspace (overview of the projects, profile). `wide` for the overview. */
export function SimplePage({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const width = wide ? "max-w-6xl" : "max-w-3xl";
  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b bg-card">
        <div className={cn("mx-auto flex h-14 items-center gap-2.5 px-4 md:px-8", width)}>
          <Link href="/" className="flex items-center gap-2.5">
            <MarkBadge />
            <span className="text-sm font-semibold">Plancia</span>
          </Link>
          <LangSwitch className="ml-auto" />
        </div>
      </header>
      <main className={cn("mx-auto grid grid-cols-1 gap-6 px-4 py-8 md:px-8", width)}>{children}</main>
    </div>
  );
}
