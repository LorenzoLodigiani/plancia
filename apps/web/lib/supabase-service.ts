import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { GitHubApp } from "./github";
import { previewActive } from "./preview";
import type { IndexStore } from "./github-index";
import type { OverviewProject } from "@plancia/core";
import type { PersonalStore } from "./personal";
import type { Store } from "./receive";

/** Client with the secret key: server side only. It bypasses row level security. */
export function serviceClient(): SupabaseClient {
  // The local preview never touches a real database, even with a key in `.env.local`.
  if (previewActive()) throw new Error("The secret key is not used in the local preview (PLANCIA_PREVIEW)");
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

export function personalStore(db: SupabaseClient): PersonalStore {
  return {
    async overview(hash) {
      const { data, error } = await db.rpc("personal_overview", { p_hash: hash });
      if (error) throw new Error(error.message);
      return (data as OverviewProject[] | null) ?? null;
    },
  };
}

/** The GitHub App of the instance and what indexing through it needs: secret key only. */
export function githubStore(db: SupabaseClient): IndexStore & { app(): Promise<GitHubApp | null>; saveApp(app: GitHubApp): Promise<void> } {
  const store = supabaseStore(db);
  return {
    async app() {
      const { data, error } = await db.from("github_app").select("*").eq("id", 1).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      return {
        appId: Number(data.app_id),
        slug: data.slug,
        name: data.name,
        htmlUrl: data.html_url,
        owner: data.owner,
        clientId: data.client_id,
        clientSecret: data.client_secret,
        webhookSecret: data.webhook_secret,
        privateKey: data.private_key,
      };
    },
    async saveApp(a) {
      const { error } = await db.from("github_app").upsert({
        id: 1,
        app_id: a.appId,
        slug: a.slug,
        name: a.name,
        html_url: a.htmlUrl,
        owner: a.owner,
        client_id: a.clientId,
        client_secret: a.clientSecret,
        webhook_secret: a.webhookSecret,
        private_key: a.privateKey,
      });
      if (error) throw new Error(error.message);
    },
    async workspaceFor(repo, branch) {
      // GitHub keeps the case of the name; the workspace was linked by hand: compare without it. Two
      // workspaces that differ only by case (linked twice by mistake): the one written as GitHub writes it.
      const { data, error } = await db.from("workspace").select("id, repo").ilike("repo", repo.replace(/[%_\\]/g, "\\$&")).eq("branch", branch).limit(10);
      if (error) throw new Error(error.message);
      const rows = (data ?? []) as { id: string; repo: string }[];
      return (rows.find((r) => r.repo === repo) ?? rows[0])?.id ?? null;
    },
    replaceIndex: store.replaceIndex,
    async recordFailure(workspace, commit, reason) {
      const { error } = await db.from("workspace").update({ index_error: reason, index_error_at: new Date().toISOString(), index_error_commit: commit }).eq("id", workspace);
      if (error) throw new Error(error.message);
    },
  };
}
