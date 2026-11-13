"use server";

import { redirect } from "next/navigation";
import { clientUtente } from "../../lib/supabase";

export async function accedi(_prima: string | null, dati: FormData): Promise<string | null> {
  const email = String(dati.get("email") ?? "").trim();
  const password = String(dati.get("password") ?? "");
  if (!email || !password) return "Inserisci email e password.";

  const db = await clientUtente();
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) return error.status === 400 ? "Email o password non corretti." : `Accesso non riuscito: ${error.message}`;

  const da = String(dati.get("da") ?? "");
  // Solo percorsi interni: niente redirect verso altri siti.
  redirect(da.startsWith("/") && !da.startsWith("//") ? da : "/");
}
