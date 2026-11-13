"use server";

import { richiediSessione } from "../../../lib/supabase";

export interface Esito {
  ok: boolean;
  messaggio: string;
}

export async function cambiaPassword(_prima: Esito | null, dati: FormData): Promise<Esito> {
  const nuova = String(dati.get("nuova") ?? "");
  const conferma = String(dati.get("conferma") ?? "");
  if (nuova.length < 12) return { ok: false, messaggio: "La password deve avere almeno 12 caratteri." };
  if (nuova !== conferma) return { ok: false, messaggio: "Le due password non coincidono." };

  const { db } = await richiediSessione();
  const { error } = await db.auth.updateUser({ password: nuova });
  if (error) return { ok: false, messaggio: `Password non cambiata: ${error.message}` };
  return { ok: true, messaggio: "Password cambiata." };
}
