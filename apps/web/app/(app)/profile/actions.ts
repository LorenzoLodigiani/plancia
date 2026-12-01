"use server";

import { getText } from "@/lib/lang";
import { requireSession } from "@/lib/supabase";

export interface Outcome {
  ok: boolean;
  message: string;
}

export async function changePassword(_previous: Outcome | null, form: FormData): Promise<Outcome> {
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  const { t } = await getText();
  if (password.length < 12) return { ok: false, message: t.profile.tooShort };
  if (password !== confirm) return { ok: false, message: t.profile.mismatch };

  const { db } = await requireSession();
  if (!db) return { ok: false, message: t.profile.preview };
  const { error } = await db.auth.updateUser({ password });
  if (error) return { ok: false, message: t.profile.failed(error.message) };
  return { ok: true, message: t.profile.changed };
}
