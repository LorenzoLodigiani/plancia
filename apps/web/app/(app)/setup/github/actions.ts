"use server";

import { githubClient } from "@/lib/github";
import { indexNow } from "@/lib/github-index";
import { getText } from "@/lib/lang";
import { requireSession } from "@/lib/supabase";
import { githubStore, serviceClient } from "@/lib/supabase-service";

export interface IndexOutcome {
  ok: boolean;
  message: string;
}

/** Indexes a workspace's branch now, through the App: the first run after installing it on the repo. */
export async function indexWorkspace(_previous: IndexOutcome | null, form: FormData): Promise<IndexOutcome> {
  const { user } = await requireSession();
  const { t } = await getText();
  if (!user.isAdmin) return { ok: false, message: t.github.adminOnly };
  const store = githubStore(serviceClient());
  const app = await store.app();
  if (!app) return { ok: false, message: t.github.createIntro };
  const o = t.github.outcome;
  try {
    const r = await indexNow({ store, github: githubClient(app) }, String(form.get("repo") ?? ""), String(form.get("branch") ?? "main"));
    if (r.status === "indexed") return { ok: true, message: o.indexed(r.items, r.durationMs) };
    if (r.status === "failed") return { ok: false, message: o.failed(r.reason) };
    return { ok: false, message: o[r.reason] };
  } catch (e) {
    console.error("index now failed", e);
    return { ok: false, message: o.failed((e as Error).message) };
  }
}
