"use server";

import { requireSession } from "@/lib/supabase";

export interface Outcome {
  ok: boolean;
  message: string;
}

export async function changePassword(_previous: Outcome | null, form: FormData): Promise<Outcome> {
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  if (password.length < 12) return { ok: false, message: "The password must be at least 12 characters long." };
  if (password !== confirm) return { ok: false, message: "The two passwords do not match." };

  const { db } = await requireSession();
  const { error } = await db.auth.updateUser({ password });
  if (error) return { ok: false, message: `Password not changed: ${error.message}` };
  return { ok: true, message: "Password changed." };
}
