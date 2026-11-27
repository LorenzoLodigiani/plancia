"use server";

import { redirect } from "next/navigation";
import { userClient } from "@/lib/supabase";

export async function signIn(_previous: string | null, form: FormData): Promise<string | null> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return "Enter email and password.";

  const db = await userClient();
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) return error.status === 400 ? "Wrong email or password." : `Sign-in failed: ${error.message}`;

  const from = String(form.get("from") ?? "");
  // Internal paths only: no redirects to other sites.
  redirect(from.startsWith("/") && !from.startsWith("//") ? from : "/");
}
