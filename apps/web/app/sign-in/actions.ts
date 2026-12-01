"use server";

import { redirect } from "next/navigation";
import { getText } from "@/lib/lang";
import { returnPath } from "@/lib/paths";
import { userClient } from "@/lib/supabase";

export async function signIn(_previous: string | null, form: FormData): Promise<string | null> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const { t } = await getText();
  if (!email || !password) return t.signIn.missing;

  const db = await userClient();
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) return error.status === 400 ? t.signIn.wrong : t.signIn.failed(error.message);

  redirect(returnPath(String(form.get("from") ?? "")));
}
