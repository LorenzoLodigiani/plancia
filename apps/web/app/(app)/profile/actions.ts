"use server";

import { createClient } from "@supabase/supabase-js";
import { getText } from "@/lib/lang";
import { requireSession } from "@/lib/supabase";

export interface Outcome {
  ok: boolean;
  message: string;
}

export async function changePassword(_previous: Outcome | null, form: FormData): Promise<Outcome> {
  const current = String(form.get("current") ?? "");
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  const { t } = await getText();
  if (password.length < 12) return { ok: false, message: t.profile.tooShort };
  if (password !== confirm) return { ok: false, message: t.profile.mismatch };

  const { db, user } = await requireSession();
  if (!db) return { ok: false, message: t.profile.preview };
  // The current password first: an open session on a shared computer must not be enough to take the account.
  // Checked on a client of its own, so the session in the cookies is not touched.
  const check = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: wrong } = await check.auth.signInWithPassword({ email: user.email, password: current });
  if (wrong) return { ok: false, message: t.profile.wrongCurrent };
  // Only the session this check opened: the default scope would end every session of the user.
  await check.auth.signOut({ scope: "local" });
  const { error } = await db.auth.updateUser({ password });
  if (error) return { ok: false, message: t.profile.failed(error.message) };
  return { ok: true, message: t.profile.changed };
}
