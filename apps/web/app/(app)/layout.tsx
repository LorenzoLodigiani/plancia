import Link from "next/link";
import type { ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { richiediSessione } from "@/lib/supabase";

export default async function LayoutApp({ children }: { children: ReactNode }) {
  const { utente } = await richiediSessione();
  return (
    <div className="min-h-dvh bg-muted/40">
      <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4">
          <Link href="/" className="font-semibold tracking-tight">Plancia</Link>
          <nav className="flex items-center gap-1">
            <Link href="/profilo" className={buttonVariants({ variant: "ghost", size: "sm" })}>{utente.nome}</Link>
            <form action="/esci" method="post">
              <Button type="submit" variant="ghost" size="sm">Esci</Button>
            </form>
          </nav>
        </div>
      </header>
      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:py-8">{children}</main>
    </div>
  );
}
