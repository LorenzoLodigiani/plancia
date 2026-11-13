import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Archivio } from "./ricezione";

/** Client con la chiave segreta: solo lato server. Ignora la RLS. */
export function clientServizio(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chiave = process.env.SUPABASE_SECRET_KEY;
  if (!url || !chiave) throw new Error("mancano NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY");
  return createClient(url, chiave, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function archivioSupabase(db: SupabaseClient): Archivio {
  return {
    async verificaToken(hash) {
      const { data, error } = await db.rpc("verifica_token", { p_hash: hash });
      if (error) throw new Error(error.message);
      return (data as string | null) ?? null;
    },
    async sostituisciIndice(workspace, indice, commit, durataMs) {
      const { data, error } = await db.rpc("sostituisci_indice", {
        p_workspace: workspace,
        p_indice: indice,
        p_commit: commit,
        p_durata_ms: durataMs,
      });
      if (error) throw new Error(error.message);
      return data as number;
    },
  };
}
