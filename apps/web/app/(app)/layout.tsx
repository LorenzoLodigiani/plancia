import Link from "next/link";
import type { ReactNode } from "react";
import { richiediSessione } from "../../lib/supabase";

export default async function LayoutApp({ children }: { children: ReactNode }) {
  const { utente } = await richiediSessione();
  return (
    <>
      <header className="testata">
        <Link href="/" className="marchio">Plancia</Link>
        <nav>
          <Link href="/profilo">{utente.nome}</Link>
          <form action="/esci" method="post">
            <button type="submit" className="link">Esci</button>
          </form>
        </nav>
      </header>
      <main className="pagina">{children}</main>
    </>
  );
}
