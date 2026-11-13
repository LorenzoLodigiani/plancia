import { riceviIndice } from "../../../lib/ricezione";
import { archivioSupabase, clientServizio } from "../../../lib/supabase-servizio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Riceve l'indice dall'Action `indicizza` di un repo collegato. */
export function POST(richiesta: Request) {
  return riceviIndice(richiesta, archivioSupabase(clientServizio()));
}
