import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const CHIAVE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

/** Client Supabase per Server Component e Server Action, con la sessione dell'utente nei cookie. RLS attiva. */
export async function clientUtente() {
  const negozio = await cookies();
  return createServerClient(URL, CHIAVE, {
    cookies: {
      getAll: () => negozio.getAll(),
      setAll: (lista) => {
        try {
          for (const { name, value, options } of lista) negozio.set(name, value, options);
        } catch {
          // Da un Server Component i cookie non si scrivono: li rinnova il proxy.
        }
      },
    },
  });
}

export interface Sessione {
  id: string;
  email: string;
  nome: string;
  amministratore: boolean;
}

/** L'utente collegato, oppure redirect alla pagina di accesso. */
export async function richiediSessione(): Promise<{ db: Awaited<ReturnType<typeof clientUtente>>; utente: Sessione }> {
  const db = await clientUtente();
  const { data } = await db.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/accedi");
  const { data: profilo } = await db.from("profilo").select("nome, amministratore").eq("utente_id", claims.sub).maybeSingle();
  return {
    db,
    utente: {
      id: claims.sub,
      email: String(claims.email ?? ""),
      nome: profilo?.nome ?? String(claims.email ?? ""),
      amministratore: profilo?.amministratore ?? false,
    },
  };
}
