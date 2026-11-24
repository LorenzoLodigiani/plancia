import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Store } from "./receive";

/** Client with the secret key: server side only. It bypasses row level security. */
export function serviceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY is missing");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function supabaseStore(db: SupabaseClient): Store {
  return {
    async verifyToken(hash) {
      const { data, error } = await db.rpc("verify_token", { p_hash: hash });
      if (error) throw new Error(error.message);
      return (data as string | null) ?? null;
    },
    async replaceIndex(workspace, index, commit, durationMs) {
      const { data, error } = await db.rpc("replace_index", {
        p_workspace: workspace,
        p_index: index,
        p_commit: commit,
        p_duration_ms: durationMs,
      });
      if (error) throw new Error(error.message);
      return data as number;
    },
  };
}
